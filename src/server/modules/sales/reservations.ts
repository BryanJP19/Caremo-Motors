import { VEHICLE_STATUS } from "@/lib/labels";
import { z } from "zod";
import { db, type Tx } from "../../db";
import { audit } from "../../audit";
import { assertBranch, assertCan, type Ctx } from "../../rbac/guard";
import { conflict, invalid, notFound } from "../../errors";
import { emit } from "../../automation/engine";
import { SELLABLE } from "../inventory/vehicles";
import { assertCustomerAccess } from "../crm/service";
import { fromCents, toCents } from "@/lib/money";
import type { VehicleStatus } from "@/generated/prisma/client";

/** Bloquea la fila del vehículo hasta el fin de la transacción (SELECT … FOR UPDATE). */
export async function lockVehicle(tx: Tx, vehicleId: string) {
  await tx.$queryRaw`SELECT id FROM vehicles WHERE id = ${vehicleId} FOR UPDATE`;
  const v = await tx.vehicle.findUnique({ where: { id: vehicleId }, include: { brand: true, model: true } });
  if (!v) throw notFound("Vehículo");
  return v;
}

export const reservationSchema = z.object({
  vehicleId: z.string().min(1),
  customerId: z.string().min(1, "Selecciona el cliente."),
  opportunityId: z.string().optional(),
  hours: z.coerce.number().int().min(1).max(24 * 30).optional(),
  deposit: z.coerce.number().min(0).optional(),
  notes: z.string().max(1000).optional(),
});

export async function reserveVehicle(ctx: Ctx, input: z.infer<typeof reservationSchema>) {
  assertCan(ctx, "reservations.manage");
  await assertCustomerAccess(ctx, input.customerId);
  const settings = await db.companySettings.findUniqueOrThrow({ where: { id: 1 } });
  const res = await db.$transaction(async (tx) => {
    const v = await lockVehicle(tx, input.vehicleId);
    assertBranch(ctx, v.branchId);
    if (!SELLABLE.includes(v.status)) throw conflict(`El vehículo no está disponible para reservar (estado: ${VEHICLE_STATUS[v.status].toLowerCase()}).`);
    const hours = input.hours ?? settings.reservationHours;
    const r = await tx.vehicleReservation.create({
      data: {
        vehicleId: v.id, customerId: input.customerId, opportunityId: input.opportunityId, notes: input.notes,
        deposit: fromCents(toCents(input.deposit ?? 0)), expiresAt: new Date(Date.now() + hours * 3_600_000),
        previousStatus: v.status, createdById: ctx.userId,
      },
    });
    await tx.vehicle.update({ where: { id: v.id }, data: { status: "RESERVED" } });
    await tx.inventoryMovement.create({ data: { vehicleId: v.id, type: "RESERVED", fromStatus: v.status, toStatus: "RESERVED", userId: ctx.userId, note: `Reserva hasta ${r.expiresAt.toISOString()}` } });
    await audit(tx, ctx, { action: "reserve", entity: "vehicle", entityId: v.id, branchId: v.branchId, after: r });
    return { r, v };
  });
  await emit("VEHICLE_RESERVED", { entityType: "vehicle", entityId: res.v.id, branchId: res.v.branchId, title: `${res.v.brand.name} ${res.v.model.name} ${res.v.year} (${res.v.code}) reservado`, link: `/app/inventario/${res.v.id}`, actorId: ctx.userId });
  return res.r;
}

async function releaseTx(tx: Tx, reservationId: string, status: "CANCELLED" | "EXPIRED", userId: string | null, note?: string) {
  const r = await tx.vehicleReservation.findUnique({ where: { id: reservationId } });
  if (!r || r.status !== "ACTIVE") return false;
  await lockVehicle(tx, r.vehicleId);
  const upd = await tx.vehicleReservation.updateMany({ where: { id: r.id, status: "ACTIVE" }, data: { status, closedAt: new Date() } });
  if (!upd.count) return false;
  const back: VehicleStatus = r.previousStatus && SELLABLE.includes(r.previousStatus) ? r.previousStatus : "AVAILABLE";
  const v = await tx.vehicle.updateMany({ where: { id: r.vehicleId, status: "RESERVED" }, data: { status: back } });
  if (v.count) await tx.inventoryMovement.create({ data: { vehicleId: r.vehicleId, type: "RESERVATION_RELEASED", fromStatus: "RESERVED", toStatus: back, userId, note: note ?? (status === "EXPIRED" ? "Reserva vencida" : "Reserva cancelada") } });
  return true;
}

export async function cancelReservation(ctx: Ctx, id: string, note?: string) {
  assertCan(ctx, "reservations.manage");
  const r = await db.vehicleReservation.findUnique({ where: { id }, include: { vehicle: { select: { branchId: true } } } });
  if (!r) throw notFound("Reserva");
  assertBranch(ctx, r.vehicle.branchId);
  if (r.status !== "ACTIVE") throw invalid("La reserva ya no está activa.");
  await db.$transaction(async (tx) => {
    await releaseTx(tx, id, "CANCELLED", ctx.userId, note);
    await audit(tx, ctx, { action: "cancel_reservation", entity: "vehicle", entityId: r.vehicleId, branchId: r.vehicle.branchId, summary: note });
  });
}

/** Libera las reservas vencidas. Devuelve cuántas se liberaron. */
export async function expireDueReservations() {
  const due = await db.vehicleReservation.findMany({ where: { status: "ACTIVE", expiresAt: { lt: new Date() } }, select: { id: true } });
  let n = 0;
  for (const r of due) {
    if (await db.$transaction((tx) => releaseTx(tx, r.id, "EXPIRED", null))) n++;
  }
  return n;
}

export { releaseTx };
