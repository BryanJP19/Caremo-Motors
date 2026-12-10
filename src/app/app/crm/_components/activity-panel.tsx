/* eslint-disable react-hooks/purity -- Server Component: se renderiza una vez por petición, la hora actual es intencional. */
import { Panel, Badge } from "@/components/ui/kit";
import { ActionForm, ActionButton, Checkbox, Field, Select, SubmitButton, TextArea } from "@/components/ui/form";
import { ACTIVITY_TYPE, opts } from "@/lib/labels";
import { dateTime, inputDateTime } from "@/lib/format";
import { completeActivityAction, logActivityAction } from "../actions";

type Activity = {
  id: string; type: string; subject: string; body: string | null; outcome: string | null; dueAt: Date | null; completedAt: Date | null;
  createdAt: Date; owner: { name: string } | null;
};

/** Historial de actividades y formulario para registrar o programar seguimientos. */
export function ActivityPanel({ activities, link, canManage }: {
  activities: Activity[];
  link: { customerId?: string; leadId?: string; opportunityId?: string };
  canManage: boolean;
}) {
  const now = new Date();
  const tomorrow = new Date(Date.now() + 86_400_000);
  return (
    <Panel title="Actividades y seguimientos">
      {canManage && (
        <ActionForm action={logActivityAction} className="mb-5 grid gap-3 sm:grid-cols-4" resetOnSuccess>
          {Object.entries(link).map(([k, v]) => v && <input key={k} type="hidden" name={k} value={v} />)}
          <Select name="type" label="Tipo" options={opts(ACTIVITY_TYPE)} defaultValue="CALL" />
          <Field name="subject" label="Asunto" required className="sm:col-span-3" />
          <TextArea name="body" label="Detalle" rows={2} className="sm:col-span-4" />
          <Field name="dueAt" label="Fecha del seguimiento" type="datetime-local" defaultValue={inputDateTime(tomorrow)} className="sm:col-span-2" />
          <Field name="outcome" label="Resultado (si ya se realizó)" className="sm:col-span-2" />
          <div className="flex items-center justify-between gap-3 sm:col-span-4">
            <Checkbox name="done" label="Ya se realizó" />
            <SubmitButton variant="secondary">Guardar actividad</SubmitButton>
          </div>
        </ActionForm>
      )}
      {activities.length === 0 ? <p className="text-[13px] text-muted">Sin actividades registradas.</p> : (
        <ol className="space-y-3 border-l border-steel-200 pl-4">
          {activities.map((a) => {
            const overdue = !a.completedAt && a.dueAt && a.dueAt < now;
            return (
              <li key={a.id} className="relative text-[13.5px]">
                <span className={`absolute -left-[21px] top-1.5 size-2.5 rounded-full ${a.completedAt ? "bg-steel-300" : overdue ? "bg-signal" : "bg-brand"}`} aria-hidden />
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={a.completedAt ? "neutral" : overdue ? "red" : "blue"}>{ACTIVITY_TYPE[a.type]}</Badge>
                  <span className="font-semibold">{a.subject}</span>
                  <span className="text-[12px] text-muted">
                    {a.completedAt ? `Realizada ${dateTime(a.completedAt)}` : `${overdue ? "Vencida" : "Programada"} para ${dateTime(a.dueAt)}`}
                    {a.owner && `, ${a.owner.name}`}
                  </span>
                </div>
                {a.body && <p className="mt-1 whitespace-pre-line text-text">{a.body}</p>}
                {a.outcome && <p className="mt-1 text-text"><b>Resultado:</b> {a.outcome}</p>}
                {!a.completedAt && canManage && (
                  <div className="mt-1.5"><ActionButton action={completeActivityAction} fields={{ id: a.id }} size="sm">Marcar como realizada</ActionButton></div>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </Panel>
  );
}
