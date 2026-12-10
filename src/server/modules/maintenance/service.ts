import { z } from "zod";
import { db } from "../../db";
import { audit } from "../../audit";
import { assertBranch, assertCan, branchScope, type Ctx } from "../../rbac/guard";
import { invalid, notFound } from "../../errors";
import { nextNumber } from "../../sequences";
import { fromCents, sumCents, toCents } from "@/lib/money";
import { addVehicleCostTx } from "../inventory/vehicles";
import type { CostCategory } from "@/generated/prisma/client";

export const maintenanceSchema = z.object({
  vehicleId: z.string().min(1, "Selecciona el vehículo."),
  type: z.enum(["PREPARATION", "INSPECTION", "REPAIR", "PREVENTIVE"]),
  supplierId: z.string().optional(),
  responsibleId: z.string().optional(),
  description: z.string().min(3, "Describe el trabajo.").max(2000),
  scheduledAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

export async function createMaintenanceOrder(ctx: Ctx, input: z.infer<typeof maintenanceSchema>) {
  assertCan(ctx, "maintenance.manage");
  const v = await db.vehicle.findUnique({ where: { id: input.vehicleId } });
  if (!v) throw notFound("Vehículo");
  assertBranch(ctx, v.branchId);
  return db.$transaction(async (tx) => {
    const number = await nextNumber(tx, "MAINTENANCE");
    const o = await tx.maintenanceOrder.create({
      data: { number, vehicleId: v.id, branchId: v.branchId, type: input.type, supplierId: input.supplierId, responsibleId: input.responsibleId ?? ctx.userId, description: input.description, scheduledAt: input.scheduledAt ? new Date(`${input.scheduledAt}T08:00:00-04:00`) : null, createdById: ctx.userId },
    });
    await audit(tx, ctx, { action: "create", entity: "maintenance_order", entityId: o.id, branchId: v.branchId, summary: `${number} · ${v.code}` });
    return o;
  });
}

export const itemSchema = z.object({
  orderId: z.string().min(1),
  kind: z.enum(["PART", "LABOR", "SERVICE"]),
  description: z.string().min(1, "Describe el concepto.").max(200),
  quantity: z.coerce.number().positive().max(10_000).default(1),
  unitCost: z.coerce.number().min(0),
});

export async function addMaintenanceItem(ctx: Ctx, input: z.infer<typeof itemSchema>) {
  assertCan(ctx, "maintenance.manage");
  const o = await db.maintenanceOrder.findUnique({ where: { id: input.orderId } });
  if (!o) throw notFound("Orden");
  assertBranch(ctx, o.branchId);
  if (["COMPLETED", "CANCELLED"].includes(o.status)) throw invalid("La orden está cerrada.");
  await db.$transaction(async (tx) => {
    await tx.maintenanceItem.create({ data: { orderId: o.id, kind: input.kind, description: input.description, quantity: input.quantity.toFixed(2), unitCost: fromCents(toCents(input.unitCost)) } });
    const items = await tx.maintenanceItem.findMany({ where: { orderId: o.id } });
    await tx.maintenanceOrder.update({ where: { id: o.id }, data: { totalCost: fromCents(items.reduce((a, i) => a + Math.round(Number(i.quantity) * toCents(i.unitCost)), 0)) } });
  });
}

export async function startMaintenance(ctx: Ctx, id: string) {
  assertCan(ctx, "maintenance.manage");
  const o = await db.maintenanceOrder.findUnique({ where: { id } });
  if (!o) throw notFound("Orden");
  assertBranch(ctx, o.branchId);
  if (o.status !== "OPEN") throw invalid("La orden ya fue iniciada o cerrada.");
  await db.maintenanceOrder.update({ where: { id }, data: { status: "IN_PROGRESS", startedAt: new Date() } });
}

/**
 * Completa la orden: el costo total pasa al expediente del vehículo (reparación o preparación)
 * y, si la hizo un taller externo, se genera la cuenta por pagar.
 */
export async function completeMaintenance(ctx: Ctx, id: string, opts: { createPayable?: boolean } = {}) {
  assertCan(ctx, "maintenance.manage");
  await db.$transaction(async (tx) => {
    const o = await tx.maintenanceOrder.findUnique({ where: { id }, include: { items: true, vehicle: true, supplier: true } });
    if (!o) throw notFound("Orden");
    assertBranch(ctx, o.branchId);
    if (["COMPLETED", "CANCELLED"].includes(o.status)) throw invalid("La orden ya está cerrada.");
    const total = o.items.reduce((a, i) => a + Math.round(Number(i.quantity) * toCents(i.unitCost)), 0);
    await tx.maintenanceOrder.update({ where: { id }, data: { status: "COMPLETED", completedAt: new Date(), totalCost: fromCents(total), startedAt: o.startedAt ?? new Date() } });
    if (total > 0 && !["SOLD", "DELIVERED"].includes(o.vehicle.status)) {
      const category: CostCategory = o.type === "PREPARATION" ? "PREPARATION" : "REPAIR";
      await addVehicleCostTx(tx, ctx, { vehicleId: o.vehicleId, category, description: `${o.number}: ${o.description.slice(0, 120)}`, amount: fromCents(total), supplierId: o.supplierId ?? undefined, maintenanceOrderId: o.id });
    }
    if (total > 0 && o.supplierId && opts.createPayable !== false) {
      await tx.accountPayable.create({ data: { supplierId: o.supplierId, maintenanceOrderId: o.id, description: `Orden ${o.number} (${o.supplier?.name})`, amount: fromCents(total), balance: fromCents(total), dueDate: new Date(Date.now() + 15 * 86_400_000) } });
    }
    await audit(tx, ctx, { action: "complete", entity: "maintenance_order", entityId: id, branchId: o.branchId, summary: `${o.number}: ${fromCents(total)}` });
  });
}

export async function cancelMaintenance(ctx: Ctx, id: string) {
  assertCan(ctx, "maintenance.manage");
  const o = await db.maintenanceOrder.findUnique({ where: { id } });
  if (!o) throw notFound("Orden");
  assertBranch(ctx, o.branchId);
  if (o.status === "COMPLETED") throw invalid("Una orden completada no se cancela: su costo ya está en el vehículo.");
  await db.maintenanceOrder.update({ where: { id }, data: { status: "CANCELLED" } });
  await audit(db, ctx, { action: "cancel", entity: "maintenance_order", entityId: id, branchId: o.branchId });
}

export async function listMaintenance(ctx: Ctx, status?: string) {
  assertCan(ctx, "maintenance.read");
  return db.maintenanceOrder.findMany({
    where: { ...branchScope(ctx), ...(status ? { status: status as never } : { status: { in: ["OPEN", "IN_PROGRESS"] } }) },
    orderBy: { createdAt: "desc" },
    take: 200,
    include: { vehicle: { select: { id: true, code: true, year: true, brand: { select: { name: true } }, model: { select: { name: true } } } }, supplier: { select: { name: true } } },
  });
}

export async function getMaintenance(ctx: Ctx, id: string) {
  assertCan(ctx, "maintenance.read");
  const o = await db.maintenanceOrder.findUnique({ where: { id }, include: { items: true, vehicle: { include: { brand: true, model: true } }, supplier: true, branch: true } });
  if (!o) throw notFound("Orden");
  assertBranch(ctx, o.branchId);
  const responsible = o.responsibleId ? await db.user.findUnique({ where: { id: o.responsibleId }, select: { name: true } }) : null;
  return { ...o, responsible, itemsTotal: fromCents(sumCents(o.items.map((i) => fromCents(Math.round(Number(i.quantity) * toCents(i.unitCost)))))) };
}
