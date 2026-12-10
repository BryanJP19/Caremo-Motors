import Link from "next/link";
import { erpPage } from "@/components/ui/page";
import { requireCtx } from "@/server/auth/next";
import { db } from "@/server/db";
import { Badge, Empty, PageHeader, Tabs } from "@/components/ui/kit";
import { ActionButton } from "@/components/ui/form";
import { dateTime } from "@/lib/format";
import { NOTIF_CATEGORY, PRIORITY, PRIORITY_TONE } from "@/lib/labels";
import { markAllReadAction, markReadAction } from "./actions";

export const metadata = { title: "Notificaciones" };

async function NotificationsPage(props: { searchParams: Promise<{ ver?: string }> }) {
  const ctx = await requireCtx();
  const { ver = "pendientes" } = await props.searchParams;
  const [rows, unread] = await Promise.all([
    db.notification.findMany({ where: { userId: ctx.userId, ...(ver === "todas" ? {} : { readAt: null }) }, orderBy: { createdAt: "desc" }, take: 200 }),
    db.notification.count({ where: { userId: ctx.userId, readAt: null } }),
  ]);
  return (
    <>
      <PageHeader title="Notificaciones" description="Avisos del sistema y de las automatizaciones: asignaciones, aprobaciones, vencimientos y recordatorios."
        actions={unread > 0 && <ActionButton action={markAllReadAction}>Marcar todas como leídas</ActionButton>} />
      <Tabs active={ver} tabs={[{ key: "pendientes", label: "Sin leer", href: "?ver=pendientes", count: unread }, { key: "todas", label: "Todas", href: "?ver=todas" }]} />
      {rows.length === 0 ? <Empty title={ver === "todas" ? "No tienes notificaciones" : "Estás al día"} /> : (
        <ul className="panel divide-y divide-steel-100">{rows.map((n) => (
          <li key={n.id} className={`flex flex-wrap items-start justify-between gap-3 p-4 ${n.readAt ? "opacity-70" : ""}`}>
            <div className="min-w-0">
              <p className="flex flex-wrap items-center gap-2 text-[12px] text-muted">{NOTIF_CATEGORY[n.category]}<span>{dateTime(n.createdAt)}</span>{n.priority !== "NORMAL" && n.priority !== "LOW" && <Badge tone={PRIORITY_TONE[n.priority]}>{PRIORITY[n.priority]}</Badge>}</p>
              <p className={`mt-0.5 ${n.readAt ? "" : "font-semibold"}`}>{n.link ? <Link className="link" href={n.link}>{n.title}</Link> : n.title}</p>
              {n.body && <p className="text-[13px] text-text">{n.body}</p>}
            </div>
            {!n.readAt && <ActionButton action={markReadAction} fields={{ id: n.id }} size="sm" variant="ghost">Marcar leída</ActionButton>}
          </li>
        ))}</ul>
      )}
    </>
  );
}
export default erpPage(NotificationsPage);
