import Link from "next/link";
import { erpPage } from "@/components/ui/page";
import { requirePage } from "@/server/auth/next";
import { db } from "@/server/db";
import { Badge, PageHeader } from "@/components/ui/kit";
import { dateTime } from "@/lib/format";

export const metadata = { title: "Usuarios" };

const STATUS: Record<string, [string, "green" | "amber" | "neutral"]> = { ACTIVE: ["Activo", "green"], LOCKED: ["Bloqueado", "amber"], DISABLED: ["Desactivado", "neutral"] };

async function UsersPage() {
  await requirePage("users.manage");
  const users = await db.user.findMany({ orderBy: [{ status: "asc" }, { name: "asc" }], include: { roles: { include: { role: { select: { name: true } } } }, branches: { include: { branch: { select: { name: true } } } } } });
  return (
    <>
      <PageHeader title="Usuarios" description="Cuentas de acceso al ERP. Los usuarios nunca se eliminan: se desactivan para conservar su historial." actions={<Link href="/app/admin/usuarios/nuevo" className="btn btn-primary">Nuevo usuario</Link>} />
      <div className="panel overflow-x-auto"><table className="table">
        <thead><tr><th>Usuario</th><th>Roles</th><th>Sucursales</th><th>Último acceso</th><th>Estado</th></tr></thead>
        <tbody>{users.map((u) => {
          const locked = u.lockedUntil && u.lockedUntil > new Date();
          const [label, tone] = locked ? ["Bloqueo temporal", "amber" as const] : STATUS[u.status];
          return (
            <tr key={u.id}>
              <td><Link className="link font-semibold" href={`/app/admin/usuarios/${u.id}`}>{u.name}</Link><div className="text-[12px] text-muted">{u.email}</div></td>
              <td>{u.roles.map((r) => r.role.name).join(", ")}</td>
              <td>{u.allBranches ? "Todas" : u.branches.map((b) => b.branch.name).join(", ") || "—"}</td>
              <td>{dateTime(u.lastLoginAt)}</td>
              <td><Badge tone={tone}>{label}</Badge></td>
            </tr>
          );
        })}</tbody>
      </table></div>
    </>
  );
}
export default erpPage(UsersPage);
