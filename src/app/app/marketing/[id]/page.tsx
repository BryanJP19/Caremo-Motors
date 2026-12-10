import Link from "next/link";
import { erpPage } from "@/components/ui/page";
import { requirePage } from "@/server/auth/next";
import { can } from "@/server/rbac/guard";
import { getCampaign } from "@/server/modules/ops/marketing";
import { db } from "@/server/db";
import { Badge, PageHeader, Panel } from "@/components/ui/kit";
import { ActionForm, SubmitButton } from "@/components/ui/form";
import { date, isoDay } from "@/lib/format";
import { CAMPAIGN_STATUS, LEAD_STATUS, LEAD_STATUS_TONE } from "@/lib/labels";
import { CampaignFields } from "../campaign-fields";
import { updateCampaignAction } from "../actions";

export const metadata = { title: "Campaña" };

async function CampaignPage(props: { params: Promise<{ id: string }> }) {
  const ctx = await requirePage("marketing.read");
  const { id } = await props.params;
  const [c, leads] = await Promise.all([
    getCampaign(ctx, id),
    db.lead.findMany({ where: { campaignId: id, ...(can(ctx, "leads.read.all") ? {} : { assignedToId: ctx.userId }) }, orderBy: { createdAt: "desc" }, take: 100, select: { id: true, fullName: true, status: true, createdAt: true, assignedTo: { select: { name: true } } } }),
  ]);
  const base = (process.env.APP_URL ?? "").replace(/\/$/, "");
  const links = [["Inventario", `/vehiculos?c=${c.code}`], ["Financiamiento", `/financiamiento?c=${c.code}`], ["Contacto", `/contacto?c=${c.code}`]];
  return (
    <>
      <PageHeader title={c.name} back={{ href: "/app/marketing", label: "Marketing" }} description={<span className="flex items-center gap-2"><Badge tone={c.status === "ACTIVE" ? "green" : "neutral"}>{CAMPAIGN_STATUS[c.status]}</Badge>Desde {date(c.startDate)}{c.endDate ? ` hasta ${date(c.endDate)}` : ""}</span>} />
      <div className="grid gap-5 lg:grid-cols-[1fr_380px]">
        <div className="space-y-5">
          <Panel title="Enlaces de seguimiento">
            <p className="mb-2 text-[13px] text-muted">Usa estos enlaces en los anuncios. Los prospectos que lleguen por ellos quedan atribuidos a la campaña.</p>
            <ul className="space-y-1 text-[13px]">{links.map(([l, path]) => <li key={l}><span className="text-muted">{l}: </span><code className="break-all rounded bg-steel-100 px-1.5 py-0.5">{base}{path}</code></li>)}</ul>
            {!base && <p className="mt-2 text-[12px] text-warn">Define APP_URL para mostrar los enlaces completos.</p>}
          </Panel>
          <Panel title={`Prospectos de la campaña (${leads.length})`} bodyClassName="p-0">
            {leads.length === 0 ? <p className="p-4 text-[13px] text-muted">Aún no llegan prospectos por esta campaña.</p> : (
              <table className="table"><thead><tr><th>Fecha</th><th>Prospecto</th><th>Asignado a</th><th>Estado</th></tr></thead>
                <tbody>{leads.map((l) => <tr key={l.id}><td>{date(l.createdAt)}</td><td><Link className="link" href={`/app/crm/prospectos/${l.id}`}>{l.fullName}</Link></td><td>{l.assignedTo?.name ?? "Sin asignar"}</td><td><Badge tone={LEAD_STATUS_TONE[l.status]}>{LEAD_STATUS[l.status]}</Badge></td></tr>)}</tbody></table>
            )}
          </Panel>
        </div>
        {can(ctx, "marketing.manage") && (
          <Panel title="Editar campaña" className="self-start">
            <ActionForm action={updateCampaignAction} className="grid gap-3">
              <input type="hidden" name="id" value={c.id} />
              <CampaignFields v={{ code: c.code, name: c.name, channel: c.channel, kind: c.kind, budget: c.budget.toString(), spent: c.spent.toString(), startDate: isoDay(c.startDate), endDate: c.endDate ? isoDay(c.endDate) : undefined, status: c.status, description: c.description }} />
              <SubmitButton>Guardar cambios</SubmitButton>
            </ActionForm>
          </Panel>
        )}
      </div>
    </>
  );
}
export default erpPage(CampaignPage);
