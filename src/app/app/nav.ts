import type { PermissionKey } from "@/server/rbac/catalog";

export type NavItem = { href: string; label: string; icon: string; any?: PermissionKey[] };
export type NavGroup = { label: string; items: NavItem[] };

/** Navegación por departamentos. Cada ítem se muestra solo si el usuario tiene alguno de sus permisos. */
export const NAV: NavGroup[] = [
  {
    label: "General",
    items: [
      { href: "/app", label: "Dashboard", icon: "gauge", any: ["dashboard.view"] },
      { href: "/app/mi-actividad", label: "Mi actividad", icon: "list-checks" },
      { href: "/app/notificaciones", label: "Notificaciones", icon: "bell" },
    ],
  },
  {
    label: "Comercial",
    items: [
      { href: "/app/crm", label: "Pipeline", icon: "kanban", any: ["opportunities.read.all", "opportunities.read.own"] },
      { href: "/app/crm/prospectos", label: "Prospectos", icon: "user-plus", any: ["leads.read.all", "leads.read.own"] },
      { href: "/app/clientes", label: "Clientes", icon: "users", any: ["customers.read.all", "customers.read.own"] },
      { href: "/app/ventas", label: "Ventas", icon: "badge-dollar", any: ["sales.read.all", "sales.read.own"] },
      { href: "/app/ventas/cotizaciones", label: "Cotizaciones", icon: "file-text", any: ["sales.read.all", "sales.read.own"] },
      { href: "/app/agenda", label: "Agenda", icon: "calendar", any: ["appointments.manage", "appointments.read.all"] },
    ],
  },
  {
    label: "Operaciones",
    items: [
      { href: "/app/inventario", label: "Inventario", icon: "car", any: ["vehicles.read"] },
      { href: "/app/adquisiciones", label: "Adquisiciones", icon: "package", any: ["purchases.read"] },
      { href: "/app/proveedores", label: "Proveedores", icon: "truck", any: ["suppliers.read"] },
      { href: "/app/mantenimiento", label: "Mantenimiento", icon: "wrench", any: ["maintenance.read"] },
      { href: "/app/sucursales", label: "Sucursales", icon: "building", any: ["branches.manage"] },
    ],
  },
  {
    label: "Finanzas",
    items: [
      { href: "/app/finanzas/caja", label: "Caja", icon: "wallet", any: ["finance.read"] },
      { href: "/app/finanzas/bancos", label: "Bancos", icon: "landmark", any: ["finance.read"] },
      { href: "/app/finanzas/movimientos", label: "Ingresos y egresos", icon: "arrow-left-right", any: ["finance.read"] },
      { href: "/app/finanzas/gastos", label: "Gastos", icon: "receipt", any: ["finance.read"] },
      { href: "/app/finanzas/cuentas-por-cobrar", label: "Cuentas por cobrar", icon: "hand-coins", any: ["finance.read"] },
      { href: "/app/finanzas/cuentas-por-pagar", label: "Cuentas por pagar", icon: "file-minus", any: ["finance.read"] },
      { href: "/app/financiamiento", label: "Financiamiento", icon: "percent", any: ["financing.read"] },
      { href: "/app/ventas/comisiones", label: "Comisiones", icon: "coins", any: ["commissions.read.all", "commissions.read.own"] },
    ],
  },
  {
    label: "Gestión",
    items: [
      { href: "/app/empleados", label: "Empleados", icon: "id-card", any: ["hr.read"] },
      { href: "/app/marketing", label: "Marketing", icon: "megaphone", any: ["marketing.read"] },
      { href: "/app/reportes", label: "Reportes", icon: "bar-chart", any: ["reports.view", "reports.finance"] },
      { href: "/app/automatizaciones", label: "Automatizaciones", icon: "zap", any: ["automations.read"] },
    ],
  },
  {
    label: "Administración",
    items: [
      { href: "/app/admin/usuarios", label: "Usuarios", icon: "user-cog", any: ["users.manage"] },
      { href: "/app/admin/roles", label: "Roles y permisos", icon: "shield", any: ["roles.manage"] },
      { href: "/app/admin/auditoria", label: "Auditoría", icon: "scroll", any: ["audit.read"] },
      { href: "/app/admin/configuracion", label: "Configuración", icon: "settings", any: ["settings.manage"] },
    ],
  },
];

export function visibleNav(perms: ReadonlySet<string>): NavGroup[] {
  return NAV.map((g) => ({ ...g, items: g.items.filter((i) => !i.any || i.any.some((p) => perms.has(p))) })).filter((g) => g.items.length);
}
