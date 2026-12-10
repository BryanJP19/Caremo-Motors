import { notFound } from "next/navigation";
import { erpPage } from "@/components/ui/page";
import { requirePage } from "@/server/auth/next";
import { db } from "@/server/db";
import { PageHeader, Panel } from "@/components/ui/kit";
import { ActionForm, Field, SubmitButton } from "@/components/ui/form";
import { permissionGroups } from "../../permission-groups";
import { saveRoleAction } from "../actions";

export const metadata = { title: "Rol" };

async function RolePage(props: { params: Promise<{ id: string }> }) {
  const ctx = await requirePage("roles.manage");
  const { id } = await props.params;
  const isNew = id === "nuevo";
  const role = isNew ? null : await db.role.findUnique({ where: { id }, include: { permissions: true, users: { include: { user: { select: { name: true } } } } } });
  if (!isNew && !role) notFound();
  const locked = role?.key === "superadmin";
  const granted = new Set(role?.permissions.map((p) => p.permissionKey));
  return (
    <>
      <PageHeader title={role?.name ?? "Nuevo rol"} back={{ href: "/app/admin/roles", label: "Roles" }}
        description={role && `${role.users.length} usuario(s): ${role.users.map((u) => u.user.name).join(", ") || "ninguno"}`} />
      {locked ? <Panel><p className="text-[13.5px]">El rol Superadministrador tiene siempre todos los permisos y no se puede editar.</p></Panel> : (
        <ActionForm action={saveRoleAction} className="space-y-5">
          {role && <input type="hidden" name="id" value={role.id} />}
          <Panel title="Datos del rol"><div className="grid gap-3 sm:grid-cols-2"><Field name="name" label="Nombre" defaultValue={role?.name} required /><Field name="description" label="Descripción" defaultValue={role?.description ?? ""} /></div></Panel>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{permissionGroups().map((g) => (
            <Panel key={g.group} title={g.label}>
              <ul className="space-y-1.5">{g.items.map((p) => {
                const mine = ctx.permissions.has(p.key);
                return (
                  <li key={p.key}><label className={`flex items-start gap-2 text-[13px] ${mine ? "" : "text-muted"}`}>
                    <input type="checkbox" name="permissions[]" value={p.key} defaultChecked={granted.has(p.key)} disabled={!mine && !granted.has(p.key)} className="mt-0.5 size-4 accent-brand" />
                    <span>{p.label}{!mine && <span className="block text-[11.5px]">No lo tienes, no puedes otorgarlo</span>}</span>
                  </label></li>
                );
              })}</ul>
            </Panel>
          ))}</div>
          <SubmitButton>{isNew ? "Crear rol" : "Guardar rol"}</SubmitButton>
        </ActionForm>
      )}
    </>
  );
}
export default erpPage(RolePage);
