import Link from "next/link";
import { erpPage } from "@/components/ui/page";
import { requirePage } from "@/server/auth/next";
import { can } from "@/server/rbac/guard";
import { getLead, sellers } from "@/server/modules/crm/service";
import { Badge, DL, PageHeader, Panel } from "@/components/ui/kit";
import { ActionForm, Field, Select, SubmitButton } from "@/components/ui/form";
import { dateTime, money, phone } from "@/lib/format";
import { CONTACT_METHOD, LEAD_SOURCE, LEAD_STATUS, LEAD_STATUS_TONE, STAGE } from "@/lib/labels";
import { ActivityPanel } from "../../_components/activity-panel";
import { assignLeadAction, leadStatusAction } from "../../actions";

export const metadata = { title: "Prospecto" };

async function LeadPage(props: { params: Promise<{ id: string }> }) {
  const ctx = await requirePage("leads.read.own", "leads.read.all");
  const { id } = await props.params;
  const [l, team] = await Promise.all([getLead(ctx, id), can(ctx, "leads.assign") ? sellers(ctx) : Promise.resolve([])]);
  const manage = can(ctx, "leads.manage");
  const closed = ["CONVERTED", "DISQUALIFIED"].includes(l.status);
  return (
    <>
      <PageHeader title={l.fullName} back={{ href: "/app/crm/prospectos", label: "Prospectos" }}
        description={<span className="flex flex-wrap items-center gap-2"><Badge tone={LEAD_STATUS_TONE[l.status]}>{LEAD_STATUS[l.status]}</Badge><span>{LEAD_SOURCE[l.source]}</span><span>Recibido {dateTime(l.createdAt)}</span></span>}
        actions={
          <>
            {l.opportunity && <Link href={`/app/crm/oportunidades/${l.opportunity.id}`} className="btn btn-primary">Ver oportunidad ({STAGE[l.opportunity.stage]})</Link>}
            {l.customer && <Link href={`/app/clientes/${l.customer.id}`} className="btn btn-secondary">Ver cliente</Link>}
          </>
        } />
      <div className="grid gap-5 xl:grid-cols-[1fr_360px]">
        <div className="space-y-5">
          <Panel title="Solicitud">
            <DL cols={2} items={[
              ["Teléfono", phone(l.phone)], ["Correo", l.email ?? "—"], ["Medio preferido", l.preferredContact ? CONTACT_METHOD[l.preferredContact] : "—"],
              ["Presupuesto", l.budget ? money(l.budget) : "—"],
              ["Vehículo de interés", l.vehicle ? <Link key="v" className="link" href={`/app/inventario/${l.vehicle.id}`}>{l.vehicle.brand.name} {l.vehicle.model.name} {l.vehicle.year}</Link> : l.vehicleInterest ?? "—"],
              ["Campaña", l.campaign?.name ?? "—"], ["Asignado a", l.assignedTo?.name ?? "Sin asignar"], ["Último contacto", l.lastContactAt ? dateTime(l.lastContactAt) : "Aún no se contacta"],
            ]} />
            {l.message && <p className="mt-4 whitespace-pre-line rounded-[8px] bg-steel-50 p-3 text-[13.5px]">{l.message}</p>}
            {l.phone && (
              <div className="mt-4 flex gap-2">
                <a className="btn btn-secondary btn-sm" href={`tel:${l.phone}`}>Llamar</a>
                <a className="btn btn-secondary btn-sm" href={`https://wa.me/1${l.phone}`} target="_blank" rel="noreferrer">Abrir WhatsApp</a>
              </div>
            )}
          </Panel>
          <ActivityPanel activities={l.activities} link={{ leadId: l.id }} canManage={can(ctx, "activities.manage") && !closed} />
        </div>
        <aside className="space-y-5">
          {manage && !closed && (
            <Panel title="Estado del prospecto">
              <ActionForm action={leadStatusAction} className="space-y-3">
                <input type="hidden" name="id" value={l.id} />
                <Select name="status" label="Nuevo estado" options={[{ value: "CONTACTED", label: "Contactado" }, { value: "QUALIFIED", label: "Calificado" }, { value: "DISQUALIFIED", label: "Descartado" }]} />
                <Field name="note" label="Nota" hint="Obligatoria al descartar." />
                <SubmitButton variant="secondary">Actualizar</SubmitButton>
              </ActionForm>
              <p className="mt-2 text-[12px] text-muted">Pasa a "Convertido" automáticamente cuando se registra la venta.</p>
            </Panel>
          )}
          {team.length > 0 && !closed && (
            <Panel title="Reasignar">
              <ActionForm action={assignLeadAction} className="space-y-3">
                <input type="hidden" name="id" value={l.id} />
                <Select name="userId" label="Vendedor" options={team.map((u) => ({ value: u.id, label: u.name }))} defaultValue={l.assignedTo?.id ?? ""} placeholder="Selecciona…" required />
                <SubmitButton variant="secondary">Reasignar</SubmitButton>
              </ActionForm>
            </Panel>
          )}
          {l.communications.length > 0 && (
            <Panel title="Mensajes">
              <ul className="space-y-3 text-[13px]">{l.communications.map((m) => <li key={m.id}><div className="text-[12px] text-muted">{dateTime(m.createdAt)}</div>{m.body}</li>)}</ul>
            </Panel>
          )}
        </aside>
      </div>
    </>
  );
}
export default erpPage(LeadPage);
