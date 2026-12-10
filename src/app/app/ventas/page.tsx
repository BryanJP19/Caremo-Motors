import Link from "next/link";
import { erpPage } from "@/components/ui/page";
import { requirePage } from "@/server/auth/next";
import { can } from "@/server/rbac/guard";
import { listSales } from "@/server/modules/sales/service";
import { Badge, Empty, PageHeader, Stat, Tabs } from "@/components/ui/kit";
import { PeriodFilter, readPeriod } from "../period-filter";
import { periodRange } from "@/server/modules/analytics/service";
import { date, money, num } from "@/lib/format";
import { fromCents, sumCents } from "@/lib/money";
import { SALE_STATUS, SALE_STATUS_TONE } from "@/lib/labels";

export const metadata = { title: "Ventas" };

async function SalesPage(props: { searchParams: Promise<Record<string, string | undefined>> }) {
  const ctx = await requirePage("sales.read.own", "sales.read.all");
  const sp = await props.searchParams;
  const per = readPeriod({ periodo: "year", ...sp });
  const range = periodRange(per.period, per.from, per.to);
  const { rows, showProfit } = await listSales(ctx, { status: sp.estado || undefined, from: range.from, to: range.to });
  const active = rows.filter((r) => r.status !== "CANCELLED");
  const tab = (k: string) => `/app/ventas?${new URLSearchParams(Object.entries({ ...sp, estado: k || undefined }).filter(([, v]) => v) as [string, string][])}`;
  return (
    <>
      <PageHeader title="Ventas" description="Ventas registradas con sus cobros y entregas."
        actions={can(ctx, "sales.create") && <Link href="/app/ventas/nueva" className="btn btn-primary">Registrar venta</Link>} />
      <div className="mb-4"><PeriodFilter period={per.period} from={per.from} to={per.to} extra={sp.estado && <input type="hidden" name="estado" value={sp.estado} />} /></div>
      <section className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Ventas" value={num(active.length)} />
        <Stat label="Facturado" value={money(fromCents(sumCents(active.map((r) => r.total))))} />
        <Stat label="Por cobrar" value={money(fromCents(sumCents(active.map((r) => r.balance))))} />
        {showProfit && <Stat label="Ganancia bruta" value={money(fromCents(sumCents(active.map((r) => r.grossProfit ?? 0))))} />}
      </section>
      <Tabs active={sp.estado ?? ""} tabs={[{ key: "", label: "Todas", href: tab("") }, ...Object.entries(SALE_STATUS).map(([k, l]) => ({ key: k, label: l, href: tab(k) }))]} />
      {rows.length === 0 ? <Empty title="No hay ventas en este período" /> : (
        <div className="panel overflow-x-auto">
          <table className="table">
            <thead><tr><th>Venta</th><th>Fecha</th><th>Cliente</th><th>Vehículo</th><th>Vendedor</th><th>Estado</th><th className="num">Total</th><th className="num">Saldo</th>{showProfit && <th className="num">Ganancia</th>}</tr></thead>
            <tbody>
              {rows.map((s) => (
                <tr key={s.id} className={s.status === "CANCELLED" ? "text-muted" : ""}>
                  <td><Link className="link font-semibold" href={`/app/ventas/${s.id}`}>{s.number}</Link></td>
                  <td>{date(s.soldAt)}</td>
                  <td><Link className="link" href={`/app/clientes/${s.customer.id}`}>{s.customer.firstName} {s.customer.lastName}</Link></td>
                  <td>{s.vehicle.brand.name} {s.vehicle.model.name} {s.vehicle.year}<div className="text-[12px] text-muted">{s.vehicle.code}</div></td>
                  <td>{s.seller?.name ?? "—"}</td>
                  <td><Badge tone={SALE_STATUS_TONE[s.status]}>{SALE_STATUS[s.status]}</Badge></td>
                  <td className="num">{money(s.total)}</td>
                  <td className="num">{money(s.balance)}</td>
                  {showProfit && <td className={`num ${Number(s.grossProfit) < 0 ? "text-signal" : ""}`}>{s.status === "CANCELLED" ? "—" : money(s.grossProfit)}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
export default erpPage(SalesPage);
