import { erpPage } from "@/components/ui/page";
import { requirePage } from "@/server/auth/next";
import { db } from "@/server/db";
import type { Prisma } from "@/generated/prisma/client";
import { Empty, PageHeader, Pagination } from "@/components/ui/kit";
import { dateTime } from "@/lib/format";

export const metadata = { title: "Auditoría" };

const ACTION: Record<string, string> = {
  create: "Creó", update: "Modificó", status_change: "Cambió el estado de", void: "Anuló", cancel: "Canceló", delete: "Eliminó", login: "Inició sesión",
  export: "Exportó", pay: "Registró pago en", approve: "Aprobó", reject: "Rechazó", transfer: "Trasladó", reconcile: "Concilió", close: "Cerró", open: "Abrió",
  password_change: "Cambió su contraseña", password_reset: "Restableció la contraseña", revoke_sessions: "Cerró sesiones de", permission_override: "Ajustó un permiso de", run: "Ejecutó",
};
const SECRET = /hash|token|password|secret/i;

function redact(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(redact);
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, SECRET.test(k) ? "[oculto]" : redact(x)]));
  return v;
}

async function AuditPage(props: { searchParams: Promise<{ entidad?: string; usuario?: string; accion?: string; desde?: string; hasta?: string; p?: string }> }) {
  const ctx = await requirePage("audit.read");
  const sp = await props.searchParams;
  const page = Math.max(1, Number(sp.p) || 1);
  const where: Prisma.AuditLogWhereInput = {
    ...(sp.entidad ? { entity: sp.entidad } : {}),
    ...(sp.usuario ? { userId: sp.usuario } : {}),
    ...(sp.accion ? { action: sp.accion } : {}),
    ...(sp.desde || sp.hasta ? { createdAt: { ...(sp.desde ? { gte: new Date(`${sp.desde}T00:00:00-04:00`) } : {}), ...(sp.hasta ? { lte: new Date(`${sp.hasta}T23:59:59-04:00`) } : {}) } } : {}),
    ...(ctx.allBranches ? {} : { OR: [{ branchId: null }, { branchId: { in: ctx.branchIds } }] }),
  };
  const [rows, total, entities, users] = await Promise.all([
    db.auditLog.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * 50, take: 50, include: { user: { select: { name: true } } } }),
    db.auditLog.count({ where }),
    db.auditLog.findMany({ distinct: ["entity"], select: { entity: true }, orderBy: { entity: "asc" } }),
    db.user.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);
  const qs = (p: number) => `?${new URLSearchParams({ ...(Object.fromEntries(Object.entries(sp).filter(([, v]) => v)) as Record<string, string>), p: String(p) })}`;
  return (
    <>
      <PageHeader title="Auditoría" description="Registro inalterable de las operaciones: quién hizo qué, cuándo y desde qué IP. Los registros no se pueden editar ni borrar desde el sistema." />
      <form method="get" className="mb-4 flex flex-wrap items-end gap-2">
        <select name="entidad" defaultValue={sp.entidad ?? ""} className="input w-auto" aria-label="Entidad"><option value="">Todas las entidades</option>{entities.map((e) => <option key={e.entity} value={e.entity}>{e.entity}</option>)}</select>
        <select name="usuario" defaultValue={sp.usuario ?? ""} className="input w-auto" aria-label="Usuario"><option value="">Todos los usuarios</option>{users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select>
        <select name="accion" defaultValue={sp.accion ?? ""} className="input w-auto" aria-label="Acción"><option value="">Todas las acciones</option>{Object.entries(ACTION).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        <label className="text-[12.5px]">Desde<input type="date" name="desde" defaultValue={sp.desde} className="input" /></label>
        <label className="text-[12.5px]">Hasta<input type="date" name="hasta" defaultValue={sp.hasta} className="input" /></label>
        <button className="btn btn-secondary">Filtrar</button>
      </form>
      {rows.length === 0 ? <Empty title="No hay registros con esos filtros" /> : (
        <div className="panel overflow-x-auto"><table className="table">
          <thead><tr><th>Fecha</th><th>Usuario</th><th>Acción</th><th>Detalle</th><th>IP</th></tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.id} className="align-top">
              <td className="whitespace-nowrap">{dateTime(r.createdAt)}</td>
              <td>{r.user?.name ?? "Sistema"}</td>
              <td>{ACTION[r.action] ?? r.action} <span className="text-muted">{r.entity}</span></td>
              <td className="max-w-xl text-[13px]">{r.summary}
                {(r.before || r.after) && (
                  <details className="mt-1"><summary className="cursor-pointer text-[12px] text-brand">Ver cambios</summary>
                    <div className="mt-1 grid gap-2 md:grid-cols-2">
                      {r.before && <pre className="max-h-60 overflow-auto rounded bg-steel-50 p-2 text-[11px]">Antes: {JSON.stringify(redact(r.before), null, 1)}</pre>}
                      {r.after && <pre className="max-h-60 overflow-auto rounded bg-steel-50 p-2 text-[11px]">Después: {JSON.stringify(redact(r.after), null, 1)}</pre>}
                    </div>
                  </details>
                )}
              </td>
              <td className="text-[12px] text-muted">{r.ip ?? "—"}</td>
            </tr>
          ))}</tbody>
        </table></div>
      )}
      <Pagination page={page} pageSize={50} total={total} hrefFor={qs} />
    </>
  );
}
export default erpPage(AuditPage);
