import Link from "next/link";
import { erpPage } from "@/components/ui/page";
import { requirePage } from "@/server/auth/next";
import { can } from "@/server/rbac/guard";
import { campaignPerformance } from "@/server/modules/ops/marketing";
import { Badge, Empty, PageHeader, Panel } from "@/components/ui/kit";
import { ActionForm, SubmitButton } from "@/components/ui/form";
import { date, isoDay, money } from "@/lib/format";
import { CAMPAIGN_CHANNEL, CAMPAIGN_STATUS } from "@/lib/labels";
import { CampaignFields } from "./campaign-fields";
import { createCampaignAction } from "./actions";

export const metadata = { title: "Marketing" };

const INTEGRATIONS = [
  { name: "Meta (Facebook e Instagram) Lead Ads", env: "META_APP_SECRET, META_PAGE_TOKEN", note: "Recibir prospectos de formularios de anuncios." },
  { name: "Google Ads", env: "GOOGLE_ADS_DEVELOPER_TOKEN", note: "Importar inversión y conversiones." },
  { name: "WhatsApp Business (Cloud API)", env: "WHATSAPP_TOKEN, WHATSAPP_PHONE_ID", note: "Enviar mensajes desde el CRM." },
];

async function MarketingPage() {
  const ctx = await requirePage("marketing.read");
  const rows = await campaignPerformance(ctx);
  const manage = can(ctx, "marketing.manage");
  const exportable = can(ctx, "reports.export");
  return (
    <>
      <PageHeader title="Marketing" description="Campañas y promociones medidas con los prospectos y ventas reales que generan. Los prospectos se atribuyen cuando llegan por el enlace de la campaña."
        actions={<><Link href="/app/marketing/blog" className="btn btn-secondary">Blog del sitio</Link>{exportable && <Link href="/app/reportes/segmento" className="btn btn-secondary">Segmento con consentimiento</Link>}</>} />
      <div className="grid gap-5 xl:grid-cols-[1fr_380px]">
        <div>
          {rows.length === 0 ? <Empty title="Aún no hay campañas">Crea una campaña y comparte su enlace en tus anuncios para medir cuántos prospectos y ventas trae.</Empty> : (
            <div className="panel overflow-x-auto"><table className="table">
              <thead><tr><th>Campaña</th><th>Canal</th><th>Estado</th><th className="num">Invertido</th><th className="num">Prospectos</th><th className="num">Ventas</th><th className="num">Conversión</th><th className="num">Costo por prospecto</th><th className="num">Ingresos</th></tr></thead>
              <tbody>{rows.map((c) => (
                <tr key={c.id}>
                  <td><Link className="link font-semibold" href={`/app/marketing/${c.id}`}>{c.name}</Link><div className="text-[12px] text-muted">Desde {date(c.startDate)}{c.kind === "PROMOTION" ? ", promoción" : ""}</div></td>
                  <td>{CAMPAIGN_CHANNEL[c.channel] ?? c.channel}</td>
                  <td><Badge tone={c.status === "ACTIVE" ? "green" : c.status === "PAUSED" ? "amber" : "neutral"}>{CAMPAIGN_STATUS[c.status]}</Badge></td>
                  <td className="num">{money(c.spent)}<div className="text-[12px] text-muted">de {money(c.budget)}</div></td>
                  <td className="num">{c.leadsCount}</td><td className="num">{c.salesCount}</td>
                  <td className="num">{c.leadsCount ? `${c.conversion.toFixed(1)}%` : "—"}</td>
                  <td className="num">{c.costPerLeadCents === null ? "—" : money(c.costPerLeadCents / 100)}</td>
                  <td className="num">{money(c.revenueCents / 100)}</td>
                </tr>
              ))}</tbody>
            </table></div>
          )}
          <Panel title="Integraciones con plataformas" className="mt-5">
            <p className="mb-3 text-[13px] text-muted">Ninguna integración está conectada todavía: requieren las credenciales del dealer en las variables de entorno. Mientras tanto, los prospectos de anuncios se registran con el enlace de la campaña o manualmente. La configuración está documentada en docs/integraciones.md.</p>
            <ul className="divide-y divide-steel-100 text-[13.5px]">{INTEGRATIONS.map((i) => (
              <li key={i.name} className="flex flex-wrap items-center justify-between gap-2 py-2"><span><b>{i.name}</b><span className="block text-[12.5px] text-muted">{i.note} Variables: {i.env}</span></span><Badge tone="neutral">No conectada</Badge></li>
            ))}</ul>
          </Panel>
        </div>
        {manage && (
          <Panel title="Nueva campaña" className="self-start">
            <ActionForm action={createCampaignAction} className="grid gap-3 sm:grid-cols-2 xl:grid-cols-1">
              <CampaignFields v={{ startDate: isoDay() }} />
              <SubmitButton>Crear campaña</SubmitButton>
            </ActionForm>
          </Panel>
        )}
      </div>
    </>
  );
}
export default erpPage(MarketingPage);
