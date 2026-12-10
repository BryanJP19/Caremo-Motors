import { db } from "../../db";
import { assertCan, can, type Ctx } from "../../rbac/guard";
import { fromCents, sumCents, toCents } from "@/lib/money";
import { IN_STOCK } from "../inventory/vehicles";
import { sumByType } from "../finance/ledger";
import { parseLocalDate, TIMEZONE } from "@/lib/format";
import { Prisma } from "@/generated/prisma/client";

export type Period = "today" | "week" | "month" | "quarter" | "year" | "custom";
export const PERIOD_LABEL: Record<Period, string> = { today: "Hoy", week: "Esta semana", month: "Este mes", quarter: "Últimos 3 meses", year: "Este año", custom: "Personalizado" };

/** Rango de fechas del período en hora de Santo Domingo. */
export function periodRange(p: Period, from?: string, to?: string): { from: Date; to: Date } {
  const todayStr = new Intl.DateTimeFormat("en-CA", { timeZone: TIMEZONE }).format(new Date()); // YYYY-MM-DD
  const [y, m, d] = todayStr.split("-").map(Number);
  const end = parseLocalDate(todayStr, true);
  const pad = (n: number) => String(n).padStart(2, "0");
  switch (p) {
    case "today": return { from: parseLocalDate(todayStr), to: end };
    case "week": {
      const dow = (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7; // lunes = 0
      const start = new Date(Date.UTC(y, m - 1, d - dow));
      return { from: parseLocalDate(start.toISOString().slice(0, 10)), to: end };
    }
    case "month": return { from: parseLocalDate(`${y}-${pad(m)}-01`), to: end };
    case "quarter": {
      const start = new Date(Date.UTC(y, m - 1 - 2, 1));
      return { from: parseLocalDate(start.toISOString().slice(0, 10)), to: end };
    }
    case "year": return { from: parseLocalDate(`${y}-01-01`), to: end };
    case "custom": {
      const f = from && /^\d{4}-\d{2}-\d{2}$/.test(from) ? from : `${y}-${pad(m)}-01`;
      const t = to && /^\d{4}-\d{2}-\d{2}$/.test(to) ? to : todayStr;
      return { from: parseLocalDate(f), to: parseLocalDate(t, true) };
    }
  }
}

function branchSql(ctx: Ctx, column: string) {
  if (ctx.allBranches) return Prisma.empty;
  if (!ctx.branchIds.length) return Prisma.sql`AND FALSE`;
  return Prisma.sql`AND ${Prisma.raw(column)} IN (${Prisma.join(ctx.branchIds)})`;
}

function sellerSql(ctx: Ctx) {
  return can(ctx, "sales.read.all") ? Prisma.empty : Prisma.sql`AND s."sellerId" = ${ctx.userId}`;
}

/** Indicadores ejecutivos calculados en vivo desde la base de datos. */
export async function dashboard(ctx: Ctx, range: { from: Date; to: Date }) {
  assertCan(ctx, "dashboard.view");
  const finance = can(ctx, "dashboard.finance");
  const salesAll = can(ctx, "sales.read.all");
  const bScope = ctx.allBranches ? {} : { branchId: { in: ctx.branchIds } };
  const sellerScope = salesAll ? {} : { sellerId: ctx.userId };
  const todayRange = periodRange("today");
  const monthRange = periodRange("month");

  const saleWhere = (r: { from: Date; to: Date }) => ({ ...bScope, ...sellerScope, status: { not: "CANCELLED" as const }, soldAt: { gte: r.from, lte: r.to } });

  const [periodSales, todaySales, monthSales, stock, soldInPeriod, reservedCount, newCustomers, openOpps, pendingFinancing] = await Promise.all([
    db.sale.findMany({ where: saleWhere(range), select: { total: true, taxAmount: true, grossProfit: true, costAtSale: true } }),
    db.sale.aggregate({ where: saleWhere(todayRange), _count: true, _sum: { total: true } }),
    db.sale.aggregate({ where: saleWhere(monthRange), _count: true, _sum: { total: true } }),
    db.vehicle.findMany({ where: { ...bScope, status: { in: IN_STOCK } }, select: { status: true, totalCost: true, listPrice: true } }),
    db.vehicle.count({ where: { ...bScope, soldAt: { gte: range.from, lte: range.to }, status: { in: ["SOLD", "DELIVERED"] } } }),
    db.vehicle.count({ where: { ...bScope, status: "RESERVED" } }),
    db.customer.count({ where: { createdAt: { gte: range.from, lte: range.to }, ...(salesAll ? {} : { ownerId: ctx.userId }) } }),
    db.opportunity.aggregate({ where: { stage: { notIn: ["WON", "LOST"] }, ...(can(ctx, "opportunities.read.all") ? (ctx.allBranches ? {} : { branchId: { in: ctx.branchIds } }) : { ownerId: ctx.userId }) }, _count: true, _sum: { amount: true } }),
    db.financingRequest.count({ where: { ...bScope, status: { in: ["DRAFT", "SUBMITTED", "IN_REVIEW", "APPROVED"] } } }),
  ]);

  const revenueCents = sumCents(periodSales.map((s) => fromCents(toCents(s.total) - toCents(s.taxAmount))));
  const grossProfitCents = sumCents(periodSales.map((s) => s.grossProfit));

  const kpis = {
    salesToday: { count: todaySales._count, total: todaySales._sum.total?.toString() ?? "0" },
    salesMonth: { count: monthSales._count, total: monthSales._sum.total?.toString() ?? "0" },
    salesPeriod: { count: periodSales.length, revenue: fromCents(revenueCents) },
    available: stock.filter((v) => ["AVAILABLE", "READY_FOR_SALE", "IN_NEGOTIATION"].includes(v.status)).length,
    inStock: stock.length,
    reserved: reservedCount,
    soldPeriod: soldInPeriod,
    newCustomers,
    openOpps: { count: openOpps._count, amount: openOpps._sum.amount?.toString() ?? "0" },
    pendingFinancing,
    // Financieros (solo con permiso)
    inventoryValueCost: finance ? fromCents(sumCents(stock.map((v) => v.totalCost))) : null,
    inventoryValueList: finance ? fromCents(sumCents(stock.map((v) => v.listPrice))) : null,
    grossProfit: finance ? fromCents(grossProfitCents) : null,
    expenses: null as string | null,
    netProfit: null as string | null,
    income: null as string | null,
    receivables: null as string | null,
    payables: null as string | null,
  };

  if (finance) {
    const [expenses, txs, ar, ap] = await Promise.all([
      db.expense.aggregate({ where: { ...bScope, status: { not: "VOID" }, date: { gte: range.from, lte: range.to }, vehicleId: null }, _sum: { amount: true } }),
      db.transaction.findMany({ where: { ...bScope, voidedAt: null, date: { gte: range.from, lte: range.to }, type: { in: ["INCOME"] } }, select: { type: true, amount: true } }),
      db.accountReceivable.aggregate({ where: { status: { in: ["OPEN", "PARTIAL"] }, ...(ctx.allBranches ? {} : { sale: { branchId: { in: ctx.branchIds } } }) }, _sum: { balance: true } }),
      db.accountPayable.aggregate({ where: { status: { in: ["OPEN", "PARTIAL"] } }, _sum: { balance: true } }),
    ]);
    // Gastos de vehículos ya están en el costo de venta: solo se restan los gastos operativos.
    const opex = toCents(expenses._sum.amount);
    kpis.expenses = fromCents(opex);
    kpis.netProfit = fromCents(grossProfitCents - opex);
    kpis.income = fromCents(sumByType(txs).inflow);
    kpis.receivables = ar._sum.balance?.toString() ?? "0";
    kpis.payables = ap._sum.balance?.toString() ?? "0";
  }
  return kpis;
}

/** Ventas e ingresos/gastos por mes (12 meses) para los gráficos. */
export async function monthlySeries(ctx: Ctx) {
  assertCan(ctx, "dashboard.view");
  const since = new Date(Date.now() - 365 * 86_400_000);
  const sales = await db.$queryRaw<{ ym: string; units: bigint; revenue: string; profit: string }[]>`
    SELECT to_char(s."soldAt" AT TIME ZONE ${TIMEZONE}, 'YYYY-MM') AS ym, COUNT(*) AS units,
           COALESCE(SUM(s."total" - s."taxAmount"),0)::text AS revenue, COALESCE(SUM(s."grossProfit"),0)::text AS profit
    FROM sales s WHERE s.status <> 'CANCELLED' AND s."soldAt" >= ${since} ${branchSql(ctx, `s."branchId"`)} ${sellerSql(ctx)}
    GROUP BY 1 ORDER BY 1`;
  let cash: { ym: string; inflow: string; outflow: string }[] = [];
  if (can(ctx, "dashboard.finance")) {
    cash = await db.$queryRaw<{ ym: string; inflow: string; outflow: string }[]>`
      SELECT to_char(t."date" AT TIME ZONE ${TIMEZONE}, 'YYYY-MM') AS ym,
             COALESCE(SUM(CASE WHEN t.type IN ('INCOME','ADJUSTMENT_IN') THEN t.amount ELSE 0 END),0)::text AS inflow,
             COALESCE(SUM(CASE WHEN t.type IN ('EXPENSE','ADJUSTMENT_OUT') THEN t.amount ELSE 0 END),0)::text AS outflow
      FROM transactions t WHERE t."voidedAt" IS NULL AND t."date" >= ${since} ${branchSql(ctx, `t."branchId"`)}
      GROUP BY 1 ORDER BY 1`;
  }
  const months: string[] = [];
  const now = new Date();
  for (let i = 11; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    months.push(d.toISOString().slice(0, 7));
  }
  const sMap = new Map(sales.map((r) => [r.ym, r]));
  const cMap = new Map(cash.map((r) => [r.ym, r]));
  const showProfit = can(ctx, "vehicles.costs.read");
  return months.map((ym) => ({
    ym,
    label: new Intl.DateTimeFormat("es-DO", { month: "short", timeZone: "UTC" }).format(new Date(`${ym}-15T00:00:00Z`)),
    units: Number(sMap.get(ym)?.units ?? 0),
    revenue: Number(sMap.get(ym)?.revenue ?? 0),
    profit: showProfit ? Number(sMap.get(ym)?.profit ?? 0) : null,
    inflow: Number(cMap.get(ym)?.inflow ?? 0),
    outflow: Number(cMap.get(ym)?.outflow ?? 0),
  }));
}

export async function salesByBrand(ctx: Ctx, range: { from: Date; to: Date }) {
  const rows = await db.$queryRaw<{ brand: string; units: bigint; revenue: string; profit: string }[]>`
    SELECT b.name AS brand, COUNT(*) AS units, COALESCE(SUM(s."total" - s."taxAmount"),0)::text AS revenue, COALESCE(SUM(s."grossProfit"),0)::text AS profit
    FROM sales s JOIN vehicles v ON v.id = s."vehicleId" JOIN vehicle_brands b ON b.id = v."brandId"
    WHERE s.status <> 'CANCELLED' AND s."soldAt" BETWEEN ${range.from} AND ${range.to} ${branchSql(ctx, `s."branchId"`)} ${sellerSql(ctx)}
    GROUP BY b.name ORDER BY units DESC LIMIT 12`;
  const showProfit = can(ctx, "vehicles.costs.read");
  return rows.map((r) => ({ brand: r.brand, units: Number(r.units), revenue: Number(r.revenue), profit: showProfit ? Number(r.profit) : null }));
}

export async function sellerPerformance(ctx: Ctx, range: { from: Date; to: Date }) {
  if (!can(ctx, "sales.read.all")) return [];
  const rows = await db.$queryRaw<{ seller: string; units: bigint; revenue: string; profit: string; commission: string }[]>`
    SELECT u.name AS seller, COUNT(s.id) AS units, COALESCE(SUM(s."total" - s."taxAmount"),0)::text AS revenue,
           COALESCE(SUM(s."grossProfit"),0)::text AS profit,
           COALESCE((SELECT SUM(c.amount) FROM commissions c WHERE c."userId" = u.id AND c.status <> 'VOID' AND c."createdAt" BETWEEN ${range.from} AND ${range.to}),0)::text AS commission
    FROM sales s JOIN users u ON u.id = s."sellerId"
    WHERE s.status <> 'CANCELLED' AND s."soldAt" BETWEEN ${range.from} AND ${range.to} ${branchSql(ctx, `s."branchId"`)}
    GROUP BY u.id, u.name ORDER BY revenue DESC`;
  const showProfit = can(ctx, "vehicles.costs.read");
  return rows.map((r) => ({ seller: r.seller, units: Number(r.units), revenue: Number(r.revenue), profit: showProfit ? Number(r.profit) : null, commission: Number(r.commission) }));
}

export async function funnel(ctx: Ctx, range: { from: Date; to: Date }) {
  const scope = can(ctx, "opportunities.read.all") ? (ctx.allBranches ? {} : { branchId: { in: ctx.branchIds } }) : { ownerId: ctx.userId };
  const rows = await db.opportunity.groupBy({ by: ["stage"], where: { ...scope, createdAt: { gte: range.from, lte: range.to } }, _count: true });
  return rows.map((r) => ({ stage: r.stage, count: r._count }));
}

/** Rotación: días promedio en inventario de los vendidos y antigüedad del stock actual. */
export async function inventoryAging(ctx: Ctx, range: { from: Date; to: Date }) {
  const sold = await db.$queryRaw<{ avg_days: number | null; n: bigint }[]>`
    SELECT AVG(EXTRACT(EPOCH FROM (v."soldAt" - COALESCE(v."receivedAt", v."createdAt"))) / 86400)::float AS avg_days, COUNT(*) AS n
    FROM vehicles v WHERE v."soldAt" BETWEEN ${range.from} AND ${range.to} AND v.status IN ('SOLD','DELIVERED') ${branchSql(ctx, `v."branchId"`)}`;
  const buckets = await db.$queryRaw<{ bucket: string; n: bigint }[]>`
    SELECT CASE
      WHEN now() - COALESCE(v."receivedAt", v."createdAt") < interval '30 days' THEN '0-30'
      WHEN now() - COALESCE(v."receivedAt", v."createdAt") < interval '60 days' THEN '31-60'
      WHEN now() - COALESCE(v."receivedAt", v."createdAt") < interval '90 days' THEN '61-90'
      ELSE '90+' END AS bucket, COUNT(*) AS n
    FROM vehicles v WHERE v.status IN ('RECEIVED','IN_INSPECTION','IN_REPAIR','READY_FOR_SALE','AVAILABLE','RESERVED','IN_NEGOTIATION') ${branchSql(ctx, `v."branchId"`)}
    GROUP BY 1`;
  const order = ["0-30", "31-60", "61-90", "90+"];
  const map = new Map(buckets.map((b) => [b.bucket, Number(b.n)]));
  return { avgDaysToSell: sold[0]?.avg_days ?? null, soldCount: Number(sold[0]?.n ?? 0), buckets: order.map((b) => ({ bucket: b, count: map.get(b) ?? 0 })) };
}

export async function customerGrowth(ctx: Ctx) {
  const rows = await db.$queryRaw<{ ym: string; n: bigint }[]>`
    SELECT to_char(c."createdAt" AT TIME ZONE ${TIMEZONE}, 'YYYY-MM') AS ym, COUNT(*) AS n FROM customers c
    WHERE c."createdAt" >= now() - interval '12 months' ${can(ctx, "customers.read.all") ? Prisma.empty : Prisma.sql`AND c."ownerId" = ${ctx.userId}`}
    GROUP BY 1 ORDER BY 1`;
  return rows.map((r) => ({ ym: r.ym, count: Number(r.n) }));
}

// ── Reportes ─────────────────────────────────────────────────
export async function profitabilityByVehicle(ctx: Ctx, range: { from: Date; to: Date }) {
  assertCan(ctx, "reports.finance");
  return db.sale.findMany({
    where: { status: { not: "CANCELLED" }, soldAt: { gte: range.from, lte: range.to }, ...(ctx.allBranches ? {} : { branchId: { in: ctx.branchIds } }) },
    orderBy: { soldAt: "desc" },
    include: { vehicle: { select: { code: true, year: true, receivedAt: true, createdAt: true, brand: { select: { name: true } }, model: { select: { name: true } } } }, seller: { select: { name: true } }, branch: { select: { name: true } } },
  });
}

export async function expensesByCategory(ctx: Ctx, range: { from: Date; to: Date }) {
  assertCan(ctx, "reports.finance");
  const rows = await db.$queryRaw<{ category: string; total: string; n: bigint }[]>`
    SELECT c.name AS category, SUM(e.amount)::text AS total, COUNT(*) AS n FROM expenses e JOIN expense_categories c ON c.id = e."categoryId"
    WHERE e.status <> 'VOID' AND e.date BETWEEN ${range.from} AND ${range.to} ${branchSql(ctx, `e."branchId"`)}
    GROUP BY c.name ORDER BY SUM(e.amount) DESC`;
  return rows.map((r) => ({ category: r.category, total: r.total, count: Number(r.n) }));
}

export async function leadConversion(ctx: Ctx, range: { from: Date; to: Date }) {
  assertCan(ctx, "reports.view");
  const rows = await db.$queryRaw<{ source: string; leads: bigint; converted: bigint }[]>`
    SELECT l.source::text AS source, COUNT(*) AS leads, COUNT(*) FILTER (WHERE l.status = 'CONVERTED') AS converted
    FROM leads l WHERE l."createdAt" BETWEEN ${range.from} AND ${range.to} ${branchSql(ctx, `l."branchId"`)}
    GROUP BY 1 ORDER BY 2 DESC`;
  return rows.map((r) => ({ source: r.source, leads: Number(r.leads), converted: Number(r.converted), rate: Number(r.leads) ? (Number(r.converted) / Number(r.leads)) * 100 : 0 }));
}

export async function repeatCustomers(ctx: Ctx) {
  assertCan(ctx, "reports.view");
  const rows = await db.$queryRaw<{ buyers: bigint; repeat: bigint }[]>`
    SELECT COUNT(*) AS buyers, COUNT(*) FILTER (WHERE n > 1) AS repeat FROM (
      SELECT s."customerId", COUNT(*) AS n FROM sales s WHERE s.status <> 'CANCELLED' ${branchSql(ctx, `s."branchId"`)} GROUP BY 1) x`;
  return { buyers: Number(rows[0]?.buyers ?? 0), repeat: Number(rows[0]?.repeat ?? 0) };
}
