import Link from "next/link";
import { erpPage } from "@/components/ui/page";
import { requirePage } from "@/server/auth/next";
import { can } from "@/server/rbac/guard";
import { listCommissions } from "@/server/modules/sales/service";
import { Badge, Empty, PageHeader, Stat, Tabs } from "@/components/ui/kit";
import { ActionButton } from "@/components/ui/form";
import { date, money } from "@/lib/format";
import { fromCents, sumCents } from "@/lib/money";
import { COMMISSION_STATUS, COMMISSION_STATUS_TONE, SALE_STATUS } from "@/lib/labels";
import { commissionStatusAction } from "../actions";

export const metadata = { title: "Comisiones" };

async function CommissionsPage(props: { searchParams: Promise<{ estado?: string }> }) {
  const ctx = await requirePage("commissions.read.own", "commissions.read.all");
  const { estado = "" } = await props.searchParams;
  const rows = await listCommissions(ctx, estado || undefined);
  const manage = can(ctx, "commissions.manage");
  const total = (s: string) => money(fromCents(sumCents(rows.filter((r) => r.status === s).map((r) => r.amount))));
  return (
    <>
      <PageHeader title="Comisiones" description="Se generan al registrar cada venta según el porcentaje del vendedor (ficha de empleado) o el general de la configuración. Se aprueban cuando la venta está pagada o entregada." />
      <section className="mb-4 grid grid-cols-3 gap-3"><Stat label="Pendientes" value={total("PENDING")} /><Stat label="Aprobadas por pagar" value={total("APPROVED")} /><Stat label="Pagadas" value={total("PAID")} /></section>
      <Tabs active={estado} tabs={[{ key: "", label: "Todas", href: "/app/ventas/comisiones" }, ...Object.entries(COMMISSION_STATUS).map(([k, l]) => ({ key: k, label: l, href: `/app/ventas/comisiones?estado=${k}` }))]} />
      {rows.length === 0 ? <Empty title="No hay comisiones en esta vista" /> : (
        <div className="panel overflow-x-auto">
          <table className="table">
            <thead><tr><th>Vendedor</th><th>Venta</th><th>Estado de la venta</th><th className="num">Base</th><th className="num">Tasa</th><th className="num">Comisión</th><th>Estado</th><th /></tr></thead>
            <tbody>{rows.map((c) => (
              <tr key={c.id}>
                <td>{c.user.name}</td>
                <td><Link className="link" href={`/app/ventas/${c.sale.id}`}>{c.sale.number}</Link><div className="text-[12px] text-muted">{date(c.sale.soldAt)}</div></td>
                <td>{SALE_STATUS[c.sale.status]}</td><td className="num">{money(c.base)}</td><td className="num">{Number(c.rate)}%</td><td className="num">{money(c.amount)}</td>
                <td><Badge tone={COMMISSION_STATUS_TONE[c.status]}>{COMMISSION_STATUS[c.status]}</Badge>{c.paidAt && <div className="text-[12px] text-muted">{date(c.paidAt)}</div>}</td>
                <td className="text-right">
                  {manage && c.status === "PENDING" && ["PAID", "DELIVERED"].includes(c.sale.status) && <ActionButton action={commissionStatusAction} fields={{ id: c.id, status: "APPROVED" }} size="sm">Aprobar</ActionButton>}
                  {manage && c.status === "APPROVED" && <ActionButton action={commissionStatusAction} fields={{ id: c.id, status: "PAID" }} size="sm" confirm="¿Confirmas que la comisión se pagó al vendedor?">Marcar pagada</ActionButton>}
                </td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
      <p className="mt-3 text-[12px] text-muted">El pago de la comisión se registra aquí como control; el desembolso se hace por el proceso de nómina o como gasto en Finanzas.</p>
    </>
  );
}
export default erpPage(CommissionsPage);
