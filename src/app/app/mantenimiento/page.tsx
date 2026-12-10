import Link from "next/link";
import { erpPage } from "@/components/ui/page";
import { requirePage } from "@/server/auth/next";
import { can } from "@/server/rbac/guard";
import { listMaintenance } from "@/server/modules/maintenance/service";
import { Badge, Empty, PageHeader, Tabs } from "@/components/ui/kit";
import { date, money } from "@/lib/format";
import { MAINTENANCE_STATUS, MAINTENANCE_STATUS_TONE, MAINTENANCE_TYPE } from "@/lib/labels";

export const metadata = { title: "Mantenimiento" };

async function MaintenancePage(props: { searchParams: Promise<{ estado?: string }> }) {
  const ctx = await requirePage("maintenance.read");
  const { estado = "" } = await props.searchParams;
  const rows = await listMaintenance(ctx, estado || undefined);
  return (
    <>
      <PageHeader title="Mantenimiento" description="Preparación, inspección y reparaciones. Al completar una orden, su costo se suma al vehículo y, si la hizo un taller externo, se crea la cuenta por pagar."
        actions={can(ctx, "maintenance.manage") && <Link href="/app/mantenimiento/nueva" className="btn btn-primary">Nueva orden</Link>} />
      <Tabs active={estado} tabs={[{ key: "", label: "Activas", href: "/app/mantenimiento" }, ...["COMPLETED", "CANCELLED"].map((k) => ({ key: k, label: MAINTENANCE_STATUS[k], href: `/app/mantenimiento?estado=${k}` }))]} />
      {rows.length === 0 ? <Empty title="No hay órdenes en esta vista" /> : (
        <div className="panel overflow-x-auto"><table className="table">
          <thead><tr><th>Orden</th><th>Vehículo</th><th>Tipo</th><th>Trabajo</th><th>Taller</th><th>Programada</th><th className="num">Costo</th><th>Estado</th></tr></thead>
          <tbody>{rows.map((o) => (
            <tr key={o.id}>
              <td><Link className="link font-semibold" href={`/app/mantenimiento/${o.id}`}>{o.number}</Link></td>
              <td><Link className="link" href={`/app/inventario/${o.vehicle.id}`}>{o.vehicle.brand.name} {o.vehicle.model.name} {o.vehicle.year}</Link><div className="text-[12px] text-muted">{o.vehicle.code}</div></td>
              <td>{MAINTENANCE_TYPE[o.type]}</td><td className="max-w-xs truncate">{o.description}</td><td>{o.supplier?.name ?? "Interno"}</td>
              <td>{date(o.scheduledAt)}</td><td className="num">{money(o.totalCost)}</td>
              <td><Badge tone={MAINTENANCE_STATUS_TONE[o.status]}>{MAINTENANCE_STATUS[o.status]}</Badge></td>
            </tr>
          ))}</tbody>
        </table></div>
      )}
    </>
  );
}
export default erpPage(MaintenancePage);
