import Link from "next/link";
import { erpPage } from "@/components/ui/page";
import { requirePage } from "@/server/auth/next";
import { db } from "@/server/db";
import { Badge, PageHeader } from "@/components/ui/kit";
import { ALL_PERMISSIONS } from "@/server/rbac/catalog";

export const metadata = { title: "Roles y permisos" };

async function RolesPage() {
  await requirePage("roles.manage");
  const roles = await db.role.findMany({ orderBy: { name: "asc" }, include: { _count: { select: { permissions: true, users: true } } } });
  return (
    <>
      <PageHeader title="Roles y permisos" description="Cada usuario recibe la unión de los permisos de sus roles, más los ajustes individuales. Nadie puede otorgar permisos que no tiene."
        actions={<Link href="/app/admin/roles/nuevo" className="btn btn-primary">Nuevo rol</Link>} />
      <div className="panel overflow-x-auto"><table className="table">
        <thead><tr><th>Rol</th><th>Descripción</th><th className="num">Permisos</th><th className="num">Usuarios</th></tr></thead>
        <tbody>{roles.map((r) => (
          <tr key={r.id}>
            <td><Link className="link font-semibold" href={`/app/admin/roles/${r.id}`}>{r.name}</Link>{r.isSystem && <> <Badge tone="neutral">Del sistema</Badge></>}</td>
            <td className="text-[13px]">{r.description}</td>
            <td className="num">{r.key === "superadmin" ? "Todos" : `${r._count.permissions} de ${ALL_PERMISSIONS.length}`}</td>
            <td className="num">{r._count.users}</td>
          </tr>
        ))}</tbody>
      </table></div>
    </>
  );
}
export default erpPage(RolesPage);
