import Link from "next/link";
import { erpPage } from "@/components/ui/page";
import { requirePage } from "@/server/auth/next";
import { can } from "@/server/rbac/guard";
import { getMaintenance } from "@/server/modules/maintenance/service";
import { Badge, DL, PageHeader, Panel } from "@/components/ui/kit";
import { ActionButton, ActionForm, Checkbox, Field, Select, SubmitButton } from "@/components/ui/form";
import { date, dateTime, money } from "@/lib/format";
import { MAINTENANCE_STATUS, MAINTENANCE_STATUS_TONE, MAINTENANCE_TYPE } from "@/lib/labels";
import { addItemAction, cancelOrderAction, completeOrderAction, startOrderAction } from "../actions";

export const metadata = { title: "Orden de mantenimiento" };

const KIND: Record<string, string> = { PART: "Pieza", LABOR: "Mano de obra", SERVICE: "Servicio" };

async function OrderPage(props: { params: Promise<{ id: string }> }) {
  const ctx = await requirePage("maintenance.read");
  const { id } = await props.params;
  const o = await getMaintenance(ctx, id);
  const manage = can(ctx, "maintenance.manage");
  const open = ["OPEN", "IN_PROGRESS"].includes(o.status);
  return (
    <>
      <PageHeader title={`Orden ${o.number}`} back={{ href: "/app/mantenimiento", label: "Mantenimiento" }}
        description={<span className="flex items-center gap-2"><Badge tone={MAINTENANCE_STATUS_TONE[o.status]}>{MAINTENANCE_STATUS[o.status]}</Badge>{MAINTENANCE_TYPE[o.type]}, {o.branch.name}</span>}
        actions={manage && open && (<>
          {o.status === "OPEN" && <ActionButton action={startOrderAction} fields={{ id: o.id }}>Iniciar trabajo</ActionButton>}
          <ActionButton action={cancelOrderAction} fields={{ id: o.id }} variant="ghost" confirm="¿Cancelar esta orden? No se cargará ningún costo al vehículo.">Cancelar orden</ActionButton>
        </>)} />
      <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
        <div className="space-y-5">
          <Panel title="Detalle">
            <DL cols={3} items={[
              ["Vehículo", <Link key="v" className="link" href={`/app/inventario/${o.vehicleId}`}>{o.vehicle.brand.name} {o.vehicle.model.name} {o.vehicle.year}</Link>],
              ["Código", o.vehicle.code], ["Taller", o.supplier ? <Link key="s" className="link" href={`/app/proveedores/${o.supplier.id}`}>{o.supplier.name}</Link> : "Interno"],
              ["Responsable", o.responsible?.name ?? "—"], ["Programada", date(o.scheduledAt)], ["Iniciada", dateTime(o.startedAt)], ["Completada", dateTime(o.completedAt)],
            ]} />
            <p className="mt-3 whitespace-pre-line text-[13.5px]">{o.description}</p>
          </Panel>
          <Panel title="Piezas, mano de obra y servicios" bodyClassName="p-0">
            {o.items.length === 0 ? <p className="p-4 text-[13px] text-muted">Aún no hay conceptos registrados.</p> : (
              <table className="table"><thead><tr><th>Tipo</th><th>Descripción</th><th className="num">Cantidad</th><th className="num">Costo unitario</th><th className="num">Subtotal</th></tr></thead>
                <tbody>{o.items.map((i) => (
                  <tr key={i.id}><td>{KIND[i.kind]}</td><td>{i.description}</td><td className="num">{Number(i.quantity)}</td><td className="num">{money(i.unitCost)}</td><td className="num">{money(Number(i.quantity) * Number(i.unitCost))}</td></tr>
                ))}</tbody>
                <tfoot><tr><td colSpan={4} className="text-right font-semibold">Total</td><td className="num font-bold">{money(o.itemsTotal)}</td></tr></tfoot>
              </table>
            )}
            {manage && open && (
              <ActionForm action={addItemAction} className="grid gap-2 border-t border-steel-100 p-4 sm:grid-cols-[140px_1fr_90px_140px_auto] sm:items-end" resetOnSuccess>
                <input type="hidden" name="orderId" value={o.id} />
                <Select name="kind" label="Tipo" options={Object.entries(KIND).map(([value, label]) => ({ value, label }))} />
                <Field name="description" label="Descripción" required />
                <Field name="quantity" label="Cantidad" type="number" step="0.01" min="0.01" defaultValue="1" />
                <Field name="unitCost" label="Costo (RD$)" type="number" step="0.01" min="0" required />
                <SubmitButton variant="secondary">Agregar</SubmitButton>
              </ActionForm>
            )}
          </Panel>
        </div>
        <aside className="space-y-5">
          {manage && open && (
            <Panel title="Completar orden">
              <ActionForm action={completeOrderAction} className="space-y-3">
                <input type="hidden" name="id" value={o.id} />
                <p className="text-[13px]">Se cargará {money(o.itemsTotal)} al costo del vehículo como {o.type === "PREPARATION" ? "preparación" : "reparación"}.</p>
                {o.supplier && <Checkbox name="createPayable" label={`Crear cuenta por pagar a ${o.supplier.name}`} defaultChecked />}
                <SubmitButton>Completar orden</SubmitButton>
              </ActionForm>
            </Panel>
          )}
          {o.status === "COMPLETED" && <Panel title="Costo cargado"><p className="figure text-[22px] font-bold">{money(o.totalCost)}</p><p className="text-[12.5px] text-muted">Incluido en el costo real del vehículo.</p></Panel>}
        </aside>
      </div>
    </>
  );
}
export default erpPage(OrderPage);
