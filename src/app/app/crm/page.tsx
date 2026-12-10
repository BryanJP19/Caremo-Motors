import Link from "next/link";
import { erpPage } from "@/components/ui/page";
import { requirePage } from "@/server/auth/next";
import { can } from "@/server/rbac/guard";
import { pipeline, sellers } from "@/server/modules/crm/service";
import { db } from "@/server/db";
import { PageHeader } from "@/components/ui/kit";
import { STAGE, STAGES } from "@/lib/labels";
import { daysBetween } from "@/lib/format";
import { PipelineBoard } from "./pipeline-board";
import { moveOpportunityAction } from "./actions";

export const metadata = { title: "Pipeline comercial" };

async function PipelinePage(props: { searchParams: Promise<{ vendedor?: string }> }) {
  const ctx = await requirePage("opportunities.read.own", "opportunities.read.all");
  const { vendedor } = await props.searchParams;
  const all = can(ctx, "opportunities.read.all");
  const [opps, team, settings] = await Promise.all([
    pipeline(ctx, vendedor),
    all ? sellers(ctx) : Promise.resolve([]),
    db.companySettings.findUniqueOrThrow({ where: { id: 1 }, select: { followUpAlertDays: true } }),
  ]);
  const now = new Date();
  const cards = opps.map((o) => ({
    id: o.id, title: o.title, stage: o.stage,
    customer: `${o.customer.firstName} ${o.customer.lastName ?? ""}`.trim(),
    owner: o.owner?.name ?? null,
    vehicle: o.vehicle ? `${o.vehicle.brand.name} ${o.vehicle.model.name} ${o.vehicle.year}` : null,
    amount: o.amount ? Number(o.amount) : null,
    idleDays: daysBetween(o.lastActivityAt ?? o.createdAt, now),
  }));
  return (
    <>
      <PageHeader
        title="Pipeline comercial"
        description="Oportunidades abiertas y las cerradas en los últimos 60 días."
        actions={
          <>
            {all && team.length > 0 && (
              <form method="get" className="flex items-center gap-2">
                <label htmlFor="vendedor" className="sr-only">Vendedor</label>
                <select id="vendedor" name="vendedor" defaultValue={vendedor ?? ""} className="input w-48">
                  <option value="">Todos los vendedores</option>
                  {team.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
                </select>
                <button className="btn btn-secondary">Filtrar</button>
              </form>
            )}
            {can(ctx, "opportunities.manage") && <Link href="/app/crm/oportunidades/nueva" className="btn btn-primary">Nueva oportunidad</Link>}
          </>
        }
      />
      <PipelineBoard cards={cards} stages={STAGES} labels={STAGE} move={moveOpportunityAction} canMove={can(ctx, "opportunities.manage")} alertDays={settings.followUpAlertDays} />
    </>
  );
}
export default erpPage(PipelinePage);
