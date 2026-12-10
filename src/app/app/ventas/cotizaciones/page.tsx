import Link from "next/link";
import { erpPage } from "@/components/ui/page";
import { requirePage } from "@/server/auth/next";
import { can } from "@/server/rbac/guard";
import { listQuotations } from "@/server/modules/sales/service";
import { Badge, Empty, PageHeader } from "@/components/ui/kit";
import { date, money } from "@/lib/format";
import { QUOTATION_STATUS, QUOTATION_STATUS_TONE } from "@/lib/labels";

export const metadata = { title: "Cotizaciones" };

async function QuotationsPage() {
  const ctx = await requirePage("sales.read.own", "sales.read.all");
  const rows = await listQuotations(ctx);
  return (
    <>
      <PageHeader title="Cotizaciones" description="Propuestas de precio enviadas a clientes. Vencen automáticamente al pasar su validez."
        actions={can(ctx, "quotations.manage") && <Link href="/app/ventas/cotizaciones/nueva" className="btn btn-primary">Nueva cotización</Link>} />
      {rows.length === 0 ? <Empty title="Aún no hay cotizaciones" /> : (
        <div className="panel overflow-x-auto">
          <table className="table">
            <thead><tr><th>Número</th><th>Fecha</th><th>Cliente</th><th>Vehículo</th><th>Vendedor</th><th>Estado</th><th>Válida hasta</th><th className="num">Total</th></tr></thead>
            <tbody>{rows.map((q) => (
              <tr key={q.id}>
                <td><Link className="link font-semibold" href={`/app/ventas/cotizaciones/${q.id}`}>{q.number}</Link></td>
                <td>{date(q.createdAt)}</td><td>{q.customer.firstName} {q.customer.lastName}</td>
                <td>{q.vehicle.brand.name} {q.vehicle.model.name} {q.vehicle.year}</td><td>{q.seller?.name ?? "—"}</td>
                <td><Badge tone={QUOTATION_STATUS_TONE[q.status]}>{QUOTATION_STATUS[q.status]}</Badge></td><td>{date(q.validUntil)}</td>
                <td className="num">{money(q.total)}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </>
  );
}
export default erpPage(QuotationsPage);
