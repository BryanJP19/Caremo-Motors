import type { DbOrTx } from "./db";
import type { Ctx } from "./rbac/guard";

/**
 * Sucursal por defecto para registros que no la reciben de otro dato (caja, vehículo, cliente).
 * Un usuario con acceso a todas las sucursales no tiene lista propia: se usa la sucursal más antigua.
 */
export async function homeBranchId(dbx: DbOrTx, ctx: Ctx): Promise<string> {
  if (ctx.branchIds[0]) return ctx.branchIds[0];
  const b = await dbx.branch.findFirst({ where: { active: true }, orderBy: { createdAt: "asc" }, select: { id: true } });
  if (!b) throw new Error("No hay sucursales activas configuradas.");
  return b.id;
}
