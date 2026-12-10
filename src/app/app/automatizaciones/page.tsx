/* eslint-disable react-hooks/purity -- Server Component: se renderiza una vez por petición, la hora actual es intencional. */
import { erpPage } from "@/components/ui/page";
import { requirePage } from "@/server/auth/next";
import { can } from "@/server/rbac/guard";
import { db } from "@/server/db";
import { ACTIONS, EVENT_TRIGGERS, SCHEDULED_TRIGGERS } from "@/server/automation/engine";
import { Badge, PageHeader, Panel, Tabs } from "@/components/ui/kit";
import { ActionButton, ActionForm, Checkbox, Field, SubmitButton } from "@/components/ui/form";
import { dateTime } from "@/lib/format";
import { runNowAction, saveRuleAction } from "./actions";

export const metadata = { title: "Automatizaciones" };

const PARAM_LABEL: Record<string, string> = {
  days: "Días", hoursBefore: "Horas de anticipación", dueHours: "Plazo de la tarea (horas)", sameBranch: "Solo vendedores de la misma sucursal",
  title: "Título del aviso", roleKey: "Rol que recibe la asignación", strategy: "Estrategia", priority: "Prioridad",
};
const TRIGGERS: Record<string, string> = { ...EVENT_TRIGGERS, ...SCHEDULED_TRIGGERS };

async function AutomationsPage(props: { searchParams: Promise<{ ver?: string; regla?: string }> }) {
  const ctx = await requirePage("automations.read", "automations.manage");
  const { ver = "reglas", regla } = await props.searchParams;
  const manage = can(ctx, "automations.manage");
  const [rules, logs, failed] = await Promise.all([
    db.automationRule.findMany({ orderBy: [{ trigger: "asc" }, { name: "asc" }], include: { _count: { select: { logs: true } } } }),
    ver === "historial" ? db.automationLog.findMany({ where: regla ? { ruleId: regla } : {}, orderBy: { createdAt: "desc" }, take: 200, include: { rule: { select: { name: true } } } }) : Promise.resolve([]),
    db.automationLog.count({ where: { status: "FAILED", createdAt: { gte: new Date(Date.now() - 7 * 86_400_000) } } }),
  ]);
  const cron = Boolean(process.env.CRON_SECRET);
  return (
    <>
      <PageHeader title="Automatizaciones" description="Reacciones configurables a eventos del negocio y revisiones programadas. Las reglas de integridad (descontar inventario, actualizar saldos, bloquear vehículos reservados) siempre se aplican y no aparecen aquí." />
      {!cron && <p className="mb-4 rounded border border-warn/30 bg-warn-50 px-3 py-2 text-[13px]">Las revisiones programadas necesitan CRON_SECRET y un programador que llame a /api/cron/automations (ver docs/despliegue.md). Mientras tanto puedes ejecutarlas manualmente.</p>}
      <Tabs active={ver} tabs={[{ key: "reglas", label: "Reglas", href: "?ver=reglas", count: rules.length }, { key: "historial", label: "Historial", href: "?ver=historial", count: failed || undefined }]} />
      {ver === "historial" ? (
        <div className="panel overflow-x-auto"><table className="table">
          <thead><tr><th>Fecha</th><th>Regla</th><th>Disparador</th><th>Resultado</th><th>Detalle</th></tr></thead>
          <tbody>{logs.length === 0 ? <tr><td colSpan={5} className="text-muted">Sin ejecuciones registradas.</td></tr> : logs.map((l) => (
            <tr key={l.id}><td className="whitespace-nowrap">{dateTime(l.createdAt)}</td><td>{l.rule.name}</td><td>{TRIGGERS[l.trigger] ?? l.trigger}</td>
              <td><Badge tone={l.status === "SUCCESS" ? "green" : l.status === "FAILED" ? "red" : "neutral"}>{l.status === "SUCCESS" ? "Ejecutada" : l.status === "FAILED" ? "Falló" : "Sin acción"}</Badge></td><td className="text-[13px]">{l.message}</td></tr>
          ))}</tbody>
        </table></div>
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">{rules.map((r) => {
          const cfg = (r.config ?? {}) as Record<string, unknown>;
          const editable = Object.entries(cfg).filter(([, v]) => ["number", "string", "boolean"].includes(typeof v));
          const scheduled = r.trigger.startsWith("SCHEDULE_");
          return (
            <Panel key={r.id} title={<span className="flex items-center gap-2">{r.name}{r.enabled ? <Badge tone="green">Activa</Badge> : <Badge tone="neutral">Desactivada</Badge>}</span>}
              actions={manage && scheduled && <ActionButton action={runNowAction} fields={{ trigger: r.trigger }} size="sm">Ejecutar ahora</ActionButton>}>
              <p className="text-[13px] text-muted">{r.description}</p>
              <p className="mt-2 text-[13px]"><b>Cuando:</b> {TRIGGERS[r.trigger] ?? r.trigger}. <b>Hace:</b> {ACTIONS[r.action as keyof typeof ACTIONS] ?? r.action}.</p>
              <p className="mt-1 text-[12px] text-muted">Última ejecución: {r.lastRunAt ? dateTime(r.lastRunAt) : "nunca"}. <a className="link" href={`?ver=historial&regla=${r.id}`}>{r._count.logs} registro(s)</a></p>
              {manage && (
                <ActionForm action={saveRuleAction} className="mt-3 grid gap-2 border-t border-steel-100 pt-3 sm:grid-cols-2">
                  <input type="hidden" name="id" value={r.id} />
                  <div className="sm:col-span-2"><Checkbox name="enabled" label="Regla activa" defaultChecked={r.enabled} /></div>
                  {editable.map(([k, v]) => typeof v === "boolean"
                    ? <div key={k} className="sm:col-span-2"><Checkbox name={`cfg_${k}`} label={PARAM_LABEL[k] ?? k} defaultChecked={v} /></div>
                    : <Field key={k} name={`cfg_${k}`} label={PARAM_LABEL[k] ?? k} type={typeof v === "number" ? "number" : "text"} defaultValue={String(v)} min={typeof v === "number" ? 0 : undefined} className={typeof v === "string" ? "sm:col-span-2" : ""} />)}
                  <div className="sm:col-span-2"><SubmitButton variant="secondary">Guardar</SubmitButton></div>
                </ActionForm>
              )}
            </Panel>
          );
        })}</div>
      )}
    </>
  );
}
export default erpPage(AutomationsPage);
