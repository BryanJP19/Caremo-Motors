/* eslint-disable react-hooks/purity -- Server Component: se renderiza una vez por petición, la hora actual es intencional. */
import Link from "next/link";
import { erpPage } from "@/components/ui/page";
import { requirePage } from "@/server/auth/next";
import { myAgenda } from "@/server/modules/crm/service";
import { db } from "@/server/db";
import { Badge, Empty, PageHeader, Panel } from "@/components/ui/kit";
import { ActionButton } from "@/components/ui/form";
import { dateTime } from "@/lib/format";
import { ACTIVITY_TYPE, APPOINTMENT_TYPE, PRIORITY, PRIORITY_TONE } from "@/lib/labels";
import { completeActivityAction } from "../crm/actions";
import { completeTaskAction } from "../agenda/actions";

export const metadata = { title: "Mi actividad" };

async function MyActivityPage() {
  const ctx = await requirePage();
  const now = new Date();
  const in7 = new Date(Date.now() + 7 * 86_400_000);
  const [{ activities, tasks }, appointments] = await Promise.all([
    myAgenda(ctx),
    db.appointment.findMany({ where: { assignedToId: ctx.userId, status: { in: ["SCHEDULED", "CONFIRMED"] }, startAt: { gte: new Date(Date.now() - 3_600_000), lte: in7 } }, orderBy: { startAt: "asc" }, include: { customer: { select: { id: true, firstName: true, lastName: true } } } }),
  ]);
  const overdue = activities.filter((a) => a.dueAt && a.dueAt < now);
  const upcoming = activities.filter((a) => !a.dueAt || a.dueAt >= now);
  return (
    <>
      <PageHeader title="Mi actividad" description="Tus seguimientos, tareas y citas pendientes." />
      <div className="grid gap-5 xl:grid-cols-2">
        <Panel title={`Seguimientos vencidos (${overdue.length})`} bodyClassName="p-0">
          {overdue.length === 0 ? <p className="p-4 text-[13px] text-muted">Al día: no tienes seguimientos vencidos.</p> : <ActivityRows rows={overdue} overdue />}
        </Panel>
        <Panel title={`Próximos seguimientos (${upcoming.length})`} bodyClassName="p-0">
          {upcoming.length === 0 ? <p className="p-4 text-[13px] text-muted">Sin seguimientos programados.</p> : <ActivityRows rows={upcoming} />}
        </Panel>
        <Panel title={`Tareas (${tasks.length})`} bodyClassName="p-0">
          {tasks.length === 0 ? <p className="p-4 text-[13px] text-muted">Sin tareas abiertas.</p> : (
            <table className="table"><tbody>{tasks.map((t) => (
              <tr key={t.id}>
                <td><b>{t.title}</b>{t.description && <div className="text-[12px] text-muted">{t.description}</div>}{taskHref(t) && <Link className="link text-[12px]" href={taskHref(t)!}>Abrir</Link>}</td>
                <td><Badge tone={PRIORITY_TONE[t.priority]}>{PRIORITY[t.priority]}</Badge></td>
                <td className={t.dueAt && t.dueAt < now ? "font-semibold text-signal" : ""}>{t.dueAt ? dateTime(t.dueAt) : "—"}</td>
                <td className="text-right"><ActionButton action={completeTaskAction} fields={{ id: t.id }} size="sm">Completar</ActionButton></td>
              </tr>
            ))}</tbody></table>
          )}
        </Panel>
        <Panel title="Citas de los próximos 7 días" bodyClassName="p-0" actions={<Link href="/app/agenda" className="btn btn-ghost btn-sm">Ver agenda</Link>}>
          {appointments.length === 0 ? <p className="p-4 text-[13px] text-muted">Sin citas programadas.</p> : (
            <table className="table"><tbody>{appointments.map((a) => (
              <tr key={a.id}><td>{dateTime(a.startAt)}</td><td>{APPOINTMENT_TYPE[a.type]}</td><td>{a.title}</td><td>{a.customer && <Link className="link" href={`/app/clientes/${a.customer.id}`}>{a.customer.firstName} {a.customer.lastName}</Link>}</td></tr>
            ))}</tbody></table>
          )}
        </Panel>
      </div>
      {activities.length + tasks.length + appointments.length === 0 && <div className="mt-5"><Empty title="Nada pendiente por ahora" /></div>}
    </>
  );
}

const TASK_PATH: Record<string, string> = { lead: "/app/crm/prospectos", opportunity: "/app/crm/oportunidades", customer: "/app/clientes", vehicle: "/app/inventario", sale: "/app/ventas", purchase: "/app/adquisiciones", receivable: "/app/finanzas/cuentas-por-cobrar" };
function taskHref(t: { entityType: string | null; entityId: string | null }) {
  if (!t.entityType || !t.entityId || !TASK_PATH[t.entityType]) return null;
  return t.entityType === "receivable" ? TASK_PATH.receivable : `${TASK_PATH[t.entityType]}/${t.entityId}`;
}

function ActivityRows({ rows, overdue }: { rows: Awaited<ReturnType<typeof myAgenda>>["activities"]; overdue?: boolean }) {
  return (
    <table className="table"><tbody>{rows.map((a) => {
      const href = a.opportunity ? `/app/crm/oportunidades/${a.opportunity.id}` : a.lead ? `/app/crm/prospectos/${a.lead.id}` : a.customer ? `/app/clientes/${a.customer.id}` : null;
      const who = a.opportunity?.title ?? a.lead?.fullName ?? (a.customer ? `${a.customer.firstName} ${a.customer.lastName ?? ""}` : "");
      return (
        <tr key={a.id}>
          <td className={overdue ? "font-semibold text-signal" : ""}>{dateTime(a.dueAt)}</td>
          <td><Badge>{ACTIVITY_TYPE[a.type]}</Badge></td>
          <td>{a.subject}{href && <div><Link className="link text-[12px]" href={href}>{who}</Link></div>}</td>
          <td className="text-right"><ActionButton action={completeActivityAction} fields={{ id: a.id }} size="sm">Hecho</ActionButton></td>
        </tr>
      );
    })}</tbody></table>
  );
}
export default erpPage(MyActivityPage);
