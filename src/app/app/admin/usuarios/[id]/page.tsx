import { notFound } from "next/navigation";
import { erpPage } from "@/components/ui/page";
import { requirePage } from "@/server/auth/next";
import { buildCtx } from "@/server/auth/service";
import { db } from "@/server/db";
import { can } from "@/server/rbac/guard";
import { Badge, PageHeader, Panel } from "@/components/ui/kit";
import { ActionButton, ActionForm, SubmitButton } from "@/components/ui/form";
import { dateTime } from "@/lib/format";
import { UserFields } from "../user-fields";
import { permissionGroups } from "../../permission-groups";
import { permissionOverrideAction, revokeSessionsAction, updateUserAction, userStatusAction } from "../actions";

export const metadata = { title: "Usuario" };

async function UserPage(props: { params: Promise<{ id: string }> }) {
  const ctx = await requirePage("users.manage");
  const { id } = await props.params;
  const u = await db.user.findUnique({ where: { id }, include: { roles: true, branches: true, permissionOverrides: true, sessions: { where: { revokedAt: null, expiresAt: { gt: new Date() } }, select: { id: true } } } });
  if (!u) notFound();
  const [roles, branches, effective, log, attempts] = await Promise.all([
    db.role.findMany({ orderBy: { name: "asc" } }),
    db.branch.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
    buildCtx(id),
    db.auditLog.findMany({ where: { OR: [{ userId: id }, { entity: "user", entityId: id }] }, orderBy: { createdAt: "desc" }, take: 15 }),
    db.loginEvent.findMany({ where: { email: u.email }, orderBy: { createdAt: "desc" }, take: 8 }),
  ]);
  const overrides = new Map(u.permissionOverrides.map((o) => [o.permissionKey, o.granted]));
  const self = id === ctx.userId;
  return (
    <>
      <PageHeader title={u.name} back={{ href: "/app/admin/usuarios", label: "Usuarios" }}
        description={<span className="flex items-center gap-2"><Badge tone={u.status === "ACTIVE" ? "green" : u.status === "LOCKED" ? "amber" : "neutral"}>{u.status === "ACTIVE" ? "Activo" : u.status === "LOCKED" ? "Bloqueado" : "Desactivado"}</Badge>{u.email}, {u.sessions.length} sesión(es) abierta(s)</span>}
        actions={!self && (<>
          {u.status !== "ACTIVE" && <ActionButton action={userStatusAction} fields={{ id, status: "ACTIVE" }}>Reactivar</ActionButton>}
          {u.status === "ACTIVE" && <ActionButton action={userStatusAction} fields={{ id, status: "LOCKED" }} confirm="¿Bloquear el acceso de este usuario? Se cerrarán sus sesiones.">Bloquear</ActionButton>}
          {u.status !== "DISABLED" && <ActionButton action={userStatusAction} fields={{ id, status: "DISABLED" }} variant="ghost" confirm="¿Desactivar este usuario? Su historial se conserva.">Desactivar</ActionButton>}
          {u.sessions.length > 0 && <ActionButton action={revokeSessionsAction} fields={{ id }} variant="ghost">Cerrar sesiones</ActionButton>}
        </>)} />
      <div className="grid gap-5 xl:grid-cols-[1fr_380px]">
        <div className="space-y-5">
          <Panel title="Datos y acceso">
            <ActionForm action={updateUserAction} className="grid gap-3 sm:grid-cols-2">
              <input type="hidden" name="id" value={id} />
              <UserFields isNew={false} roles={roles} branches={branches} v={{ name: u.name, email: u.email, roleIds: u.roles.map((r) => r.roleId), branchIds: u.branches.map((b) => b.branchId), allBranches: u.allBranches }} />
              <div className="sm:col-span-2"><SubmitButton>Guardar cambios</SubmitButton></div>
            </ActionForm>
          </Panel>
          {can(ctx, "roles.manage") && (
            <Panel title="Permisos individuales" bodyClassName="p-0">
              <p className="px-4 pt-3 text-[12.5px] text-muted">Por defecto el usuario hereda los permisos de sus roles. Ajusta aquí solo las excepciones.</p>
              {permissionGroups().map((g) => (
                <div key={g.group} className="border-t border-steel-100 px-4 py-3 first:border-0">
                  <p className="mb-1 text-[12.5px] font-semibold text-muted">{g.label}</p>
                  <ul className="space-y-1">{g.items.map((p) => {
                    const o = overrides.get(p.key);
                    const has = effective?.permissions.has(p.key) ?? false;
                    return (
                      <li key={p.key} className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
                        <span className={has ? "" : "text-muted"}>{has ? "✓ " : ""}{p.label}{o !== undefined && <Badge tone={o ? "blue" : "red"}>{o ? "Concedido aquí" : "Revocado aquí"}</Badge>}</span>
                        <span className="flex gap-1">
                          {o !== undefined && <ActionButton action={permissionOverrideAction} fields={{ userId: id, key: p.key, mode: "inherit" }} size="sm" variant="ghost">Heredar</ActionButton>}
                          {o !== true && !has && <ActionButton action={permissionOverrideAction} fields={{ userId: id, key: p.key, mode: "grant" }} size="sm" variant="ghost">Conceder</ActionButton>}
                          {o !== false && has && <ActionButton action={permissionOverrideAction} fields={{ userId: id, key: p.key, mode: "revoke" }} size="sm" variant="ghost">Revocar</ActionButton>}
                        </span>
                      </li>
                    );
                  })}</ul>
                </div>
              ))}
            </Panel>
          )}
        </div>
        <aside className="space-y-5">
          <Panel title="Intentos de acceso recientes">
            {attempts.length === 0 ? <p className="text-[13px] text-muted">Sin intentos registrados.</p> : (
              <ul className="space-y-1 text-[12.5px]">{attempts.map((a) => <li key={a.id} className="flex justify-between gap-2"><span>{dateTime(a.createdAt)}, IP {a.ip ?? "—"}</span><span className={a.success ? "text-ok" : "text-signal"}>{a.success ? "Correcto" : a.reason ?? "Fallido"}</span></li>)}</ul>
            )}
          </Panel>
          <Panel title="Actividad reciente">
            <ul className="space-y-1 text-[12.5px]">{log.map((l) => <li key={l.id}><span className="text-muted">{dateTime(l.createdAt)}</span> {l.action} {l.entity}{l.summary ? `: ${l.summary}` : ""}</li>)}</ul>
          </Panel>
        </aside>
      </div>
    </>
  );
}
export default erpPage(UserPage);
