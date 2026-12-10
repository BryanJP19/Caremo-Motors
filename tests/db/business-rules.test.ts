import { describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { createSale, recordPayment, cancelSale } from "@/server/modules/sales/service";
import { reserveVehicle } from "@/server/modules/sales/reservations";
import { createLead, listLeads } from "@/server/modules/crm/service";
import { createUser } from "@/server/modules/admin/service";
import { addVehicleCost, getVehicle } from "@/server/modules/inventory/vehicles";
import { adminCtx, availableVehicle, customer, mainBranch, userWithRole } from "./helpers";

describe("inventario y ventas", () => {
  it("un vehículo no se vende dos veces aunque lleguen dos ventas al mismo tiempo", async () => {
    const ctx = await adminCtx();
    const v = await availableVehicle();
    const [c1, c2] = await Promise.all([customer("Uno"), customer("Dos")]);
    const results = await Promise.allSettled([
      createSale(ctx, { vehicleId: v.id, customerId: c1.id, price: 1_000_000, discount: 0 }),
      createSale(ctx, { vehicleId: v.id, customerId: c2.id, price: 1_000_000, discount: 0 }),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await db.sale.count({ where: { vehicleId: v.id, status: { not: "CANCELLED" } } })).toBe(1);
    expect((await db.vehicle.findUniqueOrThrow({ where: { id: v.id } })).status).toBe("SOLD");
  });

  it("dos reservas simultáneas: solo una gana", async () => {
    const ctx = await adminCtx();
    const v = await availableVehicle();
    const [c1, c2] = await Promise.all([customer("Tres"), customer("Cuatro")]);
    const results = await Promise.allSettled([
      reserveVehicle(ctx, { vehicleId: v.id, customerId: c1.id }),
      reserveVehicle(ctx, { vehicleId: v.id, customerId: c2.id }),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await db.vehicleReservation.count({ where: { vehicleId: v.id, status: "ACTIVE" } })).toBe(1);
  });

  it("no acepta cobros mayores al saldo y anular la venta libera el vehículo", async () => {
    const ctx = await adminCtx();
    const v = await availableVehicle(undefined, 500_000);
    const c = await customer("Cinco");
    const sale = await createSale(ctx, { vehicleId: v.id, customerId: c.id, price: 500_000, discount: 0 });
    await expect(recordPayment(ctx, { saleId: sale.id, amount: 500_000.01, method: "TRANSFER", isDownPayment: false })).rejects.toThrow();
    await cancelSale(ctx, sale.id, "Prueba de anulación");
    expect((await db.vehicle.findUniqueOrThrow({ where: { id: v.id } })).status).toBe("AVAILABLE");
    // Sin borrado físico: la venta sigue existiendo, anulada.
    expect((await db.sale.findUniqueOrThrow({ where: { id: sale.id } })).status).toBe("CANCELLED");
  });
});

describe("control de acceso", () => {
  it("un vendedor no ve los costos del vehículo", async () => {
    const branch = await mainBranch();
    const seller = await userWithRole("seller", [branch.id]);
    const v = await availableVehicle(branch.id);
    await addVehicleCost(await adminCtx(), { vehicleId: v.id, category: "ACQUISITION", description: "Compra", amount: 700_000 });
    const asAdmin = await getVehicle(await adminCtx(), v.id);
    expect(asAdmin.costs).toHaveLength(1);
    const detail = await getVehicle(seller, v.id);
    expect(detail.costs).toHaveLength(0);
    expect(detail.totalCost).toBeNull();
    expect(detail.minPrice).toBeNull();
    expect(detail.expectedMargin).toBeNull();
  });

  it("un vendedor solo ve sus prospectos", async () => {
    const branch = await mainBranch();
    const [a, b] = await Promise.all([userWithRole("seller", [branch.id]), userWithRole("seller", [branch.id])]);
    const admin = await adminCtx();
    await createLead(admin, { fullName: "Prospecto de A", phone: "8095550001", source: "CALL", assignedToId: a.userId });
    await createLead(admin, { fullName: "Prospecto de B", phone: "8095550002", source: "CALL", assignedToId: b.userId });
    const seen = await listLeads(a, {});
    const names = seen.rows.map((l: { fullName: string }) => l.fullName);
    expect(names).toContain("Prospecto de A");
    expect(names).not.toContain("Prospecto de B");
  });

  it("nadie puede asignar un rol con más permisos de los que tiene", async () => {
    const branch = await mainBranch();
    const admin = await userWithRole("admin", [branch.id]);
    const superRole = await db.role.findUniqueOrThrow({ where: { key: "superadmin" } });
    await expect(createUser(admin, { name: "Escalada", email: "escalada@test.caremo.local", password: "Escalada2026X", roleIds: [superRole.id], branchIds: [branch.id], allBranches: false }))
      .rejects.toThrow(/permisos que tú no tienes/);
  });

  it("un usuario de otra sucursal no puede vender un vehículo ajeno", async () => {
    const other = await db.branch.create({ data: { code: `T-${Date.now()}`, name: "Sucursal de prueba" } });
    const seller = await userWithRole("seller", [other.id]);
    const v = await availableVehicle();
    const c = await customer("Seis");
    await expect(createSale(seller, { vehicleId: v.id, customerId: c.id, price: 1_000_000, discount: 0 })).rejects.toThrow();
  });
});
