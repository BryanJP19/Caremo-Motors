import Link from "next/link";
import { erpPage } from "@/components/ui/page";
import { requirePage } from "@/server/auth/next";
import { can } from "@/server/rbac/guard";
import { getCustomer360 } from "@/server/modules/crm/service";
import { Badge, DL, PageHeader, Panel, Stat } from "@/components/ui/kit";
import { date, dateTime, money, num, phone } from "@/lib/format";
import { fromCents, sumCents } from "@/lib/money";
import {
  APPOINTMENT_STATUS, APPOINTMENT_TYPE, CONTACT_METHOD, FINANCING_STATUS, FINANCING_STATUS_TONE, LEAD_SOURCE, LEAD_STATUS, LEAD_STATUS_TONE,
  QUOTATION_STATUS, QUOTATION_STATUS_TONE, SALE_STATUS, SALE_STATUS_TONE, STAGE,
} from "@/lib/labels";
import { ActivityPanel } from "../../crm/_components/activity-panel";

export const metadata = { title: "Cliente" };

const DOC = { CEDULA: "Cédula", PASSPORT: "Pasaporte", RNC: "RNC" } as Record<string, string>;

async function CustomerPage(props: { params: Promise<{ id: string }> }) {
  const ctx = await requirePage("customers.read.own", "customers.read.all");
  const { id } = await props.params;
  const c = await getCustomer360(ctx, id);
  const name = c.companyName || `${c.firstName} ${c.lastName ?? ""}`.trim();
  const activeSales = c.sales.filter((s) => s.status !== "CANCELLED");
  const purchased = fromCents(sumCents(activeSales.map((s) => s.total)));
  const balance = fromCents(sumCents(c.receivables.map((r) => r.balance)));
  const openOpps = c.opportunities.filter((o) => !["WON", "LOST"].includes(o.stage));

  return (
    <>
      <PageHeader title={name} back={{ href: "/app/clientes", label: "Clientes" }}
        description={<span className="flex flex-wrap gap-2">{c.type === "COMPANY" && <Badge>Empresa</Badge>}<span>Vendedor: {c.owner?.name ?? "sin asignar"}</span>{c.branch && <span>{c.branch.name}</span>}{c.source && <span>Origen: {LEAD_SOURCE[c.source]}</span>}</span>}
        actions={
          <>
            {can(ctx, "opportunities.manage") && <Link href={`/app/crm/oportunidades/nueva?cliente=${c.id}`} className="btn btn-secondary">Nueva oportunidad</Link>}
            {can(ctx, "quotations.manage") && <Link href={`/app/ventas/cotizaciones/nueva?cliente=${c.id}`} className="btn btn-secondary">Cotizar</Link>}
            {can(ctx, "sales.create") && <Link href={`/app/ventas/nueva?cliente=${c.id}`} className="btn btn-primary">Registrar venta</Link>}
            {can(ctx, "customers.manage") && <Link href={`/app/clientes/${c.id}/editar`} className="btn btn-ghost">Editar</Link>}
          </>
        } />

      <section className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Vehículos comprados" value={num(activeSales.length)} sub={activeSales.length ? `Total ${money(purchased)}` : undefined} />
        <Stat label="Saldo pendiente" value={money(balance)} tone={Number(balance) > 0 ? "down" : undefined} />
        <Stat label="Oportunidades abiertas" value={num(openOpps.length)} />
        <Stat label="Cliente desde" value={date(c.createdAt)} />
      </section>

      <div className="grid gap-5 xl:grid-cols-[1fr_360px]">
        <div className="space-y-5">
          <Panel title="Oportunidades" bodyClassName="p-0">
            {c.opportunities.length === 0 ? <p className="p-4 text-[13px] text-muted">Sin oportunidades.</p> : (
              <table className="table"><thead><tr><th>Oportunidad</th><th>Etapa</th><th>Vendedor</th><th className="num">Monto</th><th>Creada</th></tr></thead>
                <tbody>{c.opportunities.map((o) => (
                  <tr key={o.id}><td><Link className="link" href={`/app/crm/oportunidades/${o.id}`}>{o.vehicle ? `${o.vehicle.brand.name} ${o.vehicle.model.name} ${o.vehicle.year}` : o.title}</Link></td>
                    <td><Badge tone={o.stage === "WON" ? "green" : o.stage === "LOST" ? "red" : "blue"}>{STAGE[o.stage]}</Badge></td><td>{o.owner?.name ?? "—"}</td><td className="num">{o.amount ? money(o.amount) : "—"}</td><td>{date(o.createdAt)}</td></tr>
                ))}</tbody></table>
            )}
          </Panel>

          <Panel title="Compras" bodyClassName="p-0">
            {c.sales.length === 0 ? <p className="p-4 text-[13px] text-muted">Sin compras registradas.</p> : (
              <table className="table"><thead><tr><th>Venta</th><th>Vehículo</th><th>Estado</th><th className="num">Total</th><th className="num">Saldo</th><th>Fecha</th></tr></thead>
                <tbody>{c.sales.map((s) => (
                  <tr key={s.id}><td><Link className="link" href={`/app/ventas/${s.id}`}>{s.number}</Link></td><td>{s.vehicle.brand.name} {s.vehicle.model.name} {s.vehicle.year}</td>
                    <td><Badge tone={SALE_STATUS_TONE[s.status]}>{SALE_STATUS[s.status]}</Badge></td><td className="num">{money(s.total)}</td><td className="num">{money(s.balance)}</td><td>{date(s.soldAt)}</td></tr>
                ))}</tbody></table>
            )}
          </Panel>

          {(c.quotations.length > 0 || c.financing.length > 0) && (
            <div className="grid gap-5 lg:grid-cols-2">
              <Panel title="Cotizaciones" bodyClassName="p-0">
                {c.quotations.length === 0 ? <p className="p-4 text-[13px] text-muted">Sin cotizaciones.</p> : (
                  <table className="table"><tbody>{c.quotations.map((q) => (
                    <tr key={q.id}><td><Link className="link" href={`/app/ventas/cotizaciones/${q.id}`}>{q.number}</Link></td><td>{q.vehicle.brand.name} {q.vehicle.model.name}</td><td><Badge tone={QUOTATION_STATUS_TONE[q.status]}>{QUOTATION_STATUS[q.status]}</Badge></td><td className="num">{money(q.total)}</td></tr>
                  ))}</tbody></table>
                )}
              </Panel>
              <Panel title="Financiamientos" bodyClassName="p-0">
                {c.financing.length === 0 ? <p className="p-4 text-[13px] text-muted">Sin solicitudes.</p> : (
                  <table className="table"><tbody>{c.financing.map((f) => (
                    <tr key={f.id}><td><Link className="link" href={`/app/financiamiento/${f.id}`}>{date(f.createdAt)}</Link></td><td>{f.institution?.name ?? "—"}</td><td><Badge tone={FINANCING_STATUS_TONE[f.status]}>{FINANCING_STATUS[f.status]}</Badge></td><td className="num">{money(f.amount)}</td></tr>
                  ))}</tbody></table>
                )}
              </Panel>
            </div>
          )}

          <ActivityPanel activities={c.activities} link={{ customerId: c.id }} canManage={can(ctx, "activities.manage")} />

          {c.communications.length > 0 && (
            <Panel title="Comunicaciones">
              <ul className="space-y-3 text-[13.5px]">
                {c.communications.map((m) => (
                  <li key={m.id}>
                    <div className="text-[12px] text-muted">{dateTime(m.createdAt)}, {m.direction === "INBOUND" ? "recibido" : "enviado"} por {m.channel.toLowerCase()}</div>
                    {m.subject && <b>{m.subject}. </b>}<span className="whitespace-pre-line">{m.body}</span>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
        </div>

        <aside className="space-y-5">
          <Panel title="Datos de contacto">
            <DL cols={1} items={[
              ["Teléfono", phone(c.phone)], ["Teléfono alterno", phone(c.phoneAlt)], ["Correo", c.email ?? "—"],
              ["Medio preferido", c.preferredContact ? CONTACT_METHOD[c.preferredContact] : "—"],
              ["Documento", c.documentNumber ? `${DOC[c.documentType ?? ""] ?? ""} ${c.documentNumber}` : "—"],
              ["Dirección", [c.address, c.city, c.province].filter(Boolean).join(", ") || "—"],
              ["Comunicaciones comerciales", c.marketingConsent ? "Acepta" : "No acepta"],
            ]} />
            {c.notes && <p className="mt-3 whitespace-pre-line text-[13px]">{c.notes}</p>}
            {c.phone && (
              <div className="mt-4 flex gap-2">
                <a className="btn btn-secondary btn-sm" href={`tel:${c.phone}`}>Llamar</a>
                <a className="btn btn-secondary btn-sm" href={`https://wa.me/1${c.phone}`} target="_blank" rel="noreferrer">Abrir WhatsApp</a>
              </div>
            )}
          </Panel>
          {c.leads.length > 0 && (
            <Panel title="Solicitudes recibidas">
              <ul className="space-y-2 text-[13px]">{c.leads.map((l) => (
                <li key={l.id} className="flex items-center justify-between gap-2"><Link className="link" href={`/app/crm/prospectos/${l.id}`}>{date(l.createdAt)}, {LEAD_SOURCE[l.source]}</Link><Badge tone={LEAD_STATUS_TONE[l.status]}>{LEAD_STATUS[l.status]}</Badge></li>
              ))}</ul>
            </Panel>
          )}
          {c.appointments.length > 0 && (
            <Panel title="Citas">
              <ul className="space-y-2 text-[13px]">{c.appointments.map((a) => (
                <li key={a.id} className="flex justify-between gap-2"><span>{dateTime(a.startAt)}, {APPOINTMENT_TYPE[a.type]}</span><span className="text-muted">{APPOINTMENT_STATUS[a.status]}</span></li>
              ))}</ul>
            </Panel>
          )}
        </aside>
      </div>
    </>
  );
}
export default erpPage(CustomerPage);
