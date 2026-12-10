import Link from "next/link";
import { erpPage } from "@/components/ui/page";
import { requirePage } from "@/server/auth/next";
import { can } from "@/server/rbac/guard";
import { getOpportunity } from "@/server/modules/crm/service";
import { Badge, DL, PageHeader, Panel, Stat } from "@/components/ui/kit";
import { ActionForm, Field, Select, SubmitButton } from "@/components/ui/form";
import { date, dateTime, money, phone } from "@/lib/format";
import { APPOINTMENT_STATUS, APPOINTMENT_TYPE, LEAD_SOURCE, QUOTATION_STATUS, QUOTATION_STATUS_TONE, RESERVATION_STATUS, SALE_STATUS, SALE_STATUS_TONE, STAGE, STAGES, VEHICLE_STATUS } from "@/lib/labels";
import { ActivityPanel } from "../../_components/activity-panel";
import { moveOpportunityAction } from "../../actions";

export const metadata = { title: "Oportunidad" };

async function OpportunityPage(props: { params: Promise<{ id: string }> }) {
  const ctx = await requirePage("opportunities.read.own", "opportunities.read.all");
  const { id } = await props.params;
  const o = await getOpportunity(ctx, id);
  const open = !["WON", "LOST"].includes(o.stage);
  const manage = can(ctx, "opportunities.manage");
  const customerName = o.customer.companyName || `${o.customer.firstName} ${o.customer.lastName ?? ""}`.trim();
  const flow = STAGES.filter((s) => s !== "LOST");
  const idx = flow.indexOf(o.stage as (typeof flow)[number]);
  const q = `cliente=${o.customerId}${o.vehicleId ? `&vehiculo=${o.vehicleId}` : ""}&oportunidad=${o.id}`;

  return (
    <>
      <PageHeader title={customerName} back={{ href: "/app/crm", label: "Pipeline" }}
        description={<span className="flex flex-wrap items-center gap-2"><Badge tone={o.stage === "WON" ? "green" : o.stage === "LOST" ? "red" : "blue"}>{STAGE[o.stage]}</Badge><span>{o.title}</span></span>}
        actions={open && (
          <>
            {can(ctx, "appointments.manage") && <Link href={`/app/agenda?nueva=1&${q}`} className="btn btn-secondary">Agendar cita</Link>}
            {can(ctx, "quotations.manage") && o.vehicleId && <Link href={`/app/ventas/cotizaciones/nueva?${q}`} className="btn btn-secondary">Cotizar</Link>}
            {can(ctx, "financing.manage") && o.vehicleId && <Link href={`/app/financiamiento/nueva?${q}`} className="btn btn-secondary">Solicitar financiamiento</Link>}
            {can(ctx, "sales.create") && o.vehicleId && <Link href={`/app/ventas/nueva?${q}`} className="btn btn-primary">Registrar venta</Link>}
          </>
        )} />

      <ol className="mb-5 flex overflow-x-auto rounded-[10px] border border-steel-200 bg-white" aria-label="Etapas">
        {flow.map((s, i) => (
          <li key={s} aria-current={s === o.stage ? "step" : undefined} className={`min-w-24 flex-1 border-r border-steel-200 px-2.5 py-2 text-[12px] last:border-r-0 ${s === o.stage ? "bg-brand font-semibold text-white" : idx >= 0 && i < idx ? "text-ink" : "text-muted"}`}>{STAGE[s]}</li>
        ))}
      </ol>
      {o.stage === "LOST" && <p className="mb-5 rounded-[8px] border border-signal/30 bg-signal-50 px-3 py-2 text-[13px] text-signal">Venta perdida: {o.lostReason}</p>}

      <section className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Monto" value={o.amount ? money(o.amount) : "—"} />
        <Stat label="Probabilidad" value={`${o.probability}%`} />
        <Stat label="Cierre esperado" value={o.expectedCloseDate ? date(o.expectedCloseDate) : "—"} />
        <Stat label="Última actividad" value={o.lastActivityAt ? date(o.lastActivityAt) : "—"} />
      </section>

      <div className="grid gap-5 xl:grid-cols-[1fr_360px]">
        <div className="space-y-5">
          <ActivityPanel activities={o.activities} link={{ opportunityId: o.id }} canManage={can(ctx, "activities.manage") && open} />
          {(o.quotations.length > 0 || o.sales.length > 0) && (
            <Panel title="Cotizaciones y ventas" bodyClassName="p-0">
              <table className="table"><tbody>
                {o.quotations.map((x) => <tr key={x.id}><td>Cotización</td><td><Link className="link" href={`/app/ventas/cotizaciones/${x.id}`}>{x.number}</Link></td><td><Badge tone={QUOTATION_STATUS_TONE[x.status]}>{QUOTATION_STATUS[x.status]}</Badge></td><td className="num">{money(x.total)}</td><td>{date(x.createdAt)}</td></tr>)}
                {o.sales.map((x) => <tr key={x.id}><td>Venta</td><td><Link className="link" href={`/app/ventas/${x.id}`}>{x.number}</Link></td><td><Badge tone={SALE_STATUS_TONE[x.status]}>{SALE_STATUS[x.status]}</Badge></td><td className="num">{money(x.total)}</td><td>{date(x.soldAt)}</td></tr>)}
              </tbody></table>
            </Panel>
          )}
        </div>
        <aside className="space-y-5">
          {manage && open && (
            <Panel title="Mover de etapa">
              <ActionForm action={moveOpportunityAction} className="space-y-3">
                <input type="hidden" name="id" value={o.id} />
                <Select name="to" label="Etapa" options={STAGES.filter((s) => s !== "WON").map((s) => ({ value: s, label: STAGE[s] }))} defaultValue={o.stage} />
                <Field name="note" label="Nota" hint="Obligatoria si se marca como perdida." />
                <SubmitButton variant="secondary">Actualizar etapa</SubmitButton>
              </ActionForm>
            </Panel>
          )}
          <Panel title="Detalles">
            <DL cols={1} items={[
              ["Cliente", <Link key="c" className="link" href={`/app/clientes/${o.customerId}`}>{customerName}</Link>],
              ["Teléfono", phone(o.customer.phone)],
              ["Vehículo", o.vehicle ? <Link key="v" className="link" href={`/app/inventario/${o.vehicle.id}`}>{o.vehicle.brand.name} {o.vehicle.model.name} {o.vehicle.year} ({VEHICLE_STATUS[o.vehicle.status]})</Link> : "Sin definir"],
              ["Vendedor", o.owner?.name ?? "Sin asignar"], ["Sucursal", o.branch?.name ?? "—"], ["Origen", o.source ? LEAD_SOURCE[o.source] : "—"],
              ["Prospecto", o.lead ? <Link key="l" className="link" href={`/app/crm/prospectos/${o.lead.id}`}>{o.lead.fullName}</Link> : "—"],
              ["Creada", dateTime(o.createdAt)],
            ]} />
          </Panel>
          {(o.appointments.length > 0 || o.reservations.length > 0) && (
            <Panel title="Citas y reservas">
              <ul className="space-y-2 text-[13px]">
                {o.appointments.map((a) => <li key={a.id} className="flex justify-between gap-2"><span>{dateTime(a.startAt)}, {APPOINTMENT_TYPE[a.type]}</span><span className="text-muted">{APPOINTMENT_STATUS[a.status]}</span></li>)}
                {o.reservations.map((r) => <li key={r.id} className="flex justify-between gap-2"><span>Reserva {date(r.createdAt)}</span><span className="text-muted">{RESERVATION_STATUS[r.status]}</span></li>)}
              </ul>
            </Panel>
          )}
          <Panel title="Historial de etapas">
            <ul className="space-y-1.5 text-[12.5px]">{o.stageHistory.map((h) => (
              <li key={h.id}><span className="text-muted">{dateTime(h.createdAt)}</span> {h.fromStage ? `${STAGE[h.fromStage]} a ` : ""}{STAGE[h.toStage]}{h.note && <span className="text-muted">. {h.note}</span>}</li>
            ))}</ul>
          </Panel>
        </aside>
      </div>
    </>
  );
}
export default erpPage(OpportunityPage);
