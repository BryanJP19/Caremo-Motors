/* eslint-disable react-hooks/purity -- Server Component: se renderiza una vez por petición, la hora actual es intencional. */
import Link from "next/link";
import { erpPage } from "@/components/ui/page";
import { requirePage } from "@/server/auth/next";
import { can } from "@/server/rbac/guard";
import { listAppointments } from "@/server/modules/ops/agenda";
import { sellers } from "@/server/modules/crm/service";
import { customerOptions, userOptions, vehicleOptions } from "@/server/lookups";
import { Badge, PageHeader, Panel } from "@/components/ui/kit";
import { ActionButton, ActionForm, Field, Select, SubmitButton, TextArea } from "@/components/ui/form";
import { inputDate, inputDateTime, parseLocalDate, TIMEZONE } from "@/lib/format";
import { APPOINTMENT_STATUS, APPOINTMENT_TYPE, PRIORITY, opts } from "@/lib/labels";
import { appointmentStatusAction, createAppointmentAction, createTaskAction } from "./actions";

export const metadata = { title: "Agenda" };

const dayFmt = new Intl.DateTimeFormat("es-DO", { timeZone: TIMEZONE, weekday: "long", day: "numeric", month: "long" });
const timeFmt = new Intl.DateTimeFormat("es-DO", { timeZone: TIMEZONE, hour: "2-digit", minute: "2-digit", hour12: true });
const keyFmt = new Intl.DateTimeFormat("en-CA", { timeZone: TIMEZONE });
const TONE = { SCHEDULED: "blue", CONFIRMED: "green", DONE: "neutral", CANCELLED: "red", NO_SHOW: "amber" } as const;

async function AgendaPage(props: { searchParams: Promise<Record<string, string | undefined>> }) {
  const ctx = await requirePage("appointments.manage", "appointments.read.all");
  const sp = await props.searchParams;
  // Semana (lunes a domingo) que contiene la fecha pedida, en hora de Santo Domingo.
  const base = sp.fecha && /^\d{4}-\d{2}-\d{2}$/.test(sp.fecha) ? sp.fecha : inputDate(new Date());
  const baseDate = parseLocalDate(base);
  const dow = (new Date(`${base}T12:00:00Z`).getUTCDay() + 6) % 7;
  const monday = new Date(baseDate.getTime() - dow * 86_400_000);
  const nextMonday = new Date(monday.getTime() + 7 * 86_400_000);
  const all = can(ctx, "appointments.read.all");
  const manage = can(ctx, "appointments.manage");
  const [rows, customers, vehicles, team, users] = await Promise.all([
    listAppointments(ctx, monday, nextMonday, sp.responsable),
    manage ? customerOptions(ctx) : Promise.resolve([]),
    manage ? vehicleOptions(ctx, ["AVAILABLE", "IN_NEGOTIATION", "READY_FOR_SALE", "RESERVED", "SOLD"]) : Promise.resolve([]),
    all ? sellers(ctx) : Promise.resolve([]),
    userOptions(),
  ]);
  const days = Array.from({ length: 7 }, (_, i) => new Date(monday.getTime() + i * 86_400_000 + 12 * 3_600_000));
  const byDay = new Map<string, typeof rows>();
  for (const r of rows) {
    const k = keyFmt.format(r.startAt);
    byDay.set(k, [...(byDay.get(k) ?? []), r]);
  }
  const shift = (d: number) => `/app/agenda?fecha=${inputDate(new Date(monday.getTime() + d * 86_400_000 + 12 * 3_600_000))}${sp.responsable ? `&responsable=${sp.responsable}` : ""}`;
  const defaultStart = new Date(Date.now() + 86_400_000);

  return (
    <>
      <PageHeader title="Agenda" description="Visitas, pruebas de manejo, entregas y reuniones de la semana."
        actions={
          <>
            <Link href={shift(-7)} className="btn btn-secondary">Semana anterior</Link>
            <Link href="/app/agenda" className="btn btn-ghost">Hoy</Link>
            <Link href={shift(7)} className="btn btn-secondary">Semana siguiente</Link>
          </>
        } />
      {all && team.length > 0 && (
        <form method="get" className="mb-4 flex items-center gap-2">
          <input type="hidden" name="fecha" value={base} />
          <label htmlFor="responsable" className="text-[13px] text-muted">Responsable</label>
          <select id="responsable" name="responsable" defaultValue={sp.responsable ?? ""} className="input w-52">
            <option value="">Todos</option>
            {team.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </select>
          <button className="btn btn-secondary">Filtrar</button>
        </form>
      )}
      <div className="grid gap-5 xl:grid-cols-[1fr_360px]">
        <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
          {days.map((d) => {
            const k = keyFmt.format(d);
            const items = byDay.get(k) ?? [];
            const today = k === keyFmt.format(new Date());
            return (
              <section key={k} className={`panel ${today ? "border-brand" : ""}`} aria-label={dayFmt.format(d)}>
                <h2 className={`border-b border-steel-200 px-3 py-2 text-[13px] font-semibold capitalize ${today ? "text-brand" : ""}`}>{dayFmt.format(d)}</h2>
                {items.length === 0 ? <p className="px-3 py-3 text-[12.5px] text-muted">Sin citas.</p> : (
                  <ul className="divide-y divide-steel-200">
                    {items.map((a) => (
                      <li key={a.id} className="px-3 py-2 text-[13px]">
                        <div className="flex items-center justify-between gap-2">
                          <span className="tnum font-semibold">{timeFmt.format(a.startAt)}</span>
                          <Badge tone={TONE[a.status]}>{APPOINTMENT_STATUS[a.status]}</Badge>
                        </div>
                        <p className="font-medium">{a.title}</p>
                        <p className="text-[12px] text-muted">
                          {APPOINTMENT_TYPE[a.type]}
                          {a.customer && <>, <Link className="link" href={`/app/clientes/${a.customer.id}`}>{a.customer.firstName} {a.customer.lastName}</Link></>}
                          {a.vehicle && <>, <Link className="link" href={`/app/inventario/${a.vehicle.id}`}>{a.vehicle.code}</Link></>}
                          {all && a.assignedTo && <>, {a.assignedTo.name}</>}
                        </p>
                        {manage && ["SCHEDULED", "CONFIRMED"].includes(a.status) && (
                          <div className="mt-1.5 flex flex-wrap gap-1">
                            {a.status === "SCHEDULED" && <ActionButton action={appointmentStatusAction} fields={{ id: a.id, status: "CONFIRMED" }} size="sm" variant="ghost">Confirmar</ActionButton>}
                            <ActionButton action={appointmentStatusAction} fields={{ id: a.id, status: "DONE" }} size="sm" variant="ghost">Realizada</ActionButton>
                            <ActionButton action={appointmentStatusAction} fields={{ id: a.id, status: "NO_SHOW" }} size="sm" variant="ghost">No asistió</ActionButton>
                            <ActionButton action={appointmentStatusAction} fields={{ id: a.id, status: "CANCELLED" }} size="sm" variant="ghost" confirm="¿Cancelar esta cita?">Cancelar</ActionButton>
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
        <aside className="space-y-5">
          {manage && (
            <Panel title="Agendar cita">
              <ActionForm action={createAppointmentAction} className="space-y-3" resetOnSuccess>
                {sp.oportunidad && <input type="hidden" name="opportunityId" value={sp.oportunidad} />}
                <Select name="type" label="Tipo" options={opts(APPOINTMENT_TYPE)} defaultValue="VISIT" />
                <Field name="title" label="Título" required placeholder="Ej.: Prueba de manejo RAV4" />
                <div className="grid grid-cols-2 gap-3">
                  <Field name="startAt" label="Fecha y hora" type="datetime-local" required defaultValue={inputDateTime(defaultStart)} />
                  <Field name="durationMin" label="Duración (min)" type="number" min={15} step={15} defaultValue="60" />
                </div>
                <Select name="customerId" label="Cliente" options={customers} placeholder="Ninguno" defaultValue={sp.cliente ?? ""} />
                <Select name="vehicleId" label="Vehículo" options={vehicles} placeholder="Ninguno" defaultValue={sp.vehiculo ?? ""} />
                {all && <Select name="assignedToId" label="Responsable" options={team.map((u) => ({ value: u.id, label: u.name }))} placeholder="Yo" />}
                <TextArea name="notes" label="Notas" rows={2} />
                <SubmitButton>Agendar</SubmitButton>
              </ActionForm>
              <p className="mt-2 text-[12px] text-muted">Se rechaza si choca con otra cita del responsable o, en pruebas de manejo y entregas, del mismo vehículo.</p>
            </Panel>
          )}
          <Panel title="Nueva tarea">
            <ActionForm action={createTaskAction} className="space-y-3" resetOnSuccess>
              <Field name="title" label="Tarea" required />
              <TextArea name="description" label="Detalle" rows={2} />
              <div className="grid grid-cols-2 gap-3">
                <Field name="dueAt" label="Vence" type="datetime-local" />
                <Select name="priority" label="Prioridad" options={opts(PRIORITY)} defaultValue="NORMAL" />
              </div>
              <Select name="assigneeId" label="Asignar a" options={users} placeholder="Yo" />
              <SubmitButton variant="secondary">Crear tarea</SubmitButton>
            </ActionForm>
          </Panel>
        </aside>
      </div>
    </>
  );
}
export default erpPage(AgendaPage);
