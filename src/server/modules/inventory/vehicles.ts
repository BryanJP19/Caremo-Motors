import { VEHICLE_STATUS } from "@/lib/labels";
import { money } from "@/lib/format";
import { z } from "zod";
import { db, type Tx } from "../../db";
import { audit } from "../../audit";
import { assertBranch, assertCan, branchScope, can, type Ctx } from "../../rbac/guard";
import { conflict, invalid, notFound } from "../../errors";
import { nextNumber } from "../../sequences";
import { fromCents, sumCents, toCents } from "@/lib/money";
import type { VehicleStatus, CostCategory, Prisma } from "@/generated/prisma/client";

// ── Ciclo de vida ────────────────────────────────────────────
/** Transiciones manuales permitidas. RESERVED/SOLD/DELIVERED solo cambian vía reservas y ventas. */
export const MANUAL_TRANSITIONS: Record<VehicleStatus, VehicleStatus[]> = {
  ACQUISITION_IN_PROGRESS: ["ACQUIRED", "WITHDRAWN"],
  ACQUIRED: ["IN_TRANSIT", "RECEIVED", "WITHDRAWN"],
  IN_TRANSIT: ["RECEIVED", "WITHDRAWN"],
  RECEIVED: ["IN_INSPECTION", "IN_REPAIR", "READY_FOR_SALE", "WITHDRAWN"],
  IN_INSPECTION: ["IN_REPAIR", "READY_FOR_SALE", "WITHDRAWN"],
  IN_REPAIR: ["IN_INSPECTION", "READY_FOR_SALE", "WITHDRAWN"],
  READY_FOR_SALE: ["AVAILABLE", "IN_REPAIR", "WITHDRAWN"],
  AVAILABLE: ["IN_NEGOTIATION", "IN_REPAIR", "READY_FOR_SALE", "WITHDRAWN"],
  IN_NEGOTIATION: ["AVAILABLE", "WITHDRAWN"],
  RESERVED: [],
  SOLD: [],
  DELIVERED: [],
  WITHDRAWN: ["RECEIVED", "AVAILABLE"],
};

/** Estados en los que el vehículo puede venderse o reservarse. */
export const SELLABLE: VehicleStatus[] = ["AVAILABLE", "IN_NEGOTIATION", "READY_FOR_SALE"];
/** Estados que se muestran en la web pública (si además está publicado). */
export const PUBLIC_STATUSES: VehicleStatus[] = ["AVAILABLE", "IN_NEGOTIATION", "RESERVED"];
/** Estados que cuentan como inventario propio (valorización). */
export const IN_STOCK: VehicleStatus[] = ["ACQUIRED", "IN_TRANSIT", "RECEIVED", "IN_INSPECTION", "IN_REPAIR", "READY_FOR_SALE", "AVAILABLE", "RESERVED", "IN_NEGOTIATION"];

export function normalizeVin(vin: string) {
  return vin.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

function slugify(s: string) {
  return s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}

// ── Esquemas ─────────────────────────────────────────────────
export const vehicleSchema = z.object({
  vin: z.string().min(5, "VIN o chasis demasiado corto.").max(30).transform(normalizeVin),
  brandName: z.string().min(1, "Indica la marca.").max(60),
  modelName: z.string().min(1, "Indica el modelo.").max(60),
  year: z.coerce.number().int().min(1950, "Año no válido.").max(new Date().getFullYear() + 2, "Año no válido."),
  version: z.string().max(80).optional(),
  bodyType: z.string().min(1),
  mileage: z.coerce.number().int().min(0).max(2_000_000).default(0),
  fuel: z.string().min(1),
  transmission: z.string().min(1),
  engineCc: z.coerce.number().int().min(0).max(20_000).optional(),
  colorExt: z.string().max(40).optional(),
  colorInt: z.string().max(40).optional(),
  drivetrain: z.string().max(10).optional(),
  doors: z.coerce.number().int().min(1).max(8).optional(),
  condition: z.enum(["NEW", "USED", "CERTIFIED"]).default("USED"),
  description: z.string().max(5000).optional(),
  videoUrl: z.url("URL no válida.").optional(),
  branchId: z.string().min(1, "Selecciona la sucursal."),
  listPrice: z.coerce.number().min(0).max(999_999_999).default(0),
  minPrice: z.coerce.number().min(0).max(999_999_999).optional(),
  status: z.enum(["ACQUISITION_IN_PROGRESS", "ACQUIRED", "IN_TRANSIT", "RECEIVED", "IN_INSPECTION", "IN_REPAIR", "READY_FOR_SALE", "AVAILABLE"]).default("RECEIVED"),
  published: z.preprocess((v) => v === "on" || v === "true" || v === true, z.boolean()).default(false),
  featured: z.preprocess((v) => v === "on" || v === "true" || v === true, z.boolean()).default(false),
});
export type VehicleInput = z.infer<typeof vehicleSchema>;

export async function resolveBrandModel(tx: Tx, brandName: string, modelName: string) {
  const brand = await tx.vehicleBrand.upsert({ where: { name: brandName.trim() }, create: { name: brandName.trim() }, update: {} });
  const model = await tx.vehicleModel.upsert({
    where: { brandId_name: { brandId: brand.id, name: modelName.trim() } },
    create: { brandId: brand.id, name: modelName.trim() },
    update: {},
  });
  return { brand, model };
}

/** Comprueba duplicados de VIN/chasis antes de escribir (la BD también lo impide con un índice único). */
export async function assertVinAvailable(tx: Tx | typeof db, vin: string, exceptVehicleId?: string) {
  const existing = await tx.vehicle.findUnique({ where: { vin }, select: { id: true, code: true } });
  if (existing && existing.id !== exceptVehicleId) throw conflict(`Ya existe un vehículo con ese VIN o chasis (${existing.code}).`);
}

export async function createVehicleTx(tx: Tx, ctx: Ctx, input: VehicleInput & { purchaseId?: string }) {
  assertBranch(ctx, input.branchId);
  await assertVinAvailable(tx, input.vin);
  const { brand, model } = await resolveBrandModel(tx, input.brandName, input.modelName);
  const code = await nextNumber(tx, "VEHICLE");
  const slug = `${slugify(`${brand.name}-${model.name}-${input.year}`)}-${code.toLowerCase()}`;
  const inStock = !["ACQUISITION_IN_PROGRESS", "ACQUIRED", "IN_TRANSIT"].includes(input.status);
  const vehicle = await tx.vehicle.create({
    data: {
      code, slug, vin: input.vin, brandId: brand.id, modelId: model.id, year: input.year, version: input.version,
      bodyType: input.bodyType, mileage: input.mileage, fuel: input.fuel, transmission: input.transmission, engineCc: input.engineCc,
      colorExt: input.colorExt, colorInt: input.colorInt, drivetrain: input.drivetrain, doors: input.doors, condition: input.condition,
      description: input.description, videoUrl: input.videoUrl, branchId: input.branchId, status: input.status,
      published: input.published, featured: input.featured, listPrice: fromCents(toCents(input.listPrice)),
      minPrice: input.minPrice !== undefined ? fromCents(toCents(input.minPrice)) : null,
      receivedAt: inStock ? new Date() : null, createdById: ctx.userId,
    },
  });
  await tx.inventoryMovement.create({ data: { vehicleId: vehicle.id, type: "CREATED", toStatus: vehicle.status, toBranchId: vehicle.branchId, userId: ctx.userId, note: input.purchaseId ? "Generado desde adquisición" : undefined } });
  await audit(tx, ctx, { action: "create", entity: "vehicle", entityId: vehicle.id, branchId: vehicle.branchId, summary: `${brand.name} ${model.name} ${input.year} · ${code}`, after: vehicle });
  return vehicle;
}

export async function createVehicle(ctx: Ctx, input: VehicleInput) {
  assertCan(ctx, "vehicles.create");
  if (input.listPrice > 0 && !can(ctx, "vehicles.price")) throw invalid("No tienes permiso para fijar el precio de venta.");
  return db.$transaction((tx) => createVehicleTx(tx, ctx, input));
}

export async function updateVehicle(ctx: Ctx, id: string, input: Omit<VehicleInput, "status" | "listPrice" | "minPrice" | "branchId">) {
  assertCan(ctx, "vehicles.update");
  return db.$transaction(async (tx) => {
    const before = await tx.vehicle.findUnique({ where: { id } });
    if (!before) throw notFound("Vehículo");
    assertBranch(ctx, before.branchId);
    await assertVinAvailable(tx, input.vin, id);
    const { brand, model } = await resolveBrandModel(tx, input.brandName, input.modelName);
    const after = await tx.vehicle.update({
      where: { id },
      data: {
        vin: input.vin, brandId: brand.id, modelId: model.id, year: input.year, version: input.version, bodyType: input.bodyType,
        mileage: input.mileage, fuel: input.fuel, transmission: input.transmission, engineCc: input.engineCc, colorExt: input.colorExt,
        colorInt: input.colorInt, drivetrain: input.drivetrain, doors: input.doors, condition: input.condition, description: input.description,
        videoUrl: input.videoUrl, published: input.published, featured: input.featured,
      },
    });
    await audit(tx, ctx, { action: "update", entity: "vehicle", entityId: id, branchId: after.branchId, before, after });
    return after;
  });
}

export async function changeVehicleStatus(ctx: Ctx, id: string, to: VehicleStatus, note?: string) {
  assertCan(ctx, "vehicles.status");
  return db.$transaction(async (tx) => {
    const v = await tx.vehicle.findUnique({ where: { id } });
    if (!v) throw notFound("Vehículo");
    assertBranch(ctx, v.branchId);
    if (!MANUAL_TRANSITIONS[v.status].includes(to)) {
      throw invalid(`No se puede pasar de "${VEHICLE_STATUS[v.status]}" a "${VEHICLE_STATUS[to]}" manualmente. Las reservas, ventas y entregas cambian el estado automáticamente.`);
    }
    const receivedNow = !v.receivedAt && ["RECEIVED", "IN_INSPECTION", "IN_REPAIR", "READY_FOR_SALE", "AVAILABLE"].includes(to);
    // Escritura condicionada al estado leído: evita carreras con una reserva o venta simultánea.
    const res = await tx.vehicle.updateMany({ where: { id, status: v.status }, data: { status: to, ...(receivedNow ? { receivedAt: new Date() } : {}) } });
    if (res.count === 0) throw conflict("El vehículo cambió de estado mientras tanto. Recarga la página.");
    await tx.inventoryMovement.create({ data: { vehicleId: id, type: to === "WITHDRAWN" ? "WITHDRAWN" : "STATUS_CHANGE", fromStatus: v.status, toStatus: to, userId: ctx.userId, note } });
    await audit(tx, ctx, { action: "status_change", entity: "vehicle", entityId: id, branchId: v.branchId, summary: `${v.status} → ${to}`, before: { status: v.status }, after: { status: to, note } });
  });
}

export async function changeVehiclePrice(ctx: Ctx, id: string, newPrice: number, minPrice: number | undefined, reason?: string) {
  assertCan(ctx, "vehicles.price");
  return db.$transaction(async (tx) => {
    const v = await tx.vehicle.findUnique({ where: { id } });
    if (!v) throw notFound("Vehículo");
    assertBranch(ctx, v.branchId);
    if (["SOLD", "DELIVERED"].includes(v.status)) throw invalid("No se puede cambiar el precio de un vehículo vendido.");
    const price = fromCents(toCents(newPrice));
    if (toCents(v.listPrice) !== toCents(newPrice)) {
      await tx.vehiclePriceHistory.create({ data: { vehicleId: id, oldPrice: v.listPrice, newPrice: price, reason, changedById: ctx.userId } });
      await tx.inventoryMovement.create({ data: { vehicleId: id, type: "PRICE_CHANGE", userId: ctx.userId, note: `${money(v.listPrice)} a ${money(price)}${reason ? `. ${reason}` : ""}` } });
    }
    await tx.vehicle.update({ where: { id }, data: { listPrice: price, minPrice: minPrice !== undefined ? fromCents(toCents(minPrice)) : null } });
    await audit(tx, ctx, { action: "price_change", entity: "vehicle", entityId: id, branchId: v.branchId, before: { listPrice: v.listPrice, minPrice: v.minPrice }, after: { listPrice: price, minPrice, reason } });
  });
}

export async function transferVehicle(ctx: Ctx, id: string, toBranchId: string, note?: string) {
  assertCan(ctx, "vehicles.transfer");
  return db.$transaction(async (tx) => {
    const v = await tx.vehicle.findUnique({ where: { id } });
    if (!v) throw notFound("Vehículo");
    assertBranch(ctx, v.branchId);
    if (v.branchId === toBranchId) throw invalid("El vehículo ya está en esa sucursal.");
    if (["SOLD", "DELIVERED", "RESERVED"].includes(v.status)) throw invalid("No se puede trasladar un vehículo reservado o vendido.");
    const branch = await tx.branch.findUnique({ where: { id: toBranchId } });
    if (!branch?.active) throw invalid("Sucursal de destino no válida.");
    await tx.vehicle.update({ where: { id }, data: { branchId: toBranchId } });
    await tx.inventoryMovement.create({ data: { vehicleId: id, type: "TRANSFER", fromBranchId: v.branchId, toBranchId, userId: ctx.userId, note } });
    await audit(tx, ctx, { action: "transfer", entity: "vehicle", entityId: id, branchId: toBranchId, before: { branchId: v.branchId }, after: { branchId: toBranchId, note } });
  });
}

// ── Costos ───────────────────────────────────────────────────

/** Recalcula el costo total del vehículo desde el libro de costos (fuente de verdad). */
export async function recomputeVehicleCost(tx: Tx, vehicleId: string) {
  const costs = await tx.vehicleCost.findMany({ where: { vehicleId, voidedAt: null }, select: { amount: true } });
  const total = fromCents(sumCents(costs.map((c) => c.amount)));
  await tx.vehicle.update({ where: { id: vehicleId }, data: { totalCost: total } });
  return total;
}

export const costSchema = z.object({
  vehicleId: z.string().min(1),
  category: z.enum(["ACQUISITION", "TRANSPORT", "CUSTOMS", "TAXES", "REPAIR", "PREPARATION", "OTHER"]),
  description: z.string().min(1, "Describe el costo.").max(200),
  amount: z.coerce.number().positive("Debe ser mayor que cero.").max(999_999_999),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  supplierId: z.string().optional(),
});

export async function addVehicleCostTx(tx: Tx, ctx: Ctx, input: { vehicleId: string; category: CostCategory; description: string; amount: number | string; date?: Date; supplierId?: string; purchaseCostId?: string; maintenanceOrderId?: string; expenseId?: string }) {
  const v = await tx.vehicle.findUnique({ where: { id: input.vehicleId }, select: { id: true, branchId: true, status: true } });
  if (!v) throw notFound("Vehículo");
  assertBranch(ctx, v.branchId);
  const cost = await tx.vehicleCost.create({
    data: {
      vehicleId: v.id, category: input.category, description: input.description, amount: fromCents(toCents(input.amount)),
      date: input.date ?? new Date(), supplierId: input.supplierId, purchaseCostId: input.purchaseCostId,
      maintenanceOrderId: input.maintenanceOrderId, expenseId: input.expenseId, createdById: ctx.userId,
    },
  });
  await recomputeVehicleCost(tx, v.id);
  await audit(tx, ctx, { action: "create", entity: "vehicle_cost", entityId: cost.id, branchId: v.branchId, after: cost });
  return cost;
}

export async function addVehicleCost(ctx: Ctx, input: z.infer<typeof costSchema>) {
  assertCan(ctx, "vehicles.costs.manage");
  return db.$transaction(async (tx) => {
    const v = await tx.vehicle.findUnique({ where: { id: input.vehicleId }, select: { status: true } });
    if (v && ["SOLD", "DELIVERED"].includes(v.status)) throw invalid("El vehículo ya fue vendido: su costo quedó cerrado en la venta.");
    return addVehicleCostTx(tx, ctx, { ...input, date: input.date ? new Date(`${input.date}T12:00:00-04:00`) : undefined });
  });
}

export async function voidVehicleCost(ctx: Ctx, costId: string, reason: string) {
  assertCan(ctx, "vehicles.costs.manage");
  if (!reason?.trim()) throw invalid("Indica el motivo de la anulación.");
  return db.$transaction(async (tx) => {
    const cost = await tx.vehicleCost.findUnique({ where: { id: costId }, include: { vehicle: { select: { branchId: true, status: true } } } });
    if (!cost || cost.voidedAt) throw notFound("Costo");
    assertBranch(ctx, cost.vehicle.branchId);
    if (["SOLD", "DELIVERED"].includes(cost.vehicle.status)) throw invalid("El vehículo ya fue vendido: su costo quedó cerrado en la venta.");
    if (cost.expenseId || cost.maintenanceOrderId || cost.purchaseCostId) throw invalid("Este costo proviene de otro módulo (gasto, mantenimiento o adquisición). Anúlalo desde su origen.");
    await tx.vehicleCost.update({ where: { id: costId }, data: { voidedAt: new Date(), voidReason: reason } });
    await recomputeVehicleCost(tx, cost.vehicleId);
    await audit(tx, ctx, { action: "void", entity: "vehicle_cost", entityId: costId, branchId: cost.vehicle.branchId, summary: reason, before: cost });
  });
}

// ── Consultas ────────────────────────────────────────────────

export type VehicleFilters = { q?: string; status?: string; branchId?: string; brandId?: string; page?: number };

export async function listVehicles(ctx: Ctx, f: VehicleFilters, pageSize = 25) {
  assertCan(ctx, "vehicles.read");
  const where: Prisma.VehicleWhereInput = {
    ...branchScope(ctx),
    ...(f.status === "STOCK" ? { status: { in: IN_STOCK } } : f.status ? { status: f.status as VehicleStatus } : {}),
    ...(f.branchId ? { branchId: f.branchId } : {}),
    ...(f.brandId ? { brandId: f.brandId } : {}),
    ...(f.q
      ? {
          OR: [
            { code: { contains: f.q, mode: "insensitive" } },
            { vin: { contains: normalizeVin(f.q) || f.q, mode: "insensitive" } },
            { brand: { name: { contains: f.q, mode: "insensitive" } } },
            { model: { name: { contains: f.q, mode: "insensitive" } } },
            { version: { contains: f.q, mode: "insensitive" } },
          ],
        }
      : {}),
  };
  const page = Math.max(1, f.page ?? 1);
  const [rows, total] = await Promise.all([
    db.vehicle.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: { brand: true, model: true, branch: { select: { name: true } }, images: { where: { isCover: true }, take: 1 } },
    }),
    db.vehicle.count({ where }),
  ]);
  const showCosts = can(ctx, "vehicles.costs.read");
  return {
    total,
    page,
    pageSize,
    rows: rows.map((v) => ({ ...v, totalCost: showCosts ? v.totalCost : null, minPrice: showCosts ? v.minPrice : null })),
    showCosts,
  };
}

export async function getVehicle(ctx: Ctx, id: string) {
  assertCan(ctx, "vehicles.read");
  const v = await db.vehicle.findUnique({
    where: { id },
    include: {
      brand: true, model: true, branch: true,
      images: { orderBy: [{ isCover: "desc" }, { sortOrder: "asc" }] },
      documents: { orderBy: { createdAt: "desc" } },
      costs: { orderBy: { date: "desc" }, include: { supplier: { select: { name: true } } } },
      priceHistory: { orderBy: { createdAt: "desc" } },
      movements: { orderBy: { createdAt: "desc" }, include: { fromBranch: { select: { name: true } }, toBranch: { select: { name: true } } } },
      reservations: { orderBy: { createdAt: "desc" }, include: { customer: { select: { id: true, firstName: true, lastName: true } } } },
      sales: { orderBy: { createdAt: "desc" }, select: { id: true, number: true, status: true, total: true, grossProfit: true, soldAt: true, customer: { select: { firstName: true, lastName: true } } } },
      maintenance: { orderBy: { createdAt: "desc" }, select: { id: true, number: true, type: true, status: true, totalCost: true, description: true } },
      purchase: { select: { id: true, number: true, status: true } },
    },
  });
  if (!v) throw notFound("Vehículo");
  assertBranch(ctx, v.branchId);
  const showCosts = can(ctx, "vehicles.costs.read");
  const activeSale = v.sales.find((s) => s.status !== "CANCELLED");
  return {
    ...v,
    showCosts,
    costs: showCosts ? v.costs : [],
    totalCost: showCosts ? v.totalCost : null,
    minPrice: showCosts ? v.minPrice : null,
    sales: v.sales.map((s) => ({ ...s, grossProfit: showCosts ? s.grossProfit : null })),
    expectedMargin: showCosts ? fromCents(toCents(v.listPrice) - toCents(v.totalCost)) : null,
    realMargin: showCosts && activeSale ? activeSale.grossProfit : null,
  };
}
