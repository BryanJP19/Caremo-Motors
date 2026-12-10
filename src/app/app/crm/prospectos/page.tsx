import Link from "next/link";
import { erpPage } from "@/components/ui/page";
import { requirePage } from "@/server/auth/next";
import { can } from "@/server/rbac/guard";
import { listLeads } from "@/server/modules/crm/service";
import { Badge, Empty, PageHeader, Pagination, Tabs } from "@/components/ui/kit";
import { dateTime, daysBetween, phone } from "@/lib/format";
import { LEAD_SOURCE, LEAD_STATUS, LEAD_STATUS_TONE } from "@/lib/labels";

export const metadata = { title: "Prospectos" };

const TABS = [["", "Activos"], ["NEW", "Nuevos"], ["CONTACTED", "Contactados"], ["QUALIFIED", "Calificados"], ["CONVERTED", "Convertidos"], ["DISQUALIFIED", "Descartados"]];

async function LeadsPage(props: { searchParams: Promise<{ estado?: string; origen?: string; q?: string; pagina?: string }> }) {
  const ctx = await requirePage("leads.read.own", "leads.read.all");
  const sp = await props.searchParams;
  const data = await listLeads(ctx, { status: sp.estado || undefined, source: sp.origen || undefined, q: sp.q, page: Number(sp.pagina) || 1 });
  const now = new Date();
  const href = (o: Record<string, string | undefined>) => `/app/crm/prospectos?${new URLSearchParams(Object.entries({ ...sp, ...o }).filter(([, v]) => v) as [string, string][])}`;
  return (
    <>
      <PageHeader title="Prospectos" description="Solicitudes recibidas por la web, WhatsApp, redes, llamadas o visitas. Cada prospecto abre una oportunidad en el pipeline."
        actions={can(ctx, "leads.manage") && <Link href="/app/crm/prospectos/nuevo" className="btn btn-primary">Registrar prospecto</Link>} />
      <Tabs active={sp.estado ?? ""} tabs={TABS.map(([k, l]) => ({ key: k, label: l, href: href({ estado: k || undefined, pagina: undefined }) }))} />
      <form method="get" className="panel mb-4 flex flex-wrap gap-3 p-3">
        {sp.estado && <input type="hidden" name="estado" value={sp.estado} />}
        <input name="q" defaultValue={sp.q} className="input max-w-sm" placeholder="Nombre, teléfono o correo" aria-label="Buscar prospecto" />
        <select name="origen" defaultValue={sp.origen ?? ""} className="input w-48" aria-label="Origen">
          <option value="">Todos los orígenes</option>
          {Object.entries(LEAD_SOURCE).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
        <button className="btn btn-secondary">Filtrar</button>
      </form>
      {data.rows.length === 0 ? <Empty title="No hay prospectos en esta vista" /> : (
        <div className="panel overflow-x-auto">
          <table className="table">
            <thead><tr><th>Prospecto</th><th>Interés</th><th>Origen</th><th>Estado</th><th>Asignado a</th><th>Recibido</th><th>Último contacto</th></tr></thead>
            <tbody>
              {data.rows.map((l) => {
                const stale = l.status === "NEW" && daysBetween(l.createdAt, now) >= 1;
                return (
                  <tr key={l.id}>
                    <td><Link className="link font-semibold" href={`/app/crm/prospectos/${l.id}`}>{l.fullName}</Link><div className="tnum text-[12px] text-muted">{l.phone ? phone(l.phone) : l.email}</div></td>
                    <td className="max-w-56 truncate">{l.vehicleInterest ?? "—"}</td>
                    <td>{LEAD_SOURCE[l.source]}{l.campaign && <div className="text-[12px] text-muted">{l.campaign.name}</div>}</td>
                    <td><Badge tone={LEAD_STATUS_TONE[l.status]}>{LEAD_STATUS[l.status]}</Badge></td>
                    <td>{l.assignedTo?.name ?? <span className="text-signal">Sin asignar</span>}</td>
                    <td className={stale ? "font-semibold text-signal" : ""}>{dateTime(l.createdAt)}</td>
                    <td>{l.lastContactAt ? dateTime(l.lastContactAt) : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <Pagination page={data.page} pageSize={data.pageSize} total={data.total} hrefFor={(p) => href({ pagina: String(p) })} />
    </>
  );
}
export default erpPage(LeadsPage);
