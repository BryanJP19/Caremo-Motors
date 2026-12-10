/* eslint-disable react-hooks/purity -- Server Component: se renderiza una vez por petición, la hora actual es intencional. */
import Link from "next/link";
import { erpPage } from "@/components/ui/page";
import { requirePage } from "@/server/auth/next";
import { listReceivables } from "@/server/modules/finance/service";
import { Badge, Empty, PageHeader, Stat, Tabs } from "@/components/ui/kit";
import { date, money, phone } from "@/lib/format";
import { fromCents, sumCents } from "@/lib/money";
import { DEBT_STATUS, DEBT_STATUS_TONE } from "@/lib/labels";

export const metadata = { title: "Cuentas por cobrar" };

const DAY = 86_400_000;

async function ReceivablesPage(props: { searchParams: Promise<{ ver?: string }> }) {
  const ctx = await requirePage("finance.read");
  const { ver = "abiertas" } = await props.searchParams;
  const rows = await listReceivables(ctx, ver !== "todas");
  const now = Date.now();
  const open = rows.filter((r) => ["OPEN", "PARTIAL"].includes(r.status));
  const overdue = open.filter((r) => r.dueDate && r.dueDate.getTime() < now);
  const bucket = (min: number, max: number) => sumCents(overdue.filter((r) => { const d = (now - r.dueDate!.getTime()) / DAY; return d > min && d <= max; }).map((r) => r.balance));
  return (
    <>
      <PageHeader title="Cuentas por cobrar" description="Saldos pendientes de las ventas. El cobro se registra desde la venta para emitir el recibo y actualizar el saldo." />
      <section className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label="Saldo total" value={money(fromCents(sumCents(open.map((r) => r.balance))))} sub={`${open.length} cuenta(s)`} />
        <Stat label="Vencido" value={money(fromCents(sumCents(overdue.map((r) => r.balance))))} tone={overdue.length ? "down" : undefined} sub={`${overdue.length} cuenta(s)`} />
        <Stat label="1 a 30 días" value={money(fromCents(bucket(0, 30)))} />
        <Stat label="31 a 60 días" value={money(fromCents(bucket(30, 60)))} />
        <Stat label="Más de 60 días" value={money(fromCents(bucket(60, Infinity)))} />
      </section>
      <Tabs active={ver} tabs={[{ key: "abiertas", label: "Pendientes", href: "?ver=abiertas" }, { key: "todas", label: "Todas", href: "?ver=todas" }]} />
      {rows.length === 0 ? <Empty title="No hay cuentas por cobrar" /> : (
        <div className="panel overflow-x-auto"><table className="table">
          <thead><tr><th>Cliente</th><th>Venta</th><th>Vendedor</th><th>Vence</th><th className="num">Monto</th><th className="num">Saldo</th><th>Estado</th></tr></thead>
          <tbody>{rows.map((r) => {
            const late = r.dueDate && r.dueDate.getTime() < now && ["OPEN", "PARTIAL"].includes(r.status);
            return (
              <tr key={r.id}>
                <td><Link className="link" href={`/app/clientes/${r.customer.id}`}>{r.customer.firstName} {r.customer.lastName}</Link><div className="text-[12px] text-muted">{phone(r.customer.phone)}</div></td>
                <td>{r.sale ? <Link className="link" href={`/app/ventas/${r.sale.id}`}>{r.sale.number}</Link> : r.description}</td>
                <td>{r.sale?.seller?.name ?? "—"}</td>
                <td className={late ? "font-semibold text-signal" : ""}>{date(r.dueDate)}{late && <div className="text-[12px]">{Math.floor((now - r.dueDate!.getTime()) / DAY)} días de atraso</div>}</td>
                <td className="num">{money(r.amount)}</td><td className="num font-semibold">{money(r.balance)}</td>
                <td><Badge tone={DEBT_STATUS_TONE[r.status]}>{DEBT_STATUS[r.status]}</Badge></td>
              </tr>
            );
          })}</tbody>
        </table></div>
      )}
    </>
  );
}
export default erpPage(ReceivablesPage);
