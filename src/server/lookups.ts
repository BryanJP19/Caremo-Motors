import "server-only";
import { db } from "./db";
import { branchScope, type Ctx } from "./rbac/guard";
import { customerScope } from "./modules/crm/service";
import type { SupplierType, VehicleStatus } from "@/generated/prisma/client";

/** Listas para selectores, siempre limitadas al alcance de sucursal del usuario. */

export async function myBranches(ctx: Ctx) {
  return db.branch.findMany({
    where: { active: true, ...(ctx.allBranches ? {} : { id: { in: ctx.branchIds } }) },
    orderBy: { name: "asc" },
    select: { id: true, name: true, code: true },
  });
}

export async function allActiveBranches() {
  return db.branch.findMany({ where: { active: true }, orderBy: { name: "asc" }, select: { id: true, name: true, code: true } });
}

export async function customerOptions(ctx: Ctx) {
  const rows = await db.customer.findMany({
    where: { ...customerScope(ctx), archivedAt: null },
    orderBy: [{ firstName: "asc" }, { lastName: "asc" }],
    take: 500,
    select: { id: true, firstName: true, lastName: true, companyName: true, phone: true },
  });
  return rows.map((c) => ({ value: c.id, label: `${c.companyName || `${c.firstName} ${c.lastName ?? ""}`.trim()}${c.phone ? ` (${c.phone})` : ""}` }));
}

export async function supplierOptions(type?: SupplierType[]) {
  const rows = await db.supplier.findMany({
    where: { active: true, ...(type ? { type: { in: type } } : {}) },
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });
  return rows.map((s) => ({ value: s.id, label: s.name }));
}

export async function vehicleOptions(ctx: Ctx, statuses?: VehicleStatus[]) {
  const rows = await db.vehicle.findMany({
    where: { ...branchScope(ctx), ...(statuses ? { status: { in: statuses } } : {}) },
    orderBy: { createdAt: "desc" },
    take: 500,
    select: { id: true, code: true, year: true, listPrice: true, brand: { select: { name: true } }, model: { select: { name: true } } },
  });
  return rows.map((v) => ({ value: v.id, label: `${v.code}: ${v.brand.name} ${v.model.name} ${v.year}`, price: Number(v.listPrice) }));
}

export async function brandNames() {
  const rows = await db.vehicleBrand.findMany({ orderBy: { name: "asc" }, select: { name: true, models: { select: { name: true }, orderBy: { name: "asc" } } } });
  return rows;
}

export async function userOptions(permission?: string) {
  const users = await db.user.findMany({
    where: { status: "ACTIVE" },
    orderBy: { name: "asc" },
    select: { id: true, name: true, roles: { select: { role: { select: { permissions: { select: { permissionKey: true } } } } } } },
  });
  return users
    .filter((u) => !permission || u.roles.some((r) => r.role.permissions.some((p) => p.permissionKey === permission)))
    .map((u) => ({ value: u.id, label: u.name }));
}
