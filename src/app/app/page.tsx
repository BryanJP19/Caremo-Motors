import { erpPage } from "@/components/ui/page";
import Link from "next/link";
import { requirePage } from "@/server/auth/next";
import { can } from "@/server/rbac/guard";
import { customerGrowth, dashboard, funnel, inventoryAging, monthlySeries, periodRange, salesByBrand, sellerPerformance, PERIOD_LABEL } from "@/server/modules/analytics/service";
import { myAgenda } from "@/server/modules/crm/service";
import { db } from "@/server/db";
import { PageHeader, Panel, Stat, DemoNotice } from "@/components/ui/kit";
import { BarsChart, HBars } from "@/components/charts";
import { money, compactMoney, num, dateTime, inputDate } from "@/lib/format";
import { STAGE, STAGES } from "@/lib/labels";
import { PeriodFilter, readPeriod } from "./period-filter";

export const metadata = { title: "Dashboard" };

async function DashboardPage(props: { searchParams: Promise<Record<string, string | undefined>> }) {
  const ctx = await requirePage("dashboard.view");
  const sp = await props.searchParams;
  const { period, from, to } = readPeriod(sp);
  const range = periodRange(period, from, to);

  const [k, series, brands, sellers, stages, aging, growth, agenda, demo] = await Promise.all([
    dashboard(ctx, range),
    monthlySeries(ctx),
    salesByBrand(ctx, range),
    sellerPerformance(ctx, range),
    funnel(ctx, range),
    inventoryAging(ctx, range),
    customerGrowth(ctx),
    myAgenda(ctx),
    db.auditLog.findFirst({ where: { action: "seed_demo" }, select: { id: true } }),
  ]);
  const finance = can(ctx, "dashboard.finance");
  const showProfit = can(ctx, "vehicles.costs.read");
  const stageMap = new Map(stages.map((s) => [s.stage, s.count]));
  const overdue = agenda.activities.filter((a) => a.dueAt && a.dueAt < new Date()).length + agenda.tasks.filter((t) => t.dueAt && t.dueAt < new Date()).length;

  return (
    <>
      <PageHeader
        title={`Hola, ${ctx.name.split(" ")[0]}`}
        description={<>Estado del negocio: {PERIOD_LABEL[period].toLowerCase()} ({inputDate(range.from).split("-").reverse().join("/")} – {inputDate(range.to).split("-").reverse().join("/")}). {demo && <DemoNotice />}</>}
        actions={<PeriodFilter period={period} from={from ?? inputDate(range.from)} to={to ?? inputDate(range.to)} />}
      />

      {(overdue > 0 || agenda.activities.length + agenda.tasks.length > 0) && (
        <Link href="/app/mi-actividad" className={`mb-5 flex items-center justify-between rounded-[10px] border px-4 py-3 text-[13.5px] ${overdue ? "border-signal/30 bg-signal-50 text-signal" : "border-brand-100 bg-brand-50 text-brand-700"}`}>
          <span>
            Tienes <b>{agenda.activities.length + agenda.tasks.length}</b> seguimientos y tareas pendientes{overdue ? <>, <b>{overdue}</b> vencidos</> : null}.
          </span>
          <span className="font-semibold">Ver mi actividad</span>
        </Link>
      )}

      <section aria-label="Indicadores comerciales" className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Stat label="Ventas de hoy" value={num(k.salesToday.count)} sub={compactMoney(k.salesToday.total)} />
        <Stat label="Ventas del mes" value={num(k.salesMonth.count)} sub={compactMoney(k.salesMonth.total)} />
        <Stat label="Vehículos disponibles" value={num(k.available)} sub={`${num(k.inStock)} en inventario total`} />
        <Stat label="Reservados" value={num(k.reserved)} />
        <Stat label="Vendidos en el período" value={num(k.soldPeriod)} />
        <Stat label="Clientes nuevos" value={num(k.newCustomers)} />
        <Stat label="Oportunidades abiertas" value={num(k.openOpps.count)} sub={compactMoney(k.openOpps.amount)} />
        <Stat label="Financiamientos en curso" value={num(k.pendingFinancing)} />
        {finance && (
          <>
            <Stat label="Ingresos (cobros)" value={compactMoney(k.income)} sub="Dinero recibido en el período" />
            <Stat label="Gastos operativos" value={compactMoney(k.expenses)} />
            <Stat label="Ganancia bruta" value={compactMoney(k.grossProfit)} sub="Venta neta − costo del vehículo" />
            <Stat label="Ganancia neta estimada" value={compactMoney(k.netProfit)} tone={Number(k.netProfit) < 0 ? "down" : undefined} sub="Bruta − gastos operativos" />
            <Stat label="Valor del inventario" value={compactMoney(k.inventoryValueCost)} sub={`A precio de venta: ${compactMoney(k.inventoryValueList)}`} />
            <Stat label="Cuentas por cobrar" value={compactMoney(k.receivables)} />
            <Stat label="Cuentas por pagar" value={compactMoney(k.payables)} />
            <Stat label="Facturación del período" value={compactMoney(k.salesPeriod.revenue)} sub={`${k.salesPeriod.count} ventas, sin impuestos`} />
          </>
        )}
      </section>

      <div className="mt-5 grid gap-5 xl:grid-cols-2">
        <Panel title="Ventas mensuales (unidades)">
          <BarsChart title="Ventas mensuales" data={series} x="label" series={[{ key: "units", label: "Unidades" }]} />
        </Panel>
        {finance ? (
          <Panel title="Ingresos y egresos por mes">
            <BarsChart title="Ingresos y egresos" data={series} x="label" money series={[{ key: "inflow", label: "Ingresos" }, { key: "outflow", label: "Egresos", color: "secondary" }]} />
          </Panel>
        ) : (
          <Panel title="Facturación mensual">
            <BarsChart title="Facturación mensual" data={series} x="label" money series={[{ key: "revenue", label: "Facturación" }]} />
          </Panel>
        )}
        {showProfit && (
          <Panel title="Ganancia bruta por mes">
            <BarsChart title="Ganancia bruta" data={series} x="label" money series={[{ key: "profit", label: "Ganancia bruta" }]} />
          </Panel>
        )}
        <Panel title="Vehículos vendidos por marca">
          <HBars title="Vendidos por marca" data={brands} label="brand" value="units" />
        </Panel>
        {sellers.length > 0 && (
          <Panel title="Desempeño de vendedores (facturación)">
            <HBars title="Desempeño de vendedores" data={sellers.map((s) => ({ ...s, label: `${s.seller} (${s.units})` }))} label="label" value="revenue" money />
          </Panel>
        )}
        <Panel title="Embudo comercial (oportunidades creadas en el período)">
          <HBars title="Embudo comercial" data={STAGES.map((s) => ({ stage: STAGE[s], count: stageMap.get(s) ?? 0 }))} label="stage" value="count" />
        </Panel>
        <Panel title="Antigüedad del inventario (días)" actions={<span className="text-[12.5px] text-muted">Promedio hasta la venta: {aging.avgDaysToSell !== null ? `${Math.round(aging.avgDaysToSell)} días` : "—"}</span>}>
          <BarsChart title="Antigüedad del inventario" data={aging.buckets.map((b) => ({ label: `${b.bucket} días`, count: b.count }))} x="label" series={[{ key: "count", label: "Vehículos" }]} height={200} />
        </Panel>
        <Panel title="Clientes nuevos por mes">
          <BarsChart title="Clientes nuevos" data={growth.map((g) => ({ label: g.ym, count: g.count }))} x="label" series={[{ key: "count", label: "Clientes" }]} height={200} />
        </Panel>
      </div>

      {agenda.activities.length > 0 && (
        <Panel title="Próximos seguimientos" className="mt-5" bodyClassName="p-0">
          <table className="table">
            <tbody>
              {agenda.activities.slice(0, 6).map((a) => (
                <tr key={a.id}>
                  <td className={a.dueAt && a.dueAt < new Date() ? "font-semibold text-signal" : ""}>{dateTime(a.dueAt)}</td>
                  <td>{a.subject}</td>
                  <td className="text-muted">{a.opportunity?.title ?? a.lead?.fullName ?? (a.customer ? `${a.customer.firstName} ${a.customer.lastName ?? ""}` : "")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      )}
      <p className="mt-6 text-[12px] text-muted">Cifras calculadas en tiempo real. Montos en {money(0).split(" ")[0]}; la ganancia neta es una estimación operativa, no un estado financiero contable.</p>
    </>
  );
}

export default erpPage(DashboardPage);
