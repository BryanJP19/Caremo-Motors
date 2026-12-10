import { forbidden } from "../errors";
import type { PermissionKey } from "./catalog";

/** Contexto de seguridad de quien ejecuta una operación. Lo reciben todos los servicios. */
export type Ctx = {
  userId: string;
  name: string;
  email: string;
  roles: string[];
  permissions: ReadonlySet<string>;
  allBranches: boolean;
  branchIds: string[];
  ip?: string | null;
};

export function can(ctx: Ctx, perm: PermissionKey) {
  return ctx.permissions.has(perm);
}

export function canAny(ctx: Ctx, ...perms: PermissionKey[]) {
  return perms.some((p) => ctx.permissions.has(p));
}

export function assertCan(ctx: Ctx, ...perms: PermissionKey[]) {
  if (!perms.every((p) => ctx.permissions.has(p))) throw forbidden();
}

export function assertCanAny(ctx: Ctx, ...perms: PermissionKey[]) {
  if (!canAny(ctx, ...perms)) throw forbidden();
}

/** Filtro Prisma por sucursal: vacío si el usuario ve todas. */
export function branchScope(ctx: Ctx, field = "branchId"): Record<string, unknown> {
  if (ctx.allBranches) return {};
  return { [field]: { in: ctx.branchIds } };
}

export function assertBranch(ctx: Ctx, branchId: string | null | undefined) {
  if (ctx.allBranches || !branchId) return;
  if (!ctx.branchIds.includes(branchId)) throw forbidden("No tienes acceso a esta sucursal.");
}

/**
 * Filtro "propios vs todos" para entidades con dueño.
 * Devuelve null si el usuario no tiene ninguno de los dos permisos.
 */
export function ownershipScope(
  ctx: Ctx,
  allPerm: PermissionKey,
  ownPerm: PermissionKey,
  ownerField: string,
): Record<string, unknown> | null {
  if (can(ctx, allPerm)) return {};
  if (can(ctx, ownPerm)) return { [ownerField]: ctx.userId };
  return null;
}

export function requireScope(scope: Record<string, unknown> | null) {
  if (scope === null) throw forbidden();
  return scope;
}
