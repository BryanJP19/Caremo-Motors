import Link from "next/link";
import { erpPage } from "@/components/ui/page";
import { requirePage } from "@/server/auth/next";
import { can } from "@/server/rbac/guard";
import { getPurchase } from "@/server/modules/purchases/service";
import { Badge, DL, PageHeader, Panel, Stat } from "@/components/ui/kit";
import { ActionButton, ActionForm, Field, Select, SubmitButton } from "@/components/ui/form";
import { date, dateTime, money, num } from "@/lib/format";
import { fromCents } from "@/lib/money";
import { CONDITION, COST_CATEGORY, PURCHASE_STATUS, PURCHASE_STATUS_TONE, VEHICLE_STATUS } from "@/lib/labels";
import { addPurchaseCostAction, approvePurchaseAction, cancelPurchaseAction, receivePurchaseAction, rejectPurchaseAction, submitPurchaseAction } from "../actions";

export const metadata = { title: "Adquisición" };

const EXTRA_COSTS = Object.fromEntries(Object.entries(COST_CATEGORY).filter(([k]) => k !== "ACQUISITION"));

async function PurchasePage(props: { params: Promise<{ id: string }> }) {
  const ctx = await requirePage("purchases.read");
  const { id } = await props.params;
  const p = await getPurchase(ctx, id);
  const manage = can(ctx, "purchases.manage");
  const approver = can(ctx, "purchases.approve");
  const overLimit = p.totalCents > p.limitCents;
  const closed = ["REJECTED", "CANCELLED"].includes(p.status);

  return (
    <>
      <PageHeader title={`${p.number}: ${p.brand.name} ${p.model.name} ${p.year}`} back={{ href: "/app/adquisiciones", label: "Adquisiciones" }}
        description={<span className="flex flex-wrap items-center gap-2"><Badge tone={PURCHASE_STATUS_TONE[p.status]}>{PURCHASE_STATUS[p.status]}</Badge><span>Proveedor: <Link className="link" href={`/app/proveedores/${p.supplier.id}`}>{p.supplier.name}</Link></span><span>{p.branch.name}</span></span>}
        actions={
          <>
            {p.status === "DRAFT" && manage && <ActionButton action={submitPurchaseAction} fields={{ id: p.id }} variant="primary">{overLimit && !approver ? "Enviar a aprobación" : "Aprobar e ingresar a inventario"}</ActionButton>}
            {p.status === "PENDING_APPROVAL" && approver && <ActionButton action={approvePurchaseAction} fields={{ id: p.id }} variant="primary" confirm="Se creará el vehículo en inventario y la cuenta por pagar al proveedor. ¿Aprobar?">Aprobar</ActionButton>}
            {p.status === "APPROVED" && manage && <ActionButton action={receivePurchaseAction} fields={{ id: p.id }} variant="primary">Registrar recepción</ActionButton>}
            {p.vehicle && <Link href={`/app/inventario/${p.vehicle.id}`} className="btn btn-secondary">Ver vehículo {p.vehicle.code}</Link>}
          </>
        } />

      <section className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Precio acordado" value={money(p.agreedPrice)} sub={p.askingPrice ? `Pedido: ${money(p.askingPrice)}` : undefined} />
        <Stat label="Costos adicionales" value={money(fromCents(p.totalCents - Math.round(Number(p.agreedPrice) * 100)))} sub={`${p.costs.length} partidas`} />
        <Stat label="Costo total" value={money(fromCents(p.totalCents))} />
        <Stat label="Límite sin aprobación" value={money(fromCents(p.limitCents))} sub={overLimit ? "Esta compra lo supera" : "Dentro del límite"} tone={overLimit ? "down" : undefined} />
      </section>

      <div className="grid gap-5 xl:grid-cols-[1fr_360px]">
        <div className="space-y-5">
          <Panel title="Vehículo">
            <DL cols={3} items={[
              ["VIN o chasis", <span key="v" className="tnum">{p.vin}</span>], ["Marca y modelo", `${p.brand.name} ${p.model.name}`], ["Año", p.year],
              ["Versión", p.version ?? "—"], ["Kilometraje", p.mileage != null ? num(p.mileage) : "—"], ["Color", p.colorExt ?? "—"],
              ["Condición", CONDITION[p.condition]], ["Precio ofertado", p.offeredPrice ? money(p.offeredPrice) : "—"],
              ["En inventario", p.vehicle ? `${p.vehicle.code} (${VEHICLE_STATUS[p.vehicle.status]})` : "Se crea al aprobar"],
            ]} />
            {p.evaluation && <p className="mt-4 whitespace-pre-line text-[13.5px]"><b>Evaluación: </b>{p.evaluation}</p>}
            {p.vehicle && <p className="mt-3 text-[12.5px] text-muted">Completa la ficha técnica (carrocería, combustible, transmisión), las fotos y el precio de venta desde el expediente del vehículo.</p>}
          </Panel>

          <Panel title="Costos de la adquisición" bodyClassName="p-0">
            <table className="table">
              <thead><tr><th>Concepto</th><th>Categoría</th><th className="num">Importe</th></tr></thead>
              <tbody>
                <tr><td>Precio de compra</td><td>{COST_CATEGORY.ACQUISITION}</td><td className="num">{money(p.agreedPrice)}</td></tr>
                {p.costs.map((c) => <tr key={c.id}><td>{c.description}</td><td>{COST_CATEGORY[c.category]}</td><td className="num">{money(c.amount)}</td></tr>)}
              </tbody>
              <tfoot><tr><td colSpan={2} className="font-semibold">Total</td><td className="num font-semibold">{money(fromCents(p.totalCents))}</td></tr></tfoot>
            </table>
            {manage && !closed && (
              <ActionForm action={addPurchaseCostAction} className="grid gap-3 border-t border-steel-200 p-4 sm:grid-cols-4" resetOnSuccess>
                <input type="hidden" name="purchaseId" value={p.id} />
                <Select name="category" label="Categoría" options={Object.entries(EXTRA_COSTS).map(([value, label]) => ({ value, label }))} defaultValue="TRANSPORT" />
                <Field name="description" label="Descripción" required className="sm:col-span-2" />
                <Field name="amount" label="Importe (RD$)" type="number" step="0.01" min={0} required />
                <div className="flex justify-end sm:col-span-4"><SubmitButton variant="secondary">Agregar costo</SubmitButton></div>
              </ActionForm>
            )}
            <p className="border-t border-steel-200 px-4 py-2 text-[12px] text-muted">Al aprobar, el precio de compra genera una cuenta por pagar al proveedor. Los costos adicionales se pagan como gastos y quedan en el expediente del vehículo.</p>
          </Panel>
        </div>

        <aside className="space-y-5">
          <Panel title="Seguimiento">
            <DL cols={1} items={[
              ["Solicitada por", p.requestedBy?.name ?? "—"], ["Creada", dateTime(p.createdAt)],
              ["Aprobada / revisada por", p.approvedBy ? `${p.approvedBy.name}, ${dateTime(p.approvedAt)}` : "—"],
              ["Recibida", p.receivedAt ? date(p.receivedAt) : "—"],
              ...(p.rejectionReason ? [["Motivo de rechazo o cancelación", p.rejectionReason] as [string, string]] : []),
            ]} />
          </Panel>
          {p.payables.length > 0 && (
            <Panel title="Cuenta por pagar">
              {p.payables.map((ap) => <p key={ap.id} className="text-[13.5px]">{money(ap.balance)} pendiente de {money(ap.amount)}, vence {date(ap.dueDate)}</p>)}
            </Panel>
          )}
          {p.status === "PENDING_APPROVAL" && approver && (
            <Panel title="Rechazar">
              <ActionForm action={rejectPurchaseAction} className="space-y-3">
                <input type="hidden" name="id" value={p.id} />
                <Field name="reason" label="Motivo" required />
                <SubmitButton variant="danger">Rechazar adquisición</SubmitButton>
              </ActionForm>
            </Panel>
          )}
          {["DRAFT", "PENDING_APPROVAL"].includes(p.status) && manage && (
            <Panel title="Cancelar">
              <ActionForm action={cancelPurchaseAction} className="space-y-3">
                <input type="hidden" name="id" value={p.id} />
                <Field name="reason" label="Motivo" required />
                <SubmitButton variant="danger">Cancelar adquisición</SubmitButton>
              </ActionForm>
            </Panel>
          )}
        </aside>
      </div>
    </>
  );
}
export default erpPage(PurchasePage);
