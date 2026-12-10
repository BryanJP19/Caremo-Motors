/**
 * Seed BASE (idempotente, apto para producción):
 * permisos, roles del sistema, configuración de la empresa (RD), secuencias,
 * categorías, reglas de automatización, sucursal principal y superadministrador.
 *
 * Superadministrador: SEED_ADMIN_EMAIL y SEED_ADMIN_PASSWORD. Si faltan, se crea
 * admin@caremo.local con una contraseña aleatoria que se imprime UNA sola vez.
 */
import "dotenv/config";
import { randomBytes } from "node:crypto";
import { db } from "../src/server/db";
import { PERMISSIONS, ROLES, ALL_PERMISSIONS } from "../src/server/rbac/catalog";
import { hashPassword, validatePasswordStrength } from "../src/server/auth/service";
import { SEQUENCES } from "../src/server/sequences";

const DEFAULT_RULES = [
  { key: "lead-auto-assign", name: "Asignar vendedor a prospectos nuevos", trigger: "LEAD_CREATED", action: "ASSIGN_SELLER", config: { strategy: "ROUND_ROBIN", roleKey: "seller", sameBranch: true }, description: "Reparte los prospectos entre los vendedores activos de la sucursal (rotativo o por menor carga)." },
  { key: "lead-followup-task", name: "Tarea de primer contacto", trigger: "LEAD_CREATED", action: "CREATE_TASK", config: { title: "Primer contacto con {title}", dueHours: 2, priority: "HIGH" }, description: "Crea una tarea para contactar al prospecto en las próximas 2 horas." },
  { key: "reservation-notify-manager", name: "Avisar reservas a gerencia", trigger: "VEHICLE_RESERVED", action: "NOTIFY_PERMISSION", config: { permission: "sales.read.all", category: "INVENTORY", title: "{title}" }, description: "Notifica a quienes supervisan ventas cuando se reserva un vehículo." },
  { key: "sale-notify-finance", name: "Avisar ventas a finanzas", trigger: "SALE_COMPLETED", action: "NOTIFY_PERMISSION", config: { permission: "payments.record", category: "SALES", title: "{title}" }, description: "Finanzas recibe aviso de cada venta para gestionar cobros." },
  { key: "sale-delivery-task", name: "Tarea de preparación de entrega", trigger: "SALE_COMPLETED", action: "CREATE_TASK", config: { title: "Coordinar entrega: {title}", dueHours: 48 }, description: "Crea una tarea al vendedor para coordinar la entrega." },
  { key: "payment-notify-seller", name: "Avisar pagos al vendedor", trigger: "PAYMENT_RECORDED", action: "NOTIFY_OWNER", config: { category: "FINANCE", title: "{title}" }, description: "El vendedor sabe cuándo su cliente pagó." },
  { key: "delivery-notify-management", name: "Cierre comercial por entrega", trigger: "DELIVERY_COMPLETED", action: "NOTIFY_PERMISSION", config: { permission: "dashboard.finance", category: "SALES", title: "{title}" }, description: "Registra y comunica el cierre comercial a la dirección." },
  { key: "purchase-approved-notify", name: "Expediente de adquisición aprobado", trigger: "PURCHASE_APPROVED", action: "NOTIFY_OWNER", config: { category: "APPROVALS", title: "{title}" }, description: "Avisa a quien solicitó la compra que el vehículo ya tiene expediente." },
  { key: "expense-notify-finance", name: "Avisar gastos registrados", trigger: "EXPENSE_RECORDED", action: "NOTIFY_PERMISSION", config: { permission: "dashboard.finance", category: "FINANCE", title: "{title}" }, enabled: false, description: "Desactivada por defecto: útil si se quiere supervisar cada gasto." },
  { key: "daily-no-followup", name: "Clientes sin seguimiento", trigger: "SCHEDULE_NO_FOLLOWUP", action: "ALERT_NO_FOLLOWUP", config: {}, description: "Usa los días configurados en Configuración (seguimiento)." },
  { key: "daily-stale-inventory", name: "Vehículos estancados", trigger: "SCHEDULE_STALE_INVENTORY", action: "ALERT_STALE_INVENTORY", config: {}, description: "Usa los días configurados en Configuración (inventario)." },
  { key: "hourly-appointments", name: "Recordatorio de citas", trigger: "SCHEDULE_APPOINTMENT_REMINDER", action: "REMIND_APPOINTMENTS", config: { hoursBefore: 24 }, description: "Avisa al responsable 24 h antes." },
  { key: "hourly-reservations", name: "Liberar reservas vencidas", trigger: "SCHEDULE_RESERVATION_EXPIRY", action: "EXPIRE_RESERVATIONS", config: {}, description: "Devuelve a disponible los vehículos con reserva vencida." },
  { key: "daily-overdue-ar", name: "Cuentas por cobrar vencidas", trigger: "SCHEDULE_OVERDUE_RECEIVABLES", action: "ALERT_OVERDUE_RECEIVABLES", config: {}, description: "Avisa a finanzas de cada saldo vencido." },
];

const EXPENSE_CATEGORIES = [
  ["ADMIN", "Gastos administrativos"], ["ADS", "Publicidad"], ["MAINT", "Mantenimiento de instalaciones"], ["REPAIR", "Reparaciones de vehículos"],
  ["PAYROLL", "Nómina"], ["TRANSPORT", "Transporte"], ["UTILITIES", "Servicios (luz, agua, internet)"], ["RENT", "Alquiler"], ["OTHER", "Otros"],
];
const COST_CENTERS = [["ADM", "Administración"], ["VEN", "Ventas"], ["TAL", "Taller y preparación"], ["MKT", "Marketing"]];

async function main() {
  // Permisos: sincroniza el catálogo.
  for (const [key, [module, description]] of Object.entries(PERMISSIONS)) {
    await db.permission.upsert({ where: { key }, create: { key, module, description }, update: { module, description } });
  }
  await db.permission.deleteMany({ where: { key: { notIn: ALL_PERMISSIONS } } });

  // Roles del sistema: se crean con sus permisos; si ya existen se respetan las personalizaciones,
  // salvo superadmin, que siempre tiene todo.
  for (const [key, r] of Object.entries(ROLES)) {
    const existing = await db.role.findUnique({ where: { key } });
    const role = existing ?? (await db.role.create({ data: { key, name: r.name, description: r.description, isSystem: true } }));
    const hasAny = existing ? await db.rolePermission.count({ where: { roleId: role.id } }) : 0;
    if (!existing || !hasAny || key === "superadmin") {
      await db.rolePermission.deleteMany({ where: { roleId: role.id } });
      await db.rolePermission.createMany({ data: [...new Set(r.permissions)].map((permissionKey) => ({ roleId: role.id, permissionKey })) });
    }
  }

  await db.companySettings.upsert({ where: { id: 1 }, create: { id: 1 }, update: {} });
  for (const [key, { prefix }] of Object.entries(SEQUENCES)) {
    await db.documentSequence.upsert({ where: { key }, create: { key, prefix }, update: {} });
  }
  for (const [code, name] of EXPENSE_CATEGORIES) await db.expenseCategory.upsert({ where: { code }, create: { code, name }, update: {} });
  for (const [code, name] of COST_CENTERS) await db.costCenter.upsert({ where: { code }, create: { code, name }, update: {} });
  for (const r of DEFAULT_RULES) {
    await db.automationRule.upsert({
      where: { key: r.key },
      create: { key: r.key, name: r.name, description: r.description, trigger: r.trigger, action: r.action, config: r.config, enabled: r.enabled ?? true },
      update: { name: r.name, description: r.description, trigger: r.trigger, action: r.action },
    });
  }

  let branch = await db.branch.findFirst({ orderBy: { createdAt: "asc" } });
  if (!branch) branch = await db.branch.create({ data: { code: "PRINCIPAL", name: "Sede principal", city: "Santo Domingo" } });
  if (!(await db.cashRegister.findFirst({ where: { branchId: branch.id } }))) {
    await db.cashRegister.create({ data: { branchId: branch.id, name: "Caja principal" } });
  }

  const email = (process.env.SEED_ADMIN_EMAIL ?? "admin@caremo.local").toLowerCase();
  if (!(await db.user.findUnique({ where: { email } }))) {
    const provided = process.env.SEED_ADMIN_PASSWORD;
    const password = provided ?? `Cm-${randomBytes(9).toString("base64url")}9a`;
    const weak = validatePasswordStrength(password);
    if (weak) throw new Error(`SEED_ADMIN_PASSWORD: ${weak}`);
    const superadmin = await db.role.findUniqueOrThrow({ where: { key: "superadmin" } });
    await db.user.create({ data: { email, name: "Superadministrador", passwordHash: await hashPassword(password), allBranches: true, roles: { create: { roleId: superadmin.id } } } });
    console.log(`\nSuperadministrador creado: ${email}`);
    if (!provided) console.log(`Contraseña temporal (cámbiala al entrar): ${password}\n`);
  }
  console.log("Seed base completado.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
