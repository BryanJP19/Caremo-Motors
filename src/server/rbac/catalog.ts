/**
 * Catálogo de permisos granulares y roles iniciales.
 * Es la fuente de verdad: el seed sincroniza esta lista con la base de datos.
 * Sufijos: ".own" = solo registros asignados al usuario; ".all" = todos los de sus sucursales.
 */
export const PERMISSIONS = {
  // General
  "dashboard.view": ["general", "Ver el dashboard"],
  "dashboard.finance": ["general", "Ver indicadores financieros en el dashboard"],
  // Inventario
  "vehicles.read": ["inventario", "Consultar inventario"],
  "vehicles.create": ["inventario", "Registrar vehículos"],
  "vehicles.update": ["inventario", "Editar ficha de vehículos"],
  "vehicles.status": ["inventario", "Cambiar estado de vehículos"],
  "vehicles.price": ["inventario", "Cambiar precio de venta"],
  "vehicles.costs.read": ["inventario", "Ver costos y márgenes de vehículos"],
  "vehicles.costs.manage": ["inventario", "Registrar/anular costos de vehículos"],
  "vehicles.transfer": ["inventario", "Trasladar vehículos entre sucursales"],
  "vehicles.media": ["inventario", "Gestionar fotos y documentos de vehículos"],
  // Compras
  "purchases.read": ["compras", "Consultar adquisiciones"],
  "purchases.manage": ["compras", "Crear y gestionar adquisiciones"],
  "purchases.approve": ["compras", "Aprobar adquisiciones sobre el límite"],
  "suppliers.read": ["compras", "Consultar proveedores"],
  "suppliers.manage": ["compras", "Gestionar proveedores"],
  // CRM
  "leads.read.own": ["crm", "Ver prospectos asignados"],
  "leads.read.all": ["crm", "Ver todos los prospectos"],
  "leads.manage": ["crm", "Registrar y gestionar prospectos"],
  "leads.assign": ["crm", "Reasignar prospectos"],
  "customers.read.own": ["crm", "Ver clientes propios"],
  "customers.read.all": ["crm", "Ver todos los clientes"],
  "customers.manage": ["crm", "Crear y editar clientes"],
  "customers.pii": ["crm", "Ver documentos de identidad completos"],
  "opportunities.read.own": ["crm", "Ver oportunidades propias"],
  "opportunities.read.all": ["crm", "Ver todas las oportunidades"],
  "opportunities.manage": ["crm", "Gestionar oportunidades y pipeline"],
  "activities.manage": ["crm", "Registrar actividades y seguimientos"],
  // Ventas
  "sales.read.own": ["ventas", "Ver ventas y cotizaciones propias"],
  "sales.read.all": ["ventas", "Ver todas las ventas y cotizaciones"],
  "quotations.manage": ["ventas", "Crear cotizaciones"],
  "reservations.manage": ["ventas", "Reservar vehículos"],
  "sales.create": ["ventas", "Registrar ventas"],
  "sales.cancel": ["ventas", "Anular ventas"],
  "sales.discount.approve": ["ventas", "Autorizar descuentos sobre el límite"],
  "sales.deliver": ["ventas", "Registrar entregas"],
  "payments.record": ["ventas", "Registrar pagos de clientes"],
  "payments.void": ["ventas", "Anular pagos"],
  "commissions.read.own": ["ventas", "Ver comisiones propias"],
  "commissions.read.all": ["ventas", "Ver todas las comisiones"],
  "commissions.manage": ["ventas", "Aprobar y liquidar comisiones"],
  // Financiamiento
  "financing.read": ["financiamiento", "Consultar financiamientos"],
  "financing.manage": ["financiamiento", "Gestionar solicitudes de financiamiento"],
  // Finanzas
  "finance.read": ["finanzas", "Consultar caja, bancos y movimientos"],
  "finance.cash": ["finanzas", "Operar cajas (apertura, cierre, movimientos)"],
  "finance.bank": ["finanzas", "Gestionar cuentas bancarias y conciliación"],
  "finance.void": ["finanzas", "Anular movimientos financieros"],
  "expenses.manage": ["finanzas", "Registrar gastos"],
  "receivables.manage": ["finanzas", "Gestionar cuentas por cobrar"],
  "payables.manage": ["finanzas", "Gestionar y pagar cuentas por pagar"],
  // Operaciones
  "maintenance.read": ["operaciones", "Consultar mantenimiento"],
  "maintenance.manage": ["operaciones", "Gestionar órdenes de mantenimiento"],
  "appointments.read.all": ["operaciones", "Ver la agenda de todos"],
  "appointments.manage": ["operaciones", "Crear y gestionar citas"],
  "branches.manage": ["operaciones", "Gestionar sucursales"],
  // Gestión
  "hr.read": ["gestion", "Consultar empleados"],
  "hr.manage": ["gestion", "Gestionar empleados, permisos y metas"],
  "marketing.read": ["gestion", "Consultar campañas"],
  "marketing.manage": ["gestion", "Gestionar campañas y promociones"],
  "reports.view": ["gestion", "Ver reportes comerciales y de inventario"],
  "reports.finance": ["gestion", "Ver reportes financieros y de rentabilidad"],
  "reports.export": ["gestion", "Exportar reportes"],
  "automations.read": ["gestion", "Ver automatizaciones y su historial"],
  "automations.manage": ["gestion", "Configurar automatizaciones"],
  // Administración
  "users.manage": ["admin", "Gestionar usuarios"],
  "roles.manage": ["admin", "Gestionar roles y permisos"],
  "audit.read": ["admin", "Consultar auditoría"],
  "settings.manage": ["admin", "Cambiar configuración global"],
} as const satisfies Record<string, readonly [string, string]>;

export type PermissionKey = keyof typeof PERMISSIONS;
export const ALL_PERMISSIONS = Object.keys(PERMISSIONS) as PermissionKey[];

const readOnly = ALL_PERMISSIONS.filter(
  (p) => p.endsWith(".read") || p.endsWith(".read.all") || p === "dashboard.view" || p === "dashboard.finance" || p === "reports.view" || p === "reports.finance" || p === "vehicles.costs.read",
);

const adminOnly: PermissionKey[] = ["users.manage", "roles.manage", "settings.manage"];

export const ROLES: Record<string, { name: string; description: string; permissions: PermissionKey[] }> = {
  superadmin: { name: "Superadministrador", description: "Acceso total al sistema", permissions: ALL_PERMISSIONS },
  director: {
    name: "Director general",
    description: "Visión completa del negocio y aprobaciones",
    permissions: ALL_PERMISSIONS.filter((p) => !adminOnly.includes(p)),
  },
  manager: {
    name: "Gerente",
    description: "Control operativo y comercial de sus sucursales",
    permissions: ALL_PERMISSIONS.filter((p) => !adminOnly.includes(p) && p !== "audit.read" && p !== "automations.manage"),
  },
  admin: {
    name: "Administrador",
    description: "Usuarios, permisos, configuración y auditoría",
    permissions: [...new Set<PermissionKey>([...readOnly, "users.manage", "roles.manage", "settings.manage", "branches.manage", "automations.manage", "reports.export"])],
  },
  finance: {
    name: "Encargado financiero",
    description: "Caja, bancos, gastos, cuentas por cobrar y pagar",
    permissions: [
      "dashboard.view", "dashboard.finance", "vehicles.read", "vehicles.costs.read", "vehicles.costs.manage",
      "purchases.read", "suppliers.read", "suppliers.manage", "customers.read.all", "sales.read.all",
      "payments.record", "payments.void", "commissions.read.all", "commissions.manage",
      "financing.read", "financing.manage", "finance.read", "finance.cash", "finance.bank", "finance.void",
      "expenses.manage", "receivables.manage", "payables.manage", "maintenance.read",
      "reports.view", "reports.finance", "reports.export",
    ],
  },
  seller: {
    name: "Vendedor",
    description: "Prospectos, oportunidades, cotizaciones y ventas propias",
    permissions: [
      "dashboard.view", "vehicles.read", "leads.read.own", "leads.manage", "customers.read.own", "customers.manage",
      "opportunities.read.own", "opportunities.manage", "activities.manage", "sales.read.own", "quotations.manage",
      "reservations.manage", "sales.create", "commissions.read.own", "financing.read", "financing.manage",
      "appointments.manage",
    ],
  },
  inventory: {
    name: "Encargado de inventario",
    description: "Vehículos, movimientos, adquisiciones y preparación",
    permissions: [
      "dashboard.view", "vehicles.read", "vehicles.create", "vehicles.update", "vehicles.status", "vehicles.price",
      "vehicles.costs.read", "vehicles.costs.manage", "vehicles.transfer", "vehicles.media",
      "purchases.read", "purchases.manage", "suppliers.read", "suppliers.manage",
      "maintenance.read", "maintenance.manage", "appointments.manage", "reports.view",
    ],
  },
  marketing: {
    name: "Marketing",
    description: "Campañas, promociones y captación de prospectos",
    permissions: ["dashboard.view", "vehicles.read", "vehicles.media", "leads.read.all", "leads.manage", "leads.assign", "marketing.read", "marketing.manage", "reports.view"],
  },
  hr: {
    name: "Recursos humanos",
    description: "Empleados, contratos, permisos, vacaciones y metas",
    permissions: ["dashboard.view", "hr.read", "hr.manage", "commissions.read.all"],
  },
  service: {
    name: "Servicio técnico",
    description: "Inspecciones, reparaciones y mantenimiento",
    permissions: ["dashboard.view", "vehicles.read", "vehicles.status", "maintenance.read", "maintenance.manage", "suppliers.read", "appointments.manage"],
  },
  auditor: {
    name: "Auditor",
    description: "Solo lectura de todo el sistema, incluida la auditoría",
    permissions: [...new Set<PermissionKey>([...readOnly, "audit.read", "reports.export", "customers.pii"])],
  },
  viewer: {
    name: "Consulta",
    description: "Consulta básica de inventario y dashboard",
    permissions: ["dashboard.view", "vehicles.read"],
  },
};
