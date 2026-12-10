import Link from "next/link";
import { erpPage } from "@/components/ui/page";
import { requirePage } from "@/server/auth/next";
import { can } from "@/server/rbac/guard";
import { listPurchases, purchaseTotalCents } from "@/server/modules/purchases/service";
import { Badge, Empty, PageHeader, Tabs } from "@/components/ui/kit";
import { date, money } from "@/lib/format";
import { fromCents } from "@/lib/money";
import { PURCHASE_STATUS, PURCHASE_STATUS_TONE } from "@/lib/labels";

export const metadata = { title: "Adquisiciones" };

const TABS = ["", "DRAFT", "PENDING_APPROVAL", "APPROVED", "RECEIVED", "REJECTED", "CANCELLED"];

async function PurchasesPage(props: { searchParams: Promise<{ estado?: string }> }) {
  const ctx = await requirePage("purchases.read");
  const { estado = "" } = await props.searchParams;
  const rows = await listPurchases(ctx, TABS.includes(estado) && estado ? estado : undefined);
  return (
    <>
      <PageHeader title="Adquisiciones" description="Compra de vehículos a proveedores: evaluación, costos, aprobación según el límite configurado y recepción."
        actions={can(ctx, "purchases.manage") && <Link href="/app/adquisiciones/nueva" className="btn btn-primary">Nueva adquisición</Link>} />
      <Tabs active={estado} tabs={TABS.map((t) => ({ key: t, label: t ? PURCHASE_STATUS[t] : "Todas", href: t ? `/app/adquisiciones?estado=${t}` : "/app/adquisiciones" }))} />
      {rows.length === 0 ? <Empty title="No hay adquisiciones en esta vista" /> : (
        <div className="panel overflow-x-auto">
          <table className="table">
            <thead><tr><th>Número</th><th>Vehículo</th><th>Proveedor</th><th>Estado</th><th className="num">Costo total</th><th>Inventario</th><th>Fecha</th></tr></thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.id}>
                  <td><Link className="link font-semibold" href={`/app/adquisiciones/${p.id}`}>{p.number}</Link></td>
                  <td>{p.brand.name} {p.model.name} {p.year}<div className="tnum text-[12px] text-muted">{p.vin}</div></td>
                  <td>{p.supplier.name}</td>
                  <td><Badge tone={PURCHASE_STATUS_TONE[p.status]}>{PURCHASE_STATUS[p.status]}</Badge></td>
                  <td className="num">{money(fromCents(purchaseTotalCents(p)))}</td>
                  <td>{p.vehicle ? <Link className="link" href={`/app/inventario/${p.vehicle.id}`}>{p.vehicle.code}</Link> : "—"}</td>
                  <td>{date(p.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
export default erpPage(PurchasesPage);
