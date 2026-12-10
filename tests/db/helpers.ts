import { randomBytes } from "node:crypto";
import { db } from "@/server/db";

import { createVehicle } from "@/server/modules/inventory/vehicles";
import { createCustomer } from "@/server/modules/crm/service";
import { buildCtx, hashPassword } from "@/server/auth/service";

export const uid = () => randomBytes(4).toString("hex");

export async function adminCtx() {
  const u = await db.user.findUniqueOrThrow({ where: { email: "admin@test.caremo.local" } });
  return (await buildCtx(u.id))!;
}

export async function mainBranch() {
  return db.branch.findFirstOrThrow({ orderBy: { createdAt: "asc" } });
}

/** Usuario con un rol del sistema, limitado a las sucursales indicadas. */
export async function userWithRole(roleKey: string, branchIds: string[]) {
  const role = await db.role.findUniqueOrThrow({ where: { key: roleKey } });
  const u = await db.user.create({
    data: {
      name: `${roleKey} ${uid()}`, email: `${roleKey}-${uid()}@test.caremo.local`, passwordHash: await hashPassword("Prueba2026Segura"),
      roles: { create: { roleId: role.id } }, branches: { create: branchIds.map((branchId) => ({ branchId })) },
    },
  });
  return (await buildCtx(u.id))!;
}

export async function availableVehicle(branchId?: string, price = 1_000_000) {
  const ctx = await adminCtx();
  return createVehicle(ctx, {
    vin: `TEST${uid()}${uid()}`.toUpperCase().slice(0, 17), brandName: "Toyota", modelName: "Corolla", year: 2021, bodyType: "SEDAN",
    mileage: 1000, fuel: "GASOLINE", transmission: "AUTOMATIC", condition: "USED", branchId: branchId ?? (await mainBranch()).id,
    listPrice: price, status: "AVAILABLE", published: false, featured: false,
  });
}

export async function customer(name = "Cliente") {
  const ctx = await adminCtx();
  return createCustomer(ctx, { type: "PERSON", firstName: name, lastName: uid(), phone: `809${Math.floor(1_000_000 + Math.random() * 8_999_999)}`, marketingConsent: false });
}
