import { erpPage } from "@/components/ui/page";
import { requirePage } from "@/server/auth/next";
import { can } from "@/server/rbac/guard";
import { getEmployee } from "@/server/modules/ops/hr";
import { Badge, PageHeader, Panel } from "@/components/ui/kit";
import { ActionButton, ActionForm, Field, Select, SubmitButton } from "@/components/ui/form";
import { date, isoDay, money } from "@/lib/format";
import { APPROVAL_STATUS, EMPLOYEE_STATUS, LEAVE_TYPE, opts } from "@/lib/labels";
import { EmployeeFields } from "../employee-fields";
import { employeeLookups } from "../lookups";
import { employeeStatusAction, goalAction, requestLeaveAction, updateEmployeeAction } from "../actions";

export const metadata = { title: "Empleado" };

const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

async function EmployeePage(props: { params: Promise<{ id: string }> }) {
  const ctx = await requirePage("hr.read");
  const { id } = await props.params;
  const [e, lk] = await Promise.all([getEmployee(ctx, id), employeeLookups(ctx)]);
  const manage = can(ctx, "hr.manage");
  const perf = new Map(e.performance.map((p) => [`${p.year}-${p.month}`, p]));
  const months = new Set([...e.goals.map((g) => `${g.year}-${g.month}`), ...e.performance.map((p) => `${p.year}-${p.month}`)]);
  const rows = [...months].map((k) => { const [y, m] = k.split("-").map(Number); return { y, m, goal: e.goals.find((g) => g.year === y && g.month === m), real: perf.get(k) }; }).sort((a, b) => b.y - a.y || b.m - a.m).slice(0, 12);
  return (
    <>
      <PageHeader title={`${e.firstName} ${e.lastName}`} back={{ href: "/app/empleados", label: "Empleados" }}
        description={<span className="flex items-center gap-2"><Badge tone={e.status === "ACTIVE" ? "green" : e.status === "ON_LEAVE" ? "amber" : "neutral"}>{EMPLOYEE_STATUS[e.status]}</Badge>{e.position}, {e.branch.name}</span>}
        actions={manage && (<>
          {e.status !== "ACTIVE" && <ActionButton action={employeeStatusAction} fields={{ id: e.id, status: "ACTIVE" }}>Marcar activo</ActionButton>}
          {e.status === "ACTIVE" && <ActionButton action={employeeStatusAction} fields={{ id: e.id, status: "ON_LEAVE" }}>Marcar de permiso</ActionButton>}
          {e.status !== "TERMINATED" && <ActionButton action={employeeStatusAction} fields={{ id: e.id, status: "TERMINATED" }} variant="ghost" confirm="¿Registrar la desvinculación? Su historial se conserva. Desactiva también su usuario en Administración.">Desvincular</ActionButton>}
        </>)} />
      <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
        <div className="space-y-5">
          <Panel title="Metas y desempeño comercial" bodyClassName="p-0">
            {!e.userId ? <p className="p-4 text-[13px] text-muted">Vincula un usuario del sistema para medir sus ventas reales.</p> : rows.length === 0 ? <p className="p-4 text-[13px] text-muted">Sin metas ni ventas registradas.</p> : (
              <table className="table"><thead><tr><th>Mes</th><th className="num">Unidades</th><th className="num">Meta</th><th className="num">Monto vendido</th><th className="num">Meta</th><th className="num">Cumplimiento</th></tr></thead>
                <tbody>{rows.map((r) => {
                  const pct = r.goal && Number(r.goal.amountTarget) > 0 ? Math.round((Number(r.real?.amount ?? 0) / Number(r.goal.amountTarget)) * 100) : null;
                  return (
                    <tr key={`${r.y}-${r.m}`}>
                      <td>{MONTHS[r.m - 1]} {r.y}</td><td className="num">{r.real?.units ?? 0}</td><td className="num">{r.goal?.unitsTarget ?? "—"}</td>
                      <td className="num">{money(r.real?.amount ?? 0)}</td><td className="num">{r.goal ? money(r.goal.amountTarget) : "—"}</td>
                      <td className={`num font-semibold ${pct === null ? "" : pct >= 100 ? "text-ok" : pct < 60 ? "text-signal" : ""}`}>{pct === null ? "—" : `${pct}%`}</td>
                    </tr>
                  );
                })}</tbody></table>
            )}
            {manage && (
              <ActionForm action={goalAction} className="grid gap-2 border-t border-steel-100 p-4 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-end">
                <input type="hidden" name="employeeId" value={e.id} />
                <Field name="period" label="Mes" type="month" defaultValue={isoDay().slice(0, 7)} required />
                <Field name="unitsTarget" label="Unidades" type="number" min="0" defaultValue="0" />
                <Field name="amountTarget" label="Monto (RD$)" type="number" min="0" step="1000" defaultValue="0" />
                <SubmitButton variant="secondary">Guardar meta</SubmitButton>
              </ActionForm>
            )}
          </Panel>
          {manage && (
            <Panel title="Ficha del empleado">
              <ActionForm action={updateEmployeeAction} className="grid gap-3 sm:grid-cols-2">
                <input type="hidden" name="id" value={e.id} />
                <EmployeeFields {...lk} v={{
                  firstName: e.firstName, lastName: e.lastName, documentId: e.documentId, email: e.email, phone: e.phone, branchId: e.branchId, departmentId: e.departmentId,
                  position: e.position, hireDate: e.hireDate ? isoDay(e.hireDate) : undefined, contractType: e.contractType, commissionPct: e.commissionPct?.toString(), userId: e.userId, notes: e.notes,
                }} />
                <div className="sm:col-span-2"><SubmitButton>Guardar cambios</SubmitButton></div>
              </ActionForm>
            </Panel>
          )}
        </div>
        <aside className="space-y-5">
          <Panel title="Vacaciones y permisos">
            {e.leaves.length === 0 ? <p className="text-[13px] text-muted">Sin solicitudes.</p> : (
              <ul className="space-y-2 text-[13px]">{e.leaves.map((l) => (
                <li key={l.id} className="flex justify-between gap-2"><span>{LEAVE_TYPE[l.type]}: {date(l.startDate)} al {date(l.endDate)}</span><Badge tone={l.status === "APPROVED" ? "green" : l.status === "PENDING" ? "amber" : "neutral"}>{APPROVAL_STATUS[l.status]}</Badge></li>
              ))}</ul>
            )}
            {manage && (
              <ActionForm action={requestLeaveAction} className="mt-4 space-y-3 border-t border-steel-100 pt-4" resetOnSuccess>
                <input type="hidden" name="employeeId" value={e.id} />
                <Select name="type" label="Tipo" options={opts(LEAVE_TYPE)} />
                <div className="grid grid-cols-2 gap-2"><Field name="startDate" label="Desde" type="date" required /><Field name="endDate" label="Hasta" type="date" required /></div>
                <Field name="reason" label="Motivo" />
                <SubmitButton variant="secondary">Registrar solicitud</SubmitButton>
              </ActionForm>
            )}
          </Panel>
        </aside>
      </div>
    </>
  );
}
export default erpPage(EmployeePage);
