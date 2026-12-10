import { erpPage } from "@/components/ui/page";
import { requirePage } from "@/server/auth/next";
import { db } from "@/server/db";
import { PageHeader, Panel } from "@/components/ui/kit";
import { ActionForm, SubmitButton } from "@/components/ui/form";
import { UserFields } from "../user-fields";
import { createUserAction } from "../actions";

export const metadata = { title: "Nuevo usuario" };

async function NewUserPage() {
  await requirePage("users.manage");
  const [roles, branches] = await Promise.all([db.role.findMany({ orderBy: { name: "asc" } }), db.branch.findMany({ where: { active: true }, orderBy: { name: "asc" } })]);
  return (
    <>
      <PageHeader title="Nuevo usuario" back={{ href: "/app/admin/usuarios", label: "Usuarios" }} />
      <Panel className="max-w-3xl">
        <ActionForm action={createUserAction} className="grid gap-3 sm:grid-cols-2">
          <UserFields isNew roles={roles} branches={branches} />
          <div className="sm:col-span-2"><SubmitButton>Crear usuario</SubmitButton></div>
        </ActionForm>
      </Panel>
    </>
  );
}
export default erpPage(NewUserPage);
