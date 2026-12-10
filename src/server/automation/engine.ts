import { db } from "../db";
import { notifyPermission, notifyUsers } from "../notifications";
import type { PermissionKey } from "../rbac/catalog";
import type { Priority } from "@/generated/prisma/enums";

/**
 * Motor de automatizaciones.
 *
 * Las invariantes de integridad (una venta descuenta el inventario, un pago actualiza el saldo,
 * una reserva bloquea el vehículo) se ejecutan SIEMPRE dentro de la transacción de cada servicio
 * y no se pueden desactivar. Este motor ejecuta las reacciones configurables que ocurren después:
 * asignaciones, tareas, notificaciones y alertas. Cada ejecución queda en automation_logs.
 */

export const EVENT_TRIGGERS = {
  LEAD_CREATED: "Se registra un prospecto",
  OPPORTUNITY_STAGE_CHANGED: "Una oportunidad cambia de etapa",
  VEHICLE_RESERVED: "Se reserva un vehículo",
  SALE_COMPLETED: "Se registra una venta",
  PAYMENT_RECORDED: "Se registra un pago",
  DELIVERY_COMPLETED: "Se entrega un vehículo",
  PURCHASE_SUBMITTED: "Se envía una adquisición a aprobación",
  PURCHASE_APPROVED: "Se aprueba una adquisición",
  EXPENSE_RECORDED: "Se registra un gasto",
} as const;

export const SCHEDULED_TRIGGERS = {
  SCHEDULE_NO_FOLLOWUP: "Revisión diaria: prospectos y oportunidades sin seguimiento",
  SCHEDULE_STALE_INVENTORY: "Revisión diaria: vehículos con muchos días en inventario",
  SCHEDULE_APPOINTMENT_REMINDER: "Cada hora: citas próximas",
  SCHEDULE_RESERVATION_EXPIRY: "Cada hora: reservas vencidas",
  SCHEDULE_OVERDUE_RECEIVABLES: "Revisión diaria: cuentas por cobrar vencidas",
} as const;

export const ACTIONS = {
  ASSIGN_SELLER: "Asignar vendedor automáticamente",
  CREATE_TASK: "Crear tarea de seguimiento para el responsable",
  NOTIFY_OWNER: "Notificar al responsable",
  NOTIFY_PERMISSION: "Notificar a usuarios con un permiso",
  ALERT_NO_FOLLOWUP: "Recordar seguimiento pendiente al vendedor",
  ALERT_STALE_INVENTORY: "Alertar vehículos estancados",
  REMIND_APPOINTMENTS: "Recordar citas al responsable",
  EXPIRE_RESERVATIONS: "Liberar reservas vencidas",
  ALERT_OVERDUE_RECEIVABLES: "Alertar cuentas por cobrar vencidas",
} as const;

export type Trigger = keyof typeof EVENT_TRIGGERS | keyof typeof SCHEDULED_TRIGGERS;
export type EventPayload = {
  entityType: string;
  entityId: string;
  branchId?: string | null;
  ownerId?: string | null;
  title?: string;
  link?: string;
  actorId?: string | null;
};

type RuleConfig = Record<string, unknown>;
type Outcome = { status: "SUCCESS" | "SKIPPED"; message: string };

const interpolate = (tpl: unknown, p: EventPayload) => String(tpl ?? "").replaceAll("{title}", p.title ?? "");

// ── Acciones sobre eventos ───────────────────────────────────

async function assignSeller(cfg: RuleConfig, p: EventPayload): Promise<Outcome> {
  if (p.entityType !== "lead") return { status: "SKIPPED", message: "Solo aplica a prospectos" };
  const lead = await db.lead.findUnique({ where: { id: p.entityId } });
  if (!lead) return { status: "SKIPPED", message: "Prospecto no encontrado" };
  if (lead.assignedToId) return { status: "SKIPPED", message: "Ya tenía vendedor asignado" };
  const roleKey = String(cfg.roleKey ?? "seller");
  const sellers = await db.user.findMany({
    where: {
      status: "ACTIVE",
      roles: { some: { role: { key: roleKey } } },
      ...(cfg.sameBranch !== false && lead.branchId ? { OR: [{ allBranches: true }, { branches: { some: { branchId: lead.branchId } } }] } : {}),
    },
    select: {
      id: true,
      name: true,
      assignedLeads: { orderBy: { createdAt: "desc" }, take: 1, select: { createdAt: true } },
      _count: { select: { assignedLeads: { where: { status: { in: ["NEW", "CONTACTED", "QUALIFIED"] } } } } },
    },
  });
  if (!sellers.length) return { status: "SKIPPED", message: `No hay usuarios activos con rol ${roleKey}` };
  const strategy = String(cfg.strategy ?? "ROUND_ROBIN");
  const chosen = [...sellers].sort((a, b) => {
    if (strategy === "LEAST_LOADED" && a._count.assignedLeads !== b._count.assignedLeads) return a._count.assignedLeads - b._count.assignedLeads;
    const ta = a.assignedLeads[0]?.createdAt.getTime() ?? 0;
    const tb = b.assignedLeads[0]?.createdAt.getTime() ?? 0;
    return ta - tb || a.id.localeCompare(b.id);
  })[0];
  // Asignación condicional: si otro proceso ya asignó, no se pisa.
  const res = await db.lead.updateMany({ where: { id: lead.id, assignedToId: null }, data: { assignedToId: chosen.id } });
  if (res.count === 0) return { status: "SKIPPED", message: "Asignado por otro proceso" };
  if (lead.opportunityId) await db.opportunity.updateMany({ where: { id: lead.opportunityId, ownerId: null }, data: { ownerId: chosen.id } });
  if (lead.customerId) await db.customer.updateMany({ where: { id: lead.customerId, ownerId: null }, data: { ownerId: chosen.id } });
  await notifyUsers(db, [chosen.id], {
    category: "CUSTOMERS",
    priority: "HIGH",
    title: `Nuevo prospecto asignado: ${lead.fullName}`,
    body: lead.vehicleInterest ?? undefined,
    link: `/app/crm/prospectos/${lead.id}`,
  });
  p.ownerId = chosen.id; // las reglas siguientes del mismo evento ven al nuevo responsable
  return { status: "SUCCESS", message: `Asignado a ${chosen.name} (${strategy})` };
}

async function createTask(cfg: RuleConfig, p: EventPayload): Promise<Outcome> {
  const assigneeId = p.ownerId;
  if (!assigneeId) return { status: "SKIPPED", message: "Sin responsable para la tarea" };
  const hours = Number(cfg.dueHours ?? 24);
  await db.task.create({
    data: {
      title: interpolate(cfg.title ?? "Dar seguimiento: {title}", p),
      dueAt: new Date(Date.now() + hours * 3_600_000),
      priority: (cfg.priority as Priority) ?? "NORMAL",
      assigneeId,
      entityType: p.entityType,
      entityId: p.entityId,
      source: "AUTOMATION",
    },
  });
  return { status: "SUCCESS", message: `Tarea creada (vence en ${hours} h)` };
}

async function notifyOwner(cfg: RuleConfig, p: EventPayload): Promise<Outcome> {
  if (!p.ownerId || p.ownerId === p.actorId) return { status: "SKIPPED", message: "Sin responsable distinto del autor" };
  await notifyUsers(db, [p.ownerId], {
    category: (cfg.category as never) ?? "SALES",
    title: interpolate(cfg.title ?? "{title}", p),
    link: p.link,
    priority: (cfg.priority as Priority) ?? "NORMAL",
  });
  return { status: "SUCCESS", message: "Responsable notificado" };
}

async function notifyPerm(cfg: RuleConfig, p: EventPayload): Promise<Outcome> {
  const perms = (Array.isArray(cfg.permissions) ? cfg.permissions : [cfg.permission ?? "dashboard.finance"]) as PermissionKey[];
  const n = await notifyPermission(db, perms, p.branchId, {
    category: (cfg.category as never) ?? "SYSTEM",
    title: interpolate(cfg.title ?? "{title}", p),
    link: p.link,
    priority: (cfg.priority as Priority) ?? "NORMAL",
  });
  return { status: n ? "SUCCESS" : "SKIPPED", message: `${n} usuario(s) notificado(s)` };
}

// ── Acciones programadas ─────────────────────────────────────

async function alertNoFollowup(cfg: RuleConfig): Promise<Outcome> {
  const settings = await db.companySettings.findUnique({ where: { id: 1 } });
  const days = Number(cfg.days ?? settings?.followUpAlertDays ?? 3);
  const cutoff = new Date(Date.now() - days * 86_400_000);
  const today = new Date().toISOString().slice(0, 10);
  const opps = await db.opportunity.findMany({
    where: { stage: { notIn: ["WON", "LOST"] }, lastActivityAt: { lt: cutoff }, ownerId: { not: null } },
    select: { id: true, title: true, ownerId: true },
    take: 500,
  });
  const leads = await db.lead.findMany({
    where: { status: { in: ["NEW", "CONTACTED"] }, assignedToId: { not: null }, OR: [{ lastContactAt: null, createdAt: { lt: cutoff } }, { lastContactAt: { lt: cutoff } }] },
    select: { id: true, fullName: true, assignedToId: true },
    take: 500,
  });
  let n = 0;
  for (const o of opps) {
    n += await notifyUsers(db, [o.ownerId], { category: "CUSTOMERS", priority: "HIGH", title: `Sin seguimiento hace ${days}+ días: ${o.title}`, link: `/app/crm/oportunidades/${o.id}`, dedupeKey: `nofollow:opp:${o.id}:${today}` });
  }
  for (const l of leads) {
    n += await notifyUsers(db, [l.assignedToId], { category: "CUSTOMERS", priority: "HIGH", title: `Prospecto sin contactar: ${l.fullName}`, link: `/app/crm/prospectos/${l.id}`, dedupeKey: `nofollow:lead:${l.id}:${today}` });
  }
  return { status: n ? "SUCCESS" : "SKIPPED", message: `${opps.length} oportunidades y ${leads.length} prospectos sin seguimiento; ${n} avisos nuevos` };
}

async function alertStaleInventory(cfg: RuleConfig): Promise<Outcome> {
  const settings = await db.companySettings.findUnique({ where: { id: 1 } });
  const days = Number(cfg.days ?? settings?.staleInventoryDays ?? 90);
  const cutoff = new Date(Date.now() - days * 86_400_000);
  const vehicles = await db.vehicle.findMany({
    where: { status: { in: ["AVAILABLE", "READY_FOR_SALE", "IN_NEGOTIATION"] }, receivedAt: { lt: cutoff } },
    select: { id: true, code: true, year: true, branchId: true, brand: { select: { name: true } }, model: { select: { name: true } } },
    take: 500,
  });
  const week = Math.floor(Date.now() / (7 * 86_400_000));
  let n = 0;
  for (const v of vehicles) {
    n += await notifyPermission(db, ["vehicles.price"], v.branchId, {
      category: "INVENTORY",
      title: `${v.brand.name} ${v.model.name} ${v.year} (${v.code}) lleva más de ${days} días en inventario`,
      link: `/app/inventario/${v.id}`,
      dedupeKey: `stale:${v.id}:${week}`,
    });
  }
  return { status: vehicles.length ? "SUCCESS" : "SKIPPED", message: `${vehicles.length} vehículos estancados; ${n} avisos nuevos` };
}

async function remindAppointments(cfg: RuleConfig): Promise<Outcome> {
  const hours = Number(cfg.hoursBefore ?? 24);
  const now = new Date();
  const appts = await db.appointment.findMany({
    where: { status: { in: ["SCHEDULED", "CONFIRMED"] }, reminderSentAt: null, startAt: { gt: now, lt: new Date(now.getTime() + hours * 3_600_000) } },
    include: { customer: { select: { firstName: true, lastName: true } } },
  });
  for (const a of appts) {
    await notifyUsers(db, [a.assignedToId], {
      category: "APPOINTMENTS",
      priority: "HIGH",
      title: `Cita próxima: ${a.title}`,
      body: a.customer ? `${a.customer.firstName} ${a.customer.lastName ?? ""}` : undefined,
      link: `/app/agenda?fecha=${a.startAt.toISOString().slice(0, 10)}`,
      dedupeKey: `appt:${a.id}`,
    });
    await db.appointment.update({ where: { id: a.id }, data: { reminderSentAt: now } });
  }
  return { status: appts.length ? "SUCCESS" : "SKIPPED", message: `${appts.length} recordatorio(s)` };
}

async function expireReservations(): Promise<Outcome> {
  const { expireDueReservations } = await import("../modules/sales/reservations");
  const n = await expireDueReservations();
  return { status: n ? "SUCCESS" : "SKIPPED", message: `${n} reserva(s) liberada(s)` };
}

async function alertOverdueReceivables(): Promise<Outcome> {
  const today = new Date().toISOString().slice(0, 10);
  const overdue = await db.accountReceivable.findMany({
    where: { status: { in: ["OPEN", "PARTIAL"] }, dueDate: { lt: new Date() } },
    include: { customer: { select: { firstName: true, lastName: true } }, sale: { select: { branchId: true } } },
    take: 500,
  });
  let n = 0;
  for (const r of overdue) {
    n += await notifyPermission(db, ["receivables.manage"], r.sale?.branchId, {
      category: "FINANCE",
      title: `Cuenta por cobrar vencida: ${r.customer.firstName} ${r.customer.lastName ?? ""}`,
      link: `/app/finanzas/cuentas-por-cobrar`,
      dedupeKey: `ar-overdue:${r.id}:${today}`,
    });
  }
  return { status: overdue.length ? "SUCCESS" : "SKIPPED", message: `${overdue.length} vencida(s); ${n} avisos nuevos` };
}

const HANDLERS: Record<string, (cfg: RuleConfig, p: EventPayload) => Promise<Outcome>> = {
  ASSIGN_SELLER: assignSeller,
  CREATE_TASK: createTask,
  NOTIFY_OWNER: notifyOwner,
  NOTIFY_PERMISSION: notifyPerm,
  ALERT_NO_FOLLOWUP: (c) => alertNoFollowup(c),
  ALERT_STALE_INVENTORY: (c) => alertStaleInventory(c),
  REMIND_APPOINTMENTS: (c) => remindAppointments(c),
  EXPIRE_RESERVATIONS: () => expireReservations(),
  ALERT_OVERDUE_RECEIVABLES: () => alertOverdueReceivables(),
};

async function runRule(rule: { id: string; action: string; config: unknown; trigger: string }, p: EventPayload) {
  const handler = HANDLERS[rule.action];
  try {
    if (!handler) throw new Error(`Acción desconocida: ${rule.action}`);
    const out = await handler((rule.config as RuleConfig) ?? {}, p);
    await db.automationLog.create({ data: { ruleId: rule.id, trigger: rule.trigger, entityType: p.entityType, entityId: p.entityId, status: out.status, message: out.message } });
  } catch (err) {
    await db.automationLog.create({
      data: { ruleId: rule.id, trigger: rule.trigger, entityType: p.entityType, entityId: p.entityId, status: "FAILED", message: err instanceof Error ? err.message.slice(0, 500) : "Error" },
    });
  } finally {
    await db.automationRule.update({ where: { id: rule.id }, data: { lastRunAt: new Date() } });
  }
}

/**
 * Ejecuta las reglas activas de un evento. Se llama DESPUÉS de confirmar la transacción:
 * un fallo aquí nunca deshace la operación de negocio; queda registrado como FAILED.
 */
export async function emit(trigger: keyof typeof EVENT_TRIGGERS, payload: EventPayload) {
  const rules = await db.automationRule.findMany({ where: { trigger, enabled: true }, orderBy: { createdAt: "asc" } });
  // ASSIGN_SELLER primero: las demás reglas usan el responsable asignado.
  rules.sort((a, b) => Number(b.action === "ASSIGN_SELLER") - Number(a.action === "ASSIGN_SELLER"));
  for (const r of rules) await runRule(r, payload);
}

/** Ejecuta todas las reglas programadas activas (llamado por /api/cron/automations). */
export async function runScheduled(only?: string[]) {
  const rules = await db.automationRule.findMany({
    where: { enabled: true, trigger: { startsWith: "SCHEDULE_" }, ...(only ? { trigger: { in: only } } : {}) },
  });
  for (const r of rules) await runRule(r, { entityType: "system", entityId: r.key });
  return rules.length;
}
