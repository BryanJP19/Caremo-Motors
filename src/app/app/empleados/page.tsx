import Link from "next/link";
import { erpPage } from "@/components/ui/page";
import { requirePage } from "@/server/auth/next";
import { can } from "@/server/rbac/guard";
import { listEmployees } from "@/server/modules/ops/hr";
import { db } from "@/server/db";
import { Badge, Empty, PageHeader, Panel } from "@/components/ui/kit";
import { ActionButton } from "@/components/ui/form";
import { date, phone } from "@/lib/format";
import { EMPLOYEE_STATUS, LEAVE_TYPE } from "@/lib/labels";
import { decideLeaveAction } from "./actions";

export const metadata = { title: "Empleados" };

async function EmployeesPage() {
  const ctx = await requirePage("hr.read");
  const [rows, pending] = await Promise.all([
    listEmployees(ctx),
    db.leaveRequest.findMany({ where: { status: "PENDING", employee: ctx.allBranches ? {} : { branchId: { in: ctx.branchIds } } }, include: { employee: { select: { id: true, firstName: true, lastName: true } } }, orderBy: { startDate: "asc" } }),
  ]);
  const manage = can(ctx, "hr.manage");
  return (
    <>
      <PageHeader title="Empleados" description="Expediente administrativo, permisos, metas y desempeño comercial. La nómina, TSS e ISR se gestionan fuera del sistema."
        actions={manage && <Link href="/app/empleados/nuevo" className="btn btn-primary">Nuevo empleado</Link>} />
      {pending.length > 0 && (
        <Panel title={`Permisos por aprobar (${pending.length})`} className="mb-5">
          <ul className="divide-y divide-steel-100 text-[13.5px]">{pending.map((l) => (
            <li key={l.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span><Link className="link" href={`/app/empleados/${l.employee.id}`}>{l.employee.firstName} {l.employee.lastName}</Link>: {LEAVE_TYPE[l.type]} del {date(l.startDate)} al {date(l.endDate)}{l.reason ? `, ${l.reason}` : ""}</span>
              {manage && <span className="flex gap-2"><ActionButton action={decideLeaveAction} fields={{ id: l.id, status: "APPROVED" }} size="sm">Aprobar</ActionButton><ActionButton action={decideLeaveAction} fields={{ id: l.id, status: "REJECTED" }} size="sm" variant="ghost">Rechazar</ActionButton></span>}
            </li>
          ))}</ul>
        </Panel>
      )}
      {rows.length === 0 ? <Empty title="No hay empleados registrados" /> : (
        <div className="panel overflow-x-auto"><table className="table">
          <thead><tr><th>Nombre</th><th>Puesto</th><th>Departamento</th><th>Sucursal</th><th>Teléfono</th><th>Ingreso</th><th>Usuario</th><th>Estado</th></tr></thead>
          <tbody>{rows.map((e) => (
            <tr key={e.id} className={e.status === "TERMINATED" ? "text-muted" : ""}>
              <td><Link className="link font-semibold" href={`/app/empleados/${e.id}`}>{e.firstName} {e.lastName}</Link></td>
              <td>{e.position}</td><td>{e.department?.name ?? "—"}</td><td>{e.branch.name}</td><td>{phone(e.phone)}</td><td>{date(e.hireDate)}</td>
              <td>{e.user?.email ?? "—"}</td>
              <td><Badge tone={e.status === "ACTIVE" ? "green" : e.status === "ON_LEAVE" ? "amber" : "neutral"}>{EMPLOYEE_STATUS[e.status]}</Badge></td>
            </tr>
          ))}</tbody>
        </table></div>
      )}
    </>
  );
}
export default erpPage(EmployeesPage);
