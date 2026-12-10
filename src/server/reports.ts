import "server-only";
import { db } from "./db";
import { can, type Ctx } from "./rbac/guard";
import type { PermissionKey } from "./rbac/catalog";
import { customerScope } from "./modules/crm/service";
import { expensesByCategory, leadConversion, profitabilityByVehicle, salesByBrand, sellerPerformance } from "./modules/analytics/service";
import { segment } from "./modules/ops/marketing";
import type { Table } from "@/lib/tabular";
import { CAMPAIGN_CHANNEL, DEBT_STATUS, LEAD_SOURCE, SALE_STATUS, VEHICLE_STATUS } from "@/lib/labels";

/**
 * Catálogo de reportes. Cada uno declara su permiso y devuelve una tabla que se usa igual
 * en pantalla, en la exportación CSV/Excel y en la versión imprimible (PDF).
 */
export type Range = { from: Date; to: Date };
export type ReportDef = {
  key: string;
  title: string;
  group: "Comercial" | "Inventario" | "Finanzas" | "Marketing";
  description: string;
  permissions: PermissionKey[]; // se requieren todos
  usesPeriod: boolean;
  personalData?: boolean;
  run: (ctx: Ctx, range: Range) => Promise<Table>;
};

const branchWhere = (ctx: Ctx) => (ctx.allBranches ? {} : { branchId: { in: ctx.branchIds } });
const DAY = 86_400_000;
const fullName = (c: { firstName: string; lastName: string | null; companyName?: string | null }) => c.companyName || `${c.firstName} ${c.lastName ?? ""}`.trim();

export const REPORTS: ReportDef[] = [
  {
    key: "ventas", title: "Ventas del período", group: "Comercial", usesPeriod: true, permissions: ["reports.view", "sales.read.all"],
    description: "Cada venta con cliente, vehículo, vendedor, cobros y saldo.",
    async run(ctx, r) {
      const rows = await db.sale.findMany({
        where: { soldAt: { gte: r.from, lte: r.to }, ...branchWhere(ctx) }, orderBy: { soldAt: "asc" },
        include: { customer: { select: { firstName: true, lastName: true, companyName: true } }, vehicle: { select: { code: true, year: true, brand: { select: { name: true } }, model: { select: { name: true } } } }, seller: { select: { name: true } }, branch: { select: { name: true } } },
      });
      return {
        columns: [{ key: "number", label: "Venta" }, { key: "date", label: "Fecha", type: "date" }, { key: "customer", label: "Cliente" }, { key: "vehicle", label: "Vehículo" }, { key: "seller", label: "Vendedor" }, { key: "branch", label: "Sucursal" }, { key: "status", label: "Estado" }, { key: "total", label: "Total", type: "money" }, { key: "paid", label: "Cobrado", type: "money" }, { key: "balance", label: "Saldo", type: "money" }],
        rows: rows.map((s) => ({ number: s.number, date: s.soldAt, customer: fullName(s.customer), vehicle: `${s.vehicle.code} ${s.vehicle.brand.name} ${s.vehicle.model.name} ${s.vehicle.year}`, seller: s.seller?.name ?? "", branch: s.branch.name, status: SALE_STATUS[s.status], total: s.status === "CANCELLED" ? 0 : s.total, paid: s.paidAmount, balance: s.status === "CANCELLED" ? 0 : s.balance })),
      };
    },
  },
  {
    key: "rentabilidad", title: "Rentabilidad por vehículo", group: "Finanzas", usesPeriod: true, permissions: ["reports.finance", "vehicles.costs.read"],
    description: "Precio neto, costo real acumulado, ganancia bruta, margen y días en inventario de cada vehículo vendido.",
    async run(ctx, r) {
      const rows = await profitabilityByVehicle(ctx, r);
      return {
        columns: [{ key: "number", label: "Venta" }, { key: "date", label: "Fecha", type: "date" }, { key: "vehicle", label: "Vehículo" }, { key: "seller", label: "Vendedor" }, { key: "days", label: "Días en inventario", type: "int" }, { key: "net", label: "Precio neto", type: "money" }, { key: "cost", label: "Costo real", type: "money" }, { key: "profit", label: "Ganancia bruta", type: "money" }, { key: "margin", label: "Margen", type: "pct" }],
        rows: rows.map((s) => {
          const net = Number(s.total) - Number(s.taxAmount);
          const from = s.vehicle.receivedAt ?? s.vehicle.createdAt;
          return { number: s.number, date: s.soldAt, vehicle: `${s.vehicle.code} ${s.vehicle.brand.name} ${s.vehicle.model.name} ${s.vehicle.year}`, seller: s.seller?.name ?? "", days: Math.max(0, Math.round((s.soldAt.getTime() - from.getTime()) / DAY)), net, cost: s.costAtSale, profit: s.grossProfit, margin: net ? (Number(s.grossProfit) / net) * 100 : null };
        }),
      };
    },
  },
  {
    key: "marcas", title: "Ventas por marca", group: "Comercial", usesPeriod: true, permissions: ["reports.view"],
    description: "Unidades e ingresos netos por marca.",
    async run(ctx, r) {
      const rows = await salesByBrand(ctx, r);
      const profit = can(ctx, "vehicles.costs.read");
      return { columns: [{ key: "brand", label: "Marca" }, { key: "units", label: "Unidades", type: "int" }, { key: "revenue", label: "Ingresos netos", type: "money" }, ...(profit ? [{ key: "profit", label: "Ganancia bruta", type: "money" as const }] : [])], rows };
    },
  },
  {
    key: "vendedores", title: "Desempeño de vendedores", group: "Comercial", usesPeriod: true, permissions: ["reports.view", "sales.read.all"],
    description: "Unidades, ingresos y comisiones generadas por vendedor.",
    async run(ctx, r) {
      const rows = await sellerPerformance(ctx, r);
      const profit = can(ctx, "vehicles.costs.read");
      return { columns: [{ key: "seller", label: "Vendedor" }, { key: "units", label: "Unidades", type: "int" }, { key: "revenue", label: "Ingresos netos", type: "money" }, ...(profit ? [{ key: "profit", label: "Ganancia bruta", type: "money" as const }] : []), { key: "commission", label: "Comisiones", type: "money" }], rows };
    },
  },
  {
    key: "prospectos", title: "Conversión de prospectos por fuente", group: "Marketing", usesPeriod: true, permissions: ["reports.view"],
    description: "Cuántos prospectos llegó por cada canal y cuántos se convirtieron en clientes.",
    async run(ctx, r) {
      const rows = await leadConversion(ctx, r);
      return { columns: [{ key: "source", label: "Fuente" }, { key: "leads", label: "Prospectos", type: "int" }, { key: "converted", label: "Convertidos", type: "int" }, { key: "rate", label: "Conversión", type: "pct" }], rows: rows.map((x) => ({ ...x, source: LEAD_SOURCE[x.source] ?? x.source })) };
    },
  },
  {
    key: "inventario", title: "Inventario actual y antigüedad", group: "Inventario", usesPeriod: false, permissions: ["reports.view", "vehicles.read"],
    description: "Vehículos en existencia con estado, precio, días en inventario y, si tienes permiso, costo y margen esperado.",
    async run(ctx) {
      const rows = await db.vehicle.findMany({
        where: { status: { notIn: ["SOLD", "DELIVERED", "WITHDRAWN"] }, ...branchWhere(ctx) }, orderBy: { createdAt: "asc" },
        include: { brand: { select: { name: true } }, model: { select: { name: true } }, branch: { select: { name: true } } },
      });
      const costs = can(ctx, "vehicles.costs.read");
      const now = Date.now();
      return {
        columns: [{ key: "code", label: "Código" }, { key: "vehicle", label: "Vehículo" }, { key: "vin", label: "VIN" }, { key: "branch", label: "Sucursal" }, { key: "status", label: "Estado" }, { key: "days", label: "Días en inventario", type: "int" }, { key: "price", label: "Precio", type: "money" }, ...(costs ? [{ key: "cost", label: "Costo real", type: "money" as const }, { key: "margin", label: "Margen esperado", type: "money" as const }] : [])],
        rows: rows.map((v) => ({ code: v.code, vehicle: `${v.brand.name} ${v.model.name} ${v.year}`, vin: v.vin, branch: v.branch.name, status: VEHICLE_STATUS[v.status], days: Math.round((now - (v.receivedAt ?? v.createdAt).getTime()) / DAY), price: v.listPrice, ...(costs ? { cost: v.totalCost, margin: Number(v.listPrice) - Number(v.totalCost) } : {}) })),
      };
    },
  },
  {
    key: "gastos", title: "Gastos por categoría", group: "Finanzas", usesPeriod: true, permissions: ["reports.finance"],
    description: "Total y cantidad de gastos no anulados por categoría.",
    async run(ctx, r) {
      return { columns: [{ key: "category", label: "Categoría" }, { key: "count", label: "Gastos", type: "int" }, { key: "total", label: "Total", type: "money" }], rows: await expensesByCategory(ctx, r) };
    },
  },
  {
    key: "flujo", title: "Ingresos y egresos", group: "Finanzas", usesPeriod: true, permissions: ["reports.finance", "finance.read"],
    description: "Movimientos de dinero del período, sin transferencias internas ni anulados.",
    async run(ctx, r) {
      const rows = await db.transaction.findMany({
        where: { voidedAt: null, type: { notIn: ["TRANSFER_IN", "TRANSFER_OUT"] }, date: { gte: r.from, lte: r.to }, ...branchWhere(ctx) }, orderBy: { date: "asc" },
        include: { cashRegister: { select: { name: true } }, bankAccount: { select: { name: true } }, branch: { select: { name: true } } },
      });
      const IN = ["INCOME", "ADJUSTMENT_IN"];
      return {
        columns: [{ key: "date", label: "Fecha", type: "date" }, { key: "description", label: "Descripción" }, { key: "account", label: "Caja o banco" }, { key: "branch", label: "Sucursal" }, { key: "reference", label: "Referencia" }, { key: "inflow", label: "Entrada", type: "money" }, { key: "outflow", label: "Salida", type: "money" }],
        rows: rows.map((t) => ({ date: t.date, description: t.description, account: t.cashRegister?.name ?? t.bankAccount?.name ?? "", branch: t.branch.name, reference: t.reference ?? "", inflow: IN.includes(t.type) ? t.amount : null, outflow: IN.includes(t.type) ? null : t.amount })),
      };
    },
  },
  {
    key: "cxc", title: "Cuentas por cobrar", group: "Finanzas", usesPeriod: false, permissions: ["reports.finance", "finance.read"],
    description: "Saldos pendientes de clientes con vencimiento y días de atraso.",
    async run(ctx) {
      const rows = await db.accountReceivable.findMany({ where: { status: { in: ["OPEN", "PARTIAL"] }, ...(ctx.allBranches ? {} : { sale: { branchId: { in: ctx.branchIds } } }) }, orderBy: { dueDate: "asc" }, include: { customer: { select: { firstName: true, lastName: true, companyName: true } }, sale: { select: { number: true } } } });
      const now = Date.now();
      return {
        columns: [{ key: "customer", label: "Cliente" }, { key: "sale", label: "Venta" }, { key: "due", label: "Vence", type: "date" }, { key: "late", label: "Días de atraso", type: "int" }, { key: "amount", label: "Monto", type: "money" }, { key: "balance", label: "Saldo", type: "money" }, { key: "status", label: "Estado" }],
        rows: rows.map((a) => ({ customer: fullName(a.customer), sale: a.sale?.number ?? a.description, due: a.dueDate, late: a.dueDate && a.dueDate.getTime() < now ? Math.floor((now - a.dueDate.getTime()) / DAY) : 0, amount: a.amount, balance: a.balance, status: DEBT_STATUS[a.status] })),
      };
    },
  },
  {
    key: "cxp", title: "Cuentas por pagar", group: "Finanzas", usesPeriod: false, permissions: ["reports.finance", "finance.read"],
    description: "Deudas pendientes con proveedores y su vencimiento.",
    async run() {
      const rows = await db.accountPayable.findMany({ where: { status: { in: ["OPEN", "PARTIAL"] } }, orderBy: { dueDate: "asc" }, include: { supplier: { select: { name: true } } } });
      return {
        columns: [{ key: "supplier", label: "Proveedor" }, { key: "description", label: "Concepto" }, { key: "due", label: "Vence", type: "date" }, { key: "amount", label: "Monto", type: "money" }, { key: "balance", label: "Saldo", type: "money" }, { key: "status", label: "Estado" }],
        rows: rows.map((a) => ({ supplier: a.supplier.name, description: a.description, due: a.dueDate, amount: a.amount, balance: a.balance, status: DEBT_STATUS[a.status] })),
      };
    },
  },
  {
    key: "clientes", title: "Clientes y compras", group: "Comercial", usesPeriod: false, permissions: ["reports.view", "customers.read.all"], personalData: true,
    description: "Clientes con cantidad de compras y monto total comprado.",
    async run(ctx) {
      const rows = await db.customer.findMany({ where: { ...customerScope(ctx), archivedAt: null }, orderBy: { createdAt: "asc" }, take: 10000, select: { firstName: true, lastName: true, companyName: true, phone: true, email: true, city: true, source: true, createdAt: true, sales: { where: { status: { not: "CANCELLED" } }, select: { total: true } } } });
      return {
        columns: [{ key: "name", label: "Cliente" }, { key: "phone", label: "Teléfono" }, { key: "email", label: "Correo" }, { key: "city", label: "Ciudad" }, { key: "source", label: "Fuente" }, { key: "since", label: "Cliente desde", type: "date" }, { key: "purchases", label: "Compras", type: "int" }, { key: "total", label: "Total comprado", type: "money" }],
        rows: rows.map((c) => ({ name: fullName(c), phone: c.phone, email: c.email, city: c.city, source: c.source ? LEAD_SOURCE[c.source] ?? c.source : "", since: c.createdAt, purchases: c.sales.length, total: c.sales.reduce((a, s) => a + Number(s.total), 0) })),
      };
    },
  },
  {
    key: "segmento", title: "Segmento de marketing", group: "Marketing", usesPeriod: false, permissions: ["marketing.read", "reports.export"], personalData: true,
    description: "Clientes que aceptaron recibir comunicaciones, listos para importar en la herramienta de envío.",
    async run(ctx) {
      const rows = await segment(ctx, {});
      return {
        columns: [{ key: "firstName", label: "Nombre" }, { key: "lastName", label: "Apellido" }, { key: "email", label: "Correo" }, { key: "phone", label: "Teléfono" }, { key: "source", label: "Fuente" }, { key: "createdAt", label: "Alta", type: "date" }],
        rows: rows.map((c) => ({ ...c, source: c.source ? LEAD_SOURCE[c.source] ?? c.source : "" })),
      };
    },
  },
  {
    key: "campanas", title: "Rendimiento de campañas", group: "Marketing", usesPeriod: false, permissions: ["marketing.read"],
    description: "Prospectos, ventas, conversión y costo por prospecto de cada campaña.",
    async run(ctx) {
      const { campaignPerformance } = await import("./modules/ops/marketing");
      const rows = await campaignPerformance(ctx);
      return {
        columns: [{ key: "name", label: "Campaña" }, { key: "channel", label: "Canal" }, { key: "start", label: "Inicio", type: "date" }, { key: "spent", label: "Invertido", type: "money" }, { key: "leads", label: "Prospectos", type: "int" }, { key: "sales", label: "Ventas", type: "int" }, { key: "conversion", label: "Conversión", type: "pct" }, { key: "cpl", label: "Costo por prospecto", type: "money" }, { key: "revenue", label: "Ingresos", type: "money" }],
        rows: rows.map((c) => ({ name: c.name, channel: CAMPAIGN_CHANNEL[c.channel] ?? c.channel, start: c.startDate, spent: c.spent, leads: c.leadsCount, sales: c.salesCount, conversion: c.conversion, cpl: c.costPerLeadCents === null ? null : c.costPerLeadCents / 100, revenue: c.revenueCents / 100 })),
      };
    },
  },
];

export function reportsFor(ctx: Ctx) {
  return REPORTS.filter((r) => r.permissions.every((p) => can(ctx, p)));
}

export function findReport(ctx: Ctx, key: string) {
  const r = REPORTS.find((x) => x.key === key);
  return r && r.permissions.every((p) => can(ctx, p)) ? r : null;
}
