import { z } from "zod";
import { db } from "../../db";
import { audit } from "../../audit";
import { assertBranch, assertCan, branchScope, can, type Ctx } from "../../rbac/guard";
import { conflict, invalid, notFound } from "../../errors";
import { nextNumber } from "../../sequences";
import { fromCents, sumCents, toCents } from "@/lib/money";
import { addVehicleCostTx, assertVinAvailable, createVehicleTx, normalizeVin, resolveBrandModel } from "../inventory/vehicles";
import { emit } from "../../automation/engine";
import { notifyPermission } from "../../notifications";
import type { Prisma } from "@/generated/prisma/client";

// ── Proveedores ──────────────────────────────────────────────
export const supplierSchema = z.object({
  type: z.enum(["DEALER", "AUCTION", "INDIVIDUAL", "IMPORTER", "WORKSHOP", "PARTS", "SERVICES", "OTHER"]),
  name: z.string().min(2, "Indica el nombre.").max(150),
  taxId: z.string().max(20).regex(/^[\d-]+$/, "Solo números y guiones.").optional(),
  email: z.email("Correo no válido.").optional(),
  phone: z.string().max(30).optional(),
  address: z.string().max(300).optional(),
  country: z.string().max(2).optional(),
  services: z.string().max(300).optional(),
  rating: z.coerce.number().int().min(1).max(5).optional(),
  notes: z.string().max(2000).optional(),
});

export async function createSupplier(ctx: Ctx, input: z.infer<typeof supplierSchema>) {
  assertCan(ctx, "suppliers.manage");
  const s = await db.supplier.create({ data: { ...input, taxId: input.taxId?.replace(/\D/g, "") || null } });
  await audit(db, ctx, { action: "create", entity: "supplier", entityId: s.id, after: s });
  return s;
}

export async function updateSupplier(ctx: Ctx, id: string, input: z.infer<typeof supplierSchema> & { active?: boolean }) {
  assertCan(ctx, "suppliers.manage");
  const before = await db.supplier.findUnique({ where: { id } });
  if (!before) throw notFound("Proveedor");
  const after = await db.supplier.update({ where: { id }, data: { ...input, taxId: input.taxId?.replace(/\D/g, "") || null } });
  await audit(db, ctx, { action: "update", entity: "supplier", entityId: id, before, after });
  return after;
}

export async function addSupplierContact(ctx: Ctx, supplierId: string, c: { name: string; role?: string; phone?: string; email?: string }) {
  assertCan(ctx, "suppliers.manage");
  return db.supplierContact.create({ data: { supplierId, ...c } });
}

export async function listSuppliers(ctx: Ctx, q?: string) {
  assertCan(ctx, "suppliers.read");
  const rows = await db.supplier.findMany({
    where: q ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { taxId: { contains: q } }] } : {},
    orderBy: { name: "asc" },
    include: { _count: { select: { purchases: true } }, payables: { where: { status: { in: ["OPEN", "PARTIAL"] } }, select: { balance: true } } },
  });
  return rows.map((s) => ({ ...s, openBalance: fromCents(sumCents(s.payables.map((p) => p.balance))) }));
}

export async function getSupplier(ctx: Ctx, id: string) {
  assertCan(ctx, "suppliers.read");
  const s = await db.supplier.findUnique({
    where: { id },
    include: {
      contacts: true,
      purchases: { orderBy: { createdAt: "desc" }, include: { brand: true, model: true } },
      payables: { orderBy: { createdAt: "desc" }, include: { payments: true } },
      expenses: { orderBy: { date: "desc" }, take: 20, include: { category: true } },
      maintenance: { orderBy: { createdAt: "desc" }, take: 20, include: { vehicle: { select: { code: true } } } },
    },
  });
  if (!s) throw notFound("Proveedor");
  return s;
}

// ── Adquisiciones ────────────────────────────────────────────
export const purchaseSchema = z.object({
  supplierId: z.string().min(1, "Selecciona el proveedor."),
  branchId: z.string().min(1, "Selecciona la sucursal."),
  brandName: z.string().min(1, "Indica la marca.").max(60),
  modelName: z.string().min(1, "Indica el modelo.").max(60),
  year: z.coerce.number().int().min(1950).max(new Date().getFullYear() + 2),
  vin: z.string().min(5, "VIN o chasis demasiado corto.").max(30).transform(normalizeVin),
  version: z.string().max(80).optional(),
  mileage: z.coerce.number().int().min(0).optional(),
  colorExt: z.string().max(40).optional(),
  condition: z.enum(["NEW", "USED", "CERTIFIED"]).default("USED"),
  askingPrice: z.coerce.number().min(0).optional(),
  offeredPrice: z.coerce.number().min(0).optional(),
  agreedPrice: z.coerce.number().positive("Indica el precio acordado."),
  evaluation: z.string().max(4000).optional(),
});

async function assertVinFree(vin: string, exceptPurchaseId?: string) {
  await assertVinAvailable(db, vin);
  const other = await db.purchase.findFirst({ where: { vin, status: { notIn: ["REJECTED", "CANCELLED"] }, ...(exceptPurchaseId ? { id: { not: exceptPurchaseId } } : {}) } });
  if (other) throw conflict(`Ya existe una adquisición en curso para ese VIN (${other.number}).`);
}

export async function createPurchase(ctx: Ctx, input: z.infer<typeof purchaseSchema>) {
  assertCan(ctx, "purchases.manage");
  assertBranch(ctx, input.branchId);
  await assertVinFree(input.vin);
  return db.$transaction(async (tx) => {
    const { brand, model } = await resolveBrandModel(tx, input.brandName, input.modelName);
    const number = await nextNumber(tx, "PURCHASE");
    const p = await tx.purchase.create({
      data: {
        number, supplierId: input.supplierId, branchId: input.branchId, brandId: brand.id, modelId: model.id, year: input.year,
        vin: input.vin, version: input.version, mileage: input.mileage, colorExt: input.colorExt, condition: input.condition,
        askingPrice: input.askingPrice !== undefined ? fromCents(toCents(input.askingPrice)) : null,
        offeredPrice: input.offeredPrice !== undefined ? fromCents(toCents(input.offeredPrice)) : null,
        agreedPrice: fromCents(toCents(input.agreedPrice)), evaluation: input.evaluation, requestedById: ctx.userId,
      },
    });
    await audit(tx, ctx, { action: "create", entity: "purchase", entityId: p.id, branchId: p.branchId, summary: number, after: p });
    return p;
  });
}

export const purchaseCostSchema = z.object({
  purchaseId: z.string().min(1),
  category: z.enum(["TRANSPORT", "CUSTOMS", "TAXES", "REPAIR", "PREPARATION", "OTHER"]),
  description: z.string().min(1, "Describe el costo.").max(200),
  amount: z.coerce.number().positive("Debe ser mayor que cero."),
});

export async function addPurchaseCost(ctx: Ctx, input: z.infer<typeof purchaseCostSchema>) {
  assertCan(ctx, "purchases.manage");
  return db.$transaction(async (tx) => {
    const p = await tx.purchase.findUnique({ where: { id: input.purchaseId } });
    if (!p) throw notFound("Adquisición");
    assertBranch(ctx, p.branchId);
    if (["REJECTED", "CANCELLED"].includes(p.status)) throw invalid("La adquisición está cerrada.");
    const cost = await tx.purchaseCost.create({ data: { purchaseId: p.id, category: input.category, description: input.description, amount: fromCents(toCents(input.amount)) } });
    // Si el vehículo ya existe, el costo pasa al expediente del vehículo.
    if (p.vehicleId) await addVehicleCostTx(tx, ctx, { vehicleId: p.vehicleId, category: input.category, description: input.description, amount: input.amount, supplierId: p.supplierId, purchaseCostId: cost.id });
    await audit(tx, ctx, { action: "add_cost", entity: "purchase", entityId: p.id, branchId: p.branchId, after: cost });
    return cost;
  });
}

export function purchaseTotalCents(p: { agreedPrice: Prisma.Decimal | string | number; costs: { amount: Prisma.Decimal | string | number }[] }) {
  return toCents(p.agreedPrice) + sumCents(p.costs.map((c) => c.amount));
}

/** Envía a aprobación; si no supera el límite configurado se aprueba directamente. */
export async function submitPurchase(ctx: Ctx, id: string) {
  assertCan(ctx, "purchases.manage");
  const p = await db.purchase.findUnique({ where: { id }, include: { costs: true, brand: true, model: true } });
  if (!p) throw notFound("Adquisición");
  assertBranch(ctx, p.branchId);
  if (p.status !== "DRAFT") throw invalid("Solo se pueden enviar adquisiciones en borrador.");
  const settings = await db.companySettings.findUniqueOrThrow({ where: { id: 1 } });
  const total = purchaseTotalCents(p);
  if (total > toCents(settings.purchaseApprovalLimit) && !can(ctx, "purchases.approve")) {
    await db.purchase.update({ where: { id }, data: { status: "PENDING_APPROVAL" } });
    await audit(db, ctx, { action: "submit", entity: "purchase", entityId: id, branchId: p.branchId, summary: `Requiere aprobación (${fromCents(total)})` });
    await notifyPermission(db, ["purchases.approve"], p.branchId, {
      category: "APPROVALS", priority: "HIGH",
      title: `Aprobar adquisición ${p.number}: ${p.brand.name} ${p.model.name} ${p.year}`,
      link: `/app/adquisiciones/${id}`,
    });
    await emit("PURCHASE_SUBMITTED", { entityType: "purchase", entityId: id, branchId: p.branchId, title: p.number, link: `/app/adquisiciones/${id}`, actorId: ctx.userId });
    return "PENDING_APPROVAL" as const;
  }
  await approvePurchase(ctx, id, true);
  return "APPROVED" as const;
}

/**
 * Aprueba la adquisición: genera el expediente del vehículo, traslada los costos
 * y registra la cuenta por pagar al proveedor. Todo en una transacción.
 */
export async function approvePurchase(ctx: Ctx, id: string, withinLimit = false) {
  if (!withinLimit) assertCan(ctx, "purchases.approve");
  else assertCan(ctx, "purchases.manage");
  const result = await db.$transaction(async (tx) => {
    const p = await tx.purchase.findUnique({ where: { id }, include: { costs: true, brand: true, model: true, supplier: true } });
    if (!p) throw notFound("Adquisición");
    assertBranch(ctx, p.branchId);
    const allowed = withinLimit ? ["DRAFT"] : ["PENDING_APPROVAL", "DRAFT"];
    if (!allowed.includes(p.status)) throw invalid("Esta adquisición no está pendiente de aprobación.");
    const upd = await tx.purchase.updateMany({ where: { id, status: p.status }, data: { status: "APPROVED", approvedById: ctx.userId, approvedAt: new Date() } });
    if (!upd.count) throw conflict("La adquisición cambió mientras tanto.");
    const vehicle = await createVehicleTx(tx, ctx, {
      vin: p.vin, brandName: p.brand.name, modelName: p.model.name, year: p.year, version: p.version ?? undefined, bodyType: "OTHER",
      mileage: p.mileage ?? 0, fuel: "GASOLINE", transmission: "AUTOMATIC", colorExt: p.colorExt ?? undefined, condition: p.condition,
      branchId: p.branchId, listPrice: 0, status: "ACQUIRED", published: false, featured: false, purchaseId: p.id,
    });
    await tx.purchase.update({ where: { id }, data: { vehicleId: vehicle.id } });
    await addVehicleCostTx(tx, ctx, { vehicleId: vehicle.id, category: "ACQUISITION", description: `Precio de compra (${p.number})`, amount: p.agreedPrice.toString(), supplierId: p.supplierId });
    for (const c of p.costs) {
      await addVehicleCostTx(tx, ctx, { vehicleId: vehicle.id, category: c.category, description: c.description, amount: c.amount.toString(), supplierId: p.supplierId, purchaseCostId: c.id });
    }
    await tx.accountPayable.create({
      data: { supplierId: p.supplierId, purchaseId: p.id, description: `Adquisición ${p.number}: ${p.brand.name} ${p.model.name} ${p.year}`, amount: p.agreedPrice, balance: p.agreedPrice, dueDate: new Date(Date.now() + 15 * 86_400_000) },
    });
    await audit(tx, ctx, { action: "approve", entity: "purchase", entityId: id, branchId: p.branchId, summary: `${p.number} → ${vehicle.code}` });
    return { purchase: p, vehicle };
  });
  await emit("PURCHASE_APPROVED", { entityType: "purchase", entityId: id, branchId: result.purchase.branchId, ownerId: result.purchase.requestedById, title: `${result.purchase.number} aprobada · vehículo ${result.vehicle.code}`, link: `/app/inventario/${result.vehicle.id}`, actorId: ctx.userId });
  return result.vehicle;
}

export async function rejectPurchase(ctx: Ctx, id: string, reason: string) {
  assertCan(ctx, "purchases.approve");
  if (!reason?.trim()) throw invalid("Indica el motivo del rechazo.");
  const p = await db.purchase.findUnique({ where: { id } });
  if (!p) throw notFound("Adquisición");
  assertBranch(ctx, p.branchId);
  if (p.status !== "PENDING_APPROVAL") throw invalid("Solo se pueden rechazar adquisiciones pendientes.");
  await db.purchase.update({ where: { id }, data: { status: "REJECTED", rejectionReason: reason, approvedById: ctx.userId, approvedAt: new Date() } });
  await audit(db, ctx, { action: "reject", entity: "purchase", entityId: id, branchId: p.branchId, summary: reason });
}

export async function cancelPurchase(ctx: Ctx, id: string, reason: string) {
  assertCan(ctx, "purchases.manage");
  const p = await db.purchase.findUnique({ where: { id } });
  if (!p) throw notFound("Adquisición");
  assertBranch(ctx, p.branchId);
  if (!["DRAFT", "PENDING_APPROVAL"].includes(p.status)) throw invalid("Una adquisición aprobada no se cancela: retira el vehículo del inventario y anula la cuenta por pagar.");
  await db.purchase.update({ where: { id }, data: { status: "CANCELLED", rejectionReason: reason } });
  await audit(db, ctx, { action: "cancel", entity: "purchase", entityId: id, branchId: p.branchId, summary: reason });
}

/** Recepción física del vehículo en la sucursal. */
export async function receivePurchase(ctx: Ctx, id: string) {
  assertCan(ctx, "purchases.manage");
  return db.$transaction(async (tx) => {
    const p = await tx.purchase.findUnique({ where: { id }, include: { vehicle: true } });
    if (!p || !p.vehicle) throw notFound("Adquisición");
    assertBranch(ctx, p.branchId);
    if (p.status !== "APPROVED") throw invalid("Solo se reciben adquisiciones aprobadas.");
    if (!["ACQUIRED", "IN_TRANSIT", "ACQUISITION_IN_PROGRESS"].includes(p.vehicle.status)) throw invalid("El vehículo ya fue recibido.");
    await tx.purchase.update({ where: { id }, data: { status: "RECEIVED", receivedAt: new Date() } });
    await tx.vehicle.update({ where: { id: p.vehicle.id }, data: { status: "RECEIVED", receivedAt: new Date() } });
    await tx.inventoryMovement.create({ data: { vehicleId: p.vehicle.id, type: "STATUS_CHANGE", fromStatus: p.vehicle.status, toStatus: "RECEIVED", toBranchId: p.branchId, userId: ctx.userId, note: `Recepción de ${p.number}` } });
    await audit(tx, ctx, { action: "receive", entity: "purchase", entityId: id, branchId: p.branchId });
  });
}

export async function listPurchases(ctx: Ctx, status?: string) {
  assertCan(ctx, "purchases.read");
  return db.purchase.findMany({
    where: { ...branchScope(ctx), ...(status ? { status: status as never } : {}) },
    orderBy: { createdAt: "desc" },
    include: { supplier: { select: { name: true } }, brand: true, model: true, costs: { select: { amount: true } }, vehicle: { select: { id: true, code: true } } },
    take: 200,
  });
}

export async function getPurchase(ctx: Ctx, id: string) {
  assertCan(ctx, "purchases.read");
  const p = await db.purchase.findUnique({
    where: { id },
    include: { supplier: true, branch: true, brand: true, model: true, costs: { orderBy: { createdAt: "asc" } }, vehicle: { select: { id: true, code: true, status: true } }, payables: true },
  });
  if (!p) throw notFound("Adquisición");
  assertBranch(ctx, p.branchId);
  const [requestedBy, approvedBy] = await Promise.all([
    p.requestedById ? db.user.findUnique({ where: { id: p.requestedById }, select: { name: true } }) : null,
    p.approvedById ? db.user.findUnique({ where: { id: p.approvedById }, select: { name: true } }) : null,
  ]);
  const settings = await db.companySettings.findUniqueOrThrow({ where: { id: 1 } });
  return { ...p, requestedBy, approvedBy, totalCents: purchaseTotalCents(p), limitCents: toCents(settings.purchaseApprovalLimit) };
}
