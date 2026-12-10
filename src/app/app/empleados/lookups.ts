import "server-only";
import { db } from "@/server/db";
import type { Ctx } from "@/server/rbac/guard";
import { myBranches } from "@/server/lookups";

export async function employeeLookups(ctx: Ctx) {
  const [branches, departments, users] = await Promise.all([
    myBranches(ctx),
    db.department.findMany({ orderBy: { name: "asc" } }),
    db.user.findMany({ where: { status: "ACTIVE" }, orderBy: { name: "asc" }, select: { id: true, name: true, email: true } }),
  ]);
  return {
    branches: branches.map((b) => ({ value: b.id, label: b.name })),
    departments: departments.map((d) => ({ value: d.id, label: d.name })),
    users: users.map((u) => ({ value: u.id, label: `${u.name} (${u.email})` })),
  };
}
