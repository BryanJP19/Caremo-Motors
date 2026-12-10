import { z } from "zod";
import { db } from "../../db";
import { homeBranchId } from "../../branch";
import { audit } from "../../audit";
import { assertCan, can, type Ctx } from "../../rbac/guard";
import { forbidden, invalid, notFound } from "../../errors";
import { notifyUsers } from "../../notifications";
import { STAGE_PROBABILITY } from "@/lib/labels";

export const appointmentSchema = z.object({
  type: z.enum(["VISIT", "TEST_DRIVE", "MEETING", "FOLLOW_UP", "DELIVERY", "MAINTENANCE", "INTERNAL"]),
  title: z.string().min(2, "Indica el título.").max(150),
  startAt: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/, "Fecha no válida."),
  durationMin: z.coerce.number().int().min(15).max(600).default(60),
  assignedToId: z.string().optional(),
  customerId: z.string().optional(),
  vehicleId: z.string().optional(),
  opportunityId: z.string().optional(),
  notes: z.string().max(2000).optional(),
});

export async function createAppointment(ctx: Ctx, input: z.infer<typeof appointmentSchema>) {
  assertCan(ctx, "appointments.manage");
  const startAt = new Date(`${input.startAt.slice(0, 16)}:00-04:00`);
  if (startAt.getTime() < Date.now() - 3_600_000) throw invalid("La cita no puede estar en el pasado.");
  const endAt = new Date(startAt.getTime() + input.durationMin * 60_000);
  const assignedToId = input.assignedToId && can(ctx, "appointments.read.all") ? input.assignedToId : ctx.userId;
  // Evita doble reserva del mismo responsable o del mismo vehículo.
  const clash = await db.appointment.findFirst({
    where: {
      status: { in: ["SCHEDULED", "CONFIRMED"] }, startAt: { lt: endAt }, endAt: { gt: startAt },
      OR: [{ assignedToId }, ...(input.vehicleId && ["TEST_DRIVE", "DELIVERY", "MAINTENANCE"].includes(input.type) ? [{ vehicleId: input.vehicleId }] : [])],
    },
  });
  if (clash) throw invalid(`Choca con otra cita: "${clash.title}".`);
  const vehicle = input.vehicleId ? await db.vehicle.findUnique({ where: { id: input.vehicleId }, select: { branchId: true } }) : null;
  const a = await db.appointment.create({
    data: { type: input.type, title: input.title, startAt, endAt, assignedToId, customerId: input.customerId, vehicleId: input.vehicleId, opportunityId: input.opportunityId, notes: input.notes, branchId: vehicle?.branchId ?? (await homeBranchId(db, ctx)), createdById: ctx.userId },
  });
  if (input.opportunityId && ["VISIT", "TEST_DRIVE"].includes(input.type)) {
    const o = await db.opportunity.findUnique({ where: { id: input.opportunityId } });
    const to = input.type === "TEST_DRIVE" ? "TEST_DRIVE" : "VISIT_SCHEDULED";
    const order = ["NEW", "CONTACTED", "QUALIFIED", "INTERESTED", "VISIT_SCHEDULED", "TEST_DRIVE"];
    if (o && order.indexOf(o.stage) >= 0 && order.indexOf(o.stage) < order.indexOf(to)) {
      await db.opportunity.update({ where: { id: o.id }, data: { stage: to, probability: STAGE_PROBABILITY[to], lastActivityAt: new Date() } });
      await db.opportunityStageHistory.create({ data: { opportunityId: o.id, fromStage: o.stage, toStage: to, userId: ctx.userId, note: a.title } });
    }
  }
  if (assignedToId !== ctx.userId) await notifyUsers(db, [assignedToId], { category: "APPOINTMENTS", title: `Nueva cita asignada: ${a.title}`, link: `/app/agenda?fecha=${input.startAt.slice(0, 10)}` });
  await audit(db, ctx, { action: "create", entity: "appointment", entityId: a.id, summary: a.title });
  return a;
}

export async function setAppointmentStatus(ctx: Ctx, id: string, status: "CONFIRMED" | "DONE" | "CANCELLED" | "NO_SHOW") {
  assertCan(ctx, "appointments.manage");
  const a = await db.appointment.findUnique({ where: { id } });
  if (!a) throw notFound("Cita");
  if (a.assignedToId !== ctx.userId && !can(ctx, "appointments.read.all")) throw forbidden();
  await db.appointment.update({ where: { id }, data: { status } });
  if (a.opportunityId && status === "DONE") await db.opportunity.update({ where: { id: a.opportunityId }, data: { lastActivityAt: new Date() } });
}

export async function listAppointments(ctx: Ctx, from: Date, to: Date, userId?: string) {
  const all = can(ctx, "appointments.read.all");
  return db.appointment.findMany({
    where: {
      startAt: { gte: from, lt: to },
      ...(all ? (userId ? { assignedToId: userId } : ctx.allBranches ? {} : { OR: [{ branchId: { in: ctx.branchIds } }, { branchId: null }] }) : { assignedToId: ctx.userId }),
    },
    orderBy: { startAt: "asc" },
    include: { assignedTo: { select: { name: true } }, customer: { select: { id: true, firstName: true, lastName: true, phone: true } }, vehicle: { select: { id: true, code: true } } },
  });
}

// ── Tareas ───────────────────────────────────────────────────
export const taskSchema = z.object({
  title: z.string().min(2, "Indica la tarea.").max(200),
  description: z.string().max(2000).optional(),
  dueAt: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/).optional(),
  priority: z.enum(["LOW", "NORMAL", "HIGH", "URGENT"]).default("NORMAL"),
  assigneeId: z.string().optional(),
});

export async function createTask(ctx: Ctx, input: z.infer<typeof taskSchema>) {
  const assigneeId = input.assigneeId ?? ctx.userId;
  const t = await db.task.create({
    data: { title: input.title, description: input.description, priority: input.priority, dueAt: input.dueAt ? new Date(`${input.dueAt.slice(0, 16)}:00-04:00`) : null, assigneeId, createdById: ctx.userId, source: "MANUAL" },
  });
  if (assigneeId !== ctx.userId) await notifyUsers(db, [assigneeId], { category: "TASKS", title: `Nueva tarea: ${t.title}`, link: "/app/mi-actividad" });
  return t;
}

export async function completeTask(ctx: Ctx, id: string) {
  const t = await db.task.findUnique({ where: { id } });
  if (!t) throw notFound("Tarea");
  if (t.assigneeId !== ctx.userId && t.createdById !== ctx.userId) throw forbidden();
  await db.task.update({ where: { id }, data: { status: "DONE", completedAt: new Date() } });
}
