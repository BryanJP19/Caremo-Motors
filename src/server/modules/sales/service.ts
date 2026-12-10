import { VEHICLE_STATUS } from "@/lib/labels";
import { z } from "zod";
import { db, type Tx } from "../../db";
import { audit } from "../../audit";
import { assertBranch, assertCan, assertCanAny, branchScope, can, ownershipScope, requireScope, type Ctx } from "../../rbac/guard";
import { conflict, forbidden, invalid, notFound } from "../../errors";
import { nextNumber } from "../../sequences";
import { emit } from "../../automation/engine";
import { fromCents, toCents } from "@/lib/money";
import { STAGE_PROBABILITY } from "@/lib/labels";
import { SELLABLE } from "../inventory/vehicles";
import { assertCustomerAccess } from "../crm/service";
import { lockVehicle } from "./reservations";
import { commissionCents, discountNeedsApproval, priceBreakdown } from "./pricing";
import { assertFunds, resolveMoneyTarget } from "../finance/ledger";
import type { Prisma } from "@/generated/prisma/client";

function salesScope(ctx: Ctx, ownerField = "sellerId") {
  const own = requireScope(ownershipScope(ctx, "sales.read.all", "sales.read.own", ownerField));
  return { ...own, ...branchScope(ctx) };
}

// ── Cotizaciones ─────────────────────────────────────────────
export const quotationSchema = z.object({
  customerId: z.string().min(1, "Selecciona el cliente."),
  vehicleId: z.string().min(1, "Selecciona el vehículo."),
  opportunityId: z.string().optional(),
  price: z.coerce.number().positive("Indica el precio."),
  discount: z.coerce.number().min(0).default(0),
  downPayment: z.coerce.number().min(0).optional(),
  validDays: z.coerce.number().int().min(1).max(90).default(7),
  notes: z.string().max(2000).optional(),
});

export async function createQuotation(ctx: Ctx, input: z.infer<typeof quotationSchema>) {
  assertCan(ctx, "quotations.manage");
  await assertCustomerAccess(ctx, input.customerId);
  const settings = await db.companySettings.findUniqueOrThrow({ where: { id: 1 } });
  const q = await db.$transaction(async (tx) => {
    const v = await tx.vehicle.findUnique({ where: { id: input.vehicleId } });
    if (!v) throw notFound("Vehículo");
    assertBranch(ctx, v.branchId);
    if (![...SELLABLE, "RESERVED"].includes(v.status)) throw invalid("El vehículo no está disponible para cotizar.");
    let b;
    try { b = priceBreakdown(input.price, input.discount, settings.defaultTaxRate.toString()); } catch (e) { throw invalid((e as Error).message); }
    const needsAuth = discountNeedsApproval(b, settings.maxDiscountPctNoAuth.toString(), v.minPrice?.toString());
    if (needsAuth && !can(ctx, "sales.discount.approve")) {
      throw invalid(`El descuento (${b.discountPct.toFixed(1)}%) o el precio final requiere autorización de un gerente.`);
    }
    const number = await nextNumber(tx, "QUOTATION");
    const quotation = await tx.quotation.create({
      data: {
        number, customerId: input.customerId, vehicleId: v.id, opportunityId: input.opportunityId, branchId: v.branchId, sellerId: ctx.userId,
        price: fromCents(b.priceCents), discount: fromCents(b.discountCents), taxAmount: fromCents(b.taxCents), total: fromCents(b.totalCents),
        downPayment: input.downPayment !== undefined ? fromCents(toCents(input.downPayment)) : null,
        validUntil: new Date(Date.now() + input.validDays * 86_400_000), notes: input.notes,
        discountApprovedById: needsAuth ? ctx.userId : null,
      },
    });
    await audit(tx, ctx, { action: "create", entity: "quotation", entityId: quotation.id, branchId: v.branchId, summary: number, after: quotation });
    return quotation;
  });
  return q;
}

export async function markQuotation(ctx: Ctx, id: string, status: "SENT" | "ACCEPTED" | "REJECTED") {
  assertCan(ctx, "quotations.manage");
  const q = await db.quotation.findFirst({ where: { id, ...salesScope(ctx) } });
  if (!q) throw notFound("Cotización");
  if (["CONVERTED", "EXPIRED"].includes(q.status)) throw invalid("La cotización ya está cerrada.");
  await db.quotation.update({ where: { id }, data: { status } });
  if (status === "SENT" && q.opportunityId) {
    const o = await db.opportunity.findUnique({ where: { id: q.opportunityId } });
    const early = ["NEW", "CONTACTED", "QUALIFIED", "INTERESTED", "VISIT_SCHEDULED", "TEST_DRIVE"];
    if (o && early.includes(o.stage)) {
      await db.opportunity.update({ where: { id: o.id }, data: { stage: "QUOTE_SENT", probability: STAGE_PROBABILITY.QUOTE_SENT, lastActivityAt: new Date() } });
      await db.opportunityStageHistory.create({ data: { opportunityId: o.id, fromStage: o.stage, toStage: "QUOTE_SENT", userId: ctx.userId, note: `Cotización ${q.number}` } });
    }
  }
  await audit(db, ctx, { action: "status_change", entity: "quotation", entityId: id, branchId: q.branchId, summary: `${q.status} → ${status}` });
}

export async function getQuotation(ctx: Ctx, id: string) {
  assertCanAny(ctx, "sales.read.all", "sales.read.own");
  const q = await db.quotation.findFirst({
    where: { id, ...salesScope(ctx) },
    include: { customer: true, vehicle: { include: { brand: true, model: true } }, seller: { select: { name: true, email: true } }, branch: true, sale: { select: { id: true, number: true } }, opportunity: { select: { id: true, title: true } } },
  });
  if (!q) throw notFound("Cotización");
  return q;
}

export async function listQuotations(ctx: Ctx) {
  assertCanAny(ctx, "sales.read.all", "sales.read.own");
  // Vence automáticamente las que pasaron su validez.
  await db.quotation.updateMany({ where: { status: { in: ["DRAFT", "SENT"] }, validUntil: { lt: new Date() } }, data: { status: "EXPIRED" } });
  return db.quotation.findMany({
    where: salesScope(ctx),
    orderBy: { createdAt: "desc" },
    take: 200,
    include: { customer: { select: { firstName: true, lastName: true } }, vehicle: { select: { code: true, year: true, brand: { select: { name: true } }, model: { select: { name: true } } } }, seller: { select: { name: true } } },
  });
}

// ── Ventas ───────────────────────────────────────────────────
export const saleSchema = z.object({
  vehicleId: z.string().min(1, "Selecciona el vehículo."),
  customerId: z.string().min(1, "Selecciona el cliente."),
  quotationId: z.string().optional(),
  opportunityId: z.string().optional(),
  price: z.coerce.number().positive("Indica el precio."),
  discount: z.coerce.number().min(0).default(0),
  sellerId: z.string().optional(),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  notes: z.string().max(2000).optional(),
});

/**
 * Registra una venta. Bloquea el vehículo (FOR UPDATE) y además la BD impide dos ventas
 * activas del mismo vehículo con un índice único parcial: nunca se vende dos veces.
 */
export async function createSale(ctx: Ctx, input: z.infer<typeof saleSchema>) {
  assertCan(ctx, "sales.create");
  await assertCustomerAccess(ctx, input.customerId);
  const settings = await db.companySettings.findUniqueOrThrow({ where: { id: 1 } });
  const sale = await db.$transaction(async (tx) => {
    const v = await lockVehicle(tx, input.vehicleId);
    assertBranch(ctx, v.branchId);
    const activeRes = await tx.vehicleReservation.findFirst({ where: { vehicleId: v.id, status: "ACTIVE" } });
    if (v.status === "RESERVED") {
      if (!activeRes || activeRes.customerId !== input.customerId) throw conflict("El vehículo está reservado para otro cliente.");
    } else if (!SELLABLE.includes(v.status)) {
      throw conflict(`El vehículo no está disponible para la venta (estado: ${VEHICLE_STATUS[v.status].toLowerCase()}).`);
    }
    let b;
    try { b = priceBreakdown(input.price, input.discount, settings.defaultTaxRate.toString()); } catch (e) { throw invalid((e as Error).message); }
    let approvedQuote = false;
    if (input.quotationId) {
      const q = await tx.quotation.findUnique({ where: { id: input.quotationId } });
      if (!q || q.vehicleId !== v.id || q.customerId !== input.customerId) throw invalid("La cotización no corresponde a este vehículo y cliente.");
      if (q.status === "CONVERTED") throw conflict("La cotización ya se convirtió en venta.");
      approvedQuote = !!q.discountApprovedById && toCents(q.price) === b.priceCents && toCents(q.discount) === b.discountCents;
    }
    if (discountNeedsApproval(b, settings.maxDiscountPctNoAuth.toString(), v.minPrice?.toString()) && !approvedQuote && !can(ctx, "sales.discount.approve")) {
      throw invalid(`El descuento (${b.discountPct.toFixed(1)}%) o el precio final requiere autorización de un gerente.`);
    }
    const sellerId = input.sellerId && can(ctx, "sales.read.all") ? input.sellerId : ctx.userId;
    const costCents = toCents(v.totalCost);
    const number = await nextNumber(tx, "SALE");
    const s = await tx.sale.create({
      data: {
        number, customerId: input.customerId, vehicleId: v.id, quotationId: input.quotationId, opportunityId: input.opportunityId ?? activeRes?.opportunityId,
        branchId: v.branchId, sellerId, price: fromCents(b.priceCents), discount: fromCents(b.discountCents), taxAmount: fromCents(b.taxCents),
        total: fromCents(b.totalCents), balance: fromCents(b.totalCents), costAtSale: fromCents(costCents),
        grossProfit: fromCents(b.netCents - costCents), notes: input.notes, createdById: ctx.userId,
      },
    });
    await tx.vehicle.update({ where: { id: v.id }, data: { status: "SOLD", soldAt: new Date(), published: v.published } });
    await tx.inventoryMovement.create({ data: { vehicleId: v.id, type: "SOLD", fromStatus: v.status, toStatus: "SOLD", userId: ctx.userId, note: number } });
    if (activeRes) await tx.vehicleReservation.update({ where: { id: activeRes.id }, data: { status: "CONVERTED", saleId: s.id, closedAt: new Date() } });
    if (input.quotationId) await tx.quotation.update({ where: { id: input.quotationId }, data: { status: "CONVERTED" } });
    const oppId = s.opportunityId;
    if (oppId) {
      const o = await tx.opportunity.findUnique({ where: { id: oppId } });
      if (o && o.stage !== "WON") {
        await tx.opportunity.update({ where: { id: oppId }, data: { stage: "WON", probability: 100, closedAt: new Date(), lastActivityAt: new Date(), amount: s.total, vehicleId: v.id } });
        await tx.opportunityStageHistory.create({ data: { opportunityId: oppId, fromStage: o.stage, toStage: "WON", userId: ctx.userId, note: number } });
        await tx.lead.updateMany({ where: { opportunityId: oppId }, data: { status: "CONVERTED" } });
      }
      // Otras oportunidades abiertas sobre el mismo vehículo pierden su objeto.
    }
    await tx.accountReceivable.create({
      data: {
        customerId: input.customerId, saleId: s.id, description: `Venta ${number}: ${v.brand.name} ${v.model.name} ${v.year}`,
        amount: s.total, balance: s.total, dueDate: input.dueDate ? new Date(`${input.dueDate}T23:59:59-04:00`) : new Date(Date.now() + 30 * 86_400_000),
      },
    });
    const invNumber = await nextNumber(tx, "INTERNAL_INVOICE");
    await tx.invoice.create({ data: { number: invNumber, kind: "INTERNAL", saleId: s.id, subtotal: fromCents(b.netCents), taxAmount: fromCents(b.taxCents), total: fromCents(b.totalCents) } });
    const emp = await tx.employee.findUnique({ where: { userId: sellerId } });
    const rate = emp?.commissionPct ?? settings.defaultCommissionPct;
    if (toCents(rate) > 0) {
      await tx.commission.create({ data: { saleId: s.id, userId: sellerId, rate, base: fromCents(b.netCents), amount: fromCents(commissionCents(b.netCents, rate.toString())) } });
    }
    await audit(tx, ctx, { action: "create", entity: "sale", entityId: s.id, branchId: s.branchId, summary: `${number} · ${v.code}`, after: s });
    return { s, v };
  });
  await emit("SALE_COMPLETED", { entityType: "sale", entityId: sale.s.id, branchId: sale.s.branchId, ownerId: sale.s.sellerId, title: `Venta ${sale.s.number}: ${sale.v.brand.name} ${sale.v.model.name} ${sale.v.year}`, link: `/app/ventas/${sale.s.id}`, actorId: ctx.userId });
  return sale.s;
}

// ── Pagos ────────────────────────────────────────────────────
export const paymentSchema = z.object({
  saleId: z.string().min(1),
  amount: z.coerce.number().positive("Debe ser mayor que cero."),
  method: z.enum(["CASH", "TRANSFER", "CHECK", "CARD", "FINANCING", "TRADE_IN"]),
  reference: z.string().max(100).optional(),
  cashRegisterId: z.string().optional(),
  bankAccountId: z.string().optional(),
  isDownPayment: z.preprocess((v) => v === "on" || v === "true" || v === true, z.boolean()).default(false),
});

async function syncReceivable(tx: Tx, saleId: string) {
  const s = await tx.sale.findUniqueOrThrow({ where: { id: saleId } });
  const status = toCents(s.balance) === 0 ? "PAID" : toCents(s.paidAmount) > 0 ? "PARTIAL" : "OPEN";
  await tx.accountReceivable.updateMany({ where: { saleId, status: { not: "VOID" } }, data: { balance: s.balance, status } });
  return s;
}

export async function recordPayment(ctx: Ctx, input: z.infer<typeof paymentSchema>) {
  assertCan(ctx, "payments.record");
  const amountCents = toCents(input.amount);
  const res = await db.$transaction(async (tx) => {
    const s = await tx.sale.findUnique({ where: { id: input.saleId }, include: { customer: true } });
    if (!s) throw notFound("Venta");
    assertBranch(ctx, s.branchId);
    if (s.status === "CANCELLED") throw invalid("La venta está anulada.");
    if (amountCents > toCents(s.balance)) throw invalid(`El pago supera el saldo pendiente (RD$ ${s.balance}).`);
    const target = await resolveMoneyTarget(tx, ctx, input.method, input);
    const amount = fromCents(amountCents);
    // Actualización condicional: si otro pago concurrente redujo el saldo, esta escritura no aplica.
    const upd = await tx.sale.updateMany({
      where: { id: s.id, balance: { gte: amount }, status: { not: "CANCELLED" } },
      data: { balance: { decrement: amount }, paidAmount: { increment: amount } },
    });
    if (!upd.count) throw conflict("El saldo cambió mientras tanto. Recarga la venta.");
    const receiptNumber = await nextNumber(tx, "RECEIPT");
    const p = await tx.salePayment.create({
      data: { saleId: s.id, receiptNumber, amount, method: input.method, reference: input.reference, isDownPayment: input.isDownPayment, cashRegisterId: target.cashRegisterId, bankAccountId: target.bankAccountId, receivedById: ctx.userId },
    });
    if (target.movesMoney) {
      await tx.transaction.create({
        data: {
          type: "INCOME", amount, description: `Cobro ${receiptNumber} · venta ${s.number} · ${s.customer.firstName} ${s.customer.lastName ?? ""}`.trim(),
          category: "VEHICLE_SALE", branchId: target.branchId ?? s.branchId, cashRegisterId: target.cashRegisterId, cashSessionId: target.cashSessionId,
          bankAccountId: target.bankAccountId, salePaymentId: p.id, reference: input.reference, createdById: ctx.userId,
        },
      });
    }
    const after = await syncReceivable(tx, s.id);
    if (toCents(after.balance) === 0 && after.status === "OPEN") await tx.sale.update({ where: { id: s.id }, data: { status: "PAID" } });
    await audit(tx, ctx, { action: "payment", entity: "sale", entityId: s.id, branchId: s.branchId, summary: `${receiptNumber} · ${amount} · ${input.method}`, after: p });
    return { p, s };
  });
  await emit("PAYMENT_RECORDED", { entityType: "sale", entityId: res.s.id, branchId: res.s.branchId, ownerId: res.s.sellerId, title: `Pago ${res.p.receiptNumber} recibido en venta ${res.s.number}`, link: `/app/ventas/${res.s.id}`, actorId: ctx.userId });
  return res.p;
}

export async function voidPayment(ctx: Ctx, paymentId: string, reason: string) {
  assertCan(ctx, "payments.void");
  if (!reason?.trim()) throw invalid("Indica el motivo de la anulación.");
  await db.$transaction(async (tx) => {
    const p = await tx.salePayment.findUnique({ where: { id: paymentId }, include: { sale: true, transaction: true } });
    if (!p || p.voidedAt) throw notFound("Pago");
    assertBranch(ctx, p.sale.branchId);
    if (p.sale.status === "CANCELLED") throw invalid("La venta ya está anulada.");
    if (p.transaction?.cashSessionId) {
      const sess = await tx.cashSession.findUnique({ where: { id: p.transaction.cashSessionId } });
      if (sess?.closedAt) throw invalid("El pago pertenece a una caja ya cerrada. Registra un ajuste de salida en la caja actual.");
    }
    await tx.salePayment.update({ where: { id: p.id }, data: { voidedAt: new Date(), voidedById: ctx.userId, voidReason: reason } });
    if (p.transaction) await tx.transaction.update({ where: { id: p.transaction.id }, data: { voidedAt: new Date(), voidReason: `Anulación de ${p.receiptNumber}: ${reason}` } });
    await tx.sale.update({ where: { id: p.saleId }, data: { balance: { increment: p.amount }, paidAmount: { decrement: p.amount }, ...(p.sale.status === "PAID" ? { status: "OPEN" } : {}) } });
    await syncReceivable(tx, p.saleId);
    await audit(tx, ctx, { action: "void_payment", entity: "sale", entityId: p.saleId, branchId: p.sale.branchId, summary: `${p.receiptNumber}: ${reason}`, before: p });
  });
}

// ── Entrega y anulación ──────────────────────────────────────
export async function deliverSale(ctx: Ctx, saleId: string, opts: { allowWithBalance?: boolean; note?: string } = {}) {
  assertCan(ctx, "sales.deliver");
  const res = await db.$transaction(async (tx) => {
    const s = await tx.sale.findUnique({ where: { id: saleId }, include: { vehicle: { include: { brand: true, model: true } } } });
    if (!s) throw notFound("Venta");
    assertBranch(ctx, s.branchId);
    if (s.status === "CANCELLED" || s.status === "DELIVERED") throw invalid("La venta no se puede entregar en su estado actual.");
    if (toCents(s.balance) > 0) {
      if (!opts.allowWithBalance) throw invalid("La venta tiene saldo pendiente. Registra los pagos o autoriza la entrega con saldo.");
      if (!can(ctx, "sales.discount.approve")) throw forbidden("Solo un gerente puede autorizar la entrega con saldo pendiente.");
    }
    const now = new Date();
    await tx.sale.update({ where: { id: s.id }, data: { status: "DELIVERED", deliveredAt: now } });
    await tx.vehicle.update({ where: { id: s.vehicleId }, data: { status: "DELIVERED", deliveredAt: now, published: false } });
    await tx.inventoryMovement.create({ data: { vehicleId: s.vehicleId, type: "DELIVERED", fromStatus: s.vehicle.status, toStatus: "DELIVERED", userId: ctx.userId, note: opts.note ?? s.number } });
    await tx.appointment.updateMany({ where: { vehicleId: s.vehicleId, type: "DELIVERY", status: { in: ["SCHEDULED", "CONFIRMED"] } }, data: { status: "DONE" } });
    await audit(tx, ctx, { action: "deliver", entity: "sale", entityId: s.id, branchId: s.branchId, summary: `${s.number}${toCents(s.balance) > 0 ? " (con saldo autorizado)" : ""}` });
    return s;
  });
  await emit("DELIVERY_COMPLETED", { entityType: "sale", entityId: res.id, branchId: res.branchId, ownerId: res.sellerId, title: `Entrega completada: ${res.vehicle.brand.name} ${res.vehicle.model.name} (${res.number})`, link: `/app/ventas/${res.id}`, actorId: ctx.userId });
}

export async function cancelSale(ctx: Ctx, saleId: string, reason: string) {
  assertCan(ctx, "sales.cancel");
  if (!reason?.trim()) throw invalid("Indica el motivo de la anulación.");
  await db.$transaction(async (tx) => {
    const s = await tx.sale.findUnique({ where: { id: saleId }, include: { payments: { where: { voidedAt: null } } } });
    if (!s) throw notFound("Venta");
    assertBranch(ctx, s.branchId);
    if (s.status === "CANCELLED") throw invalid("La venta ya está anulada.");
    if (s.status === "DELIVERED") throw invalid("No se puede anular una venta entregada. Registra una devolución como nueva operación.");
    if (s.payments.length) throw invalid("Anula primero los pagos registrados: el dinero debe quedar trazado.");
    await lockVehicle(tx, s.vehicleId);
    await tx.sale.update({ where: { id: s.id }, data: { status: "CANCELLED", cancelledAt: new Date(), cancelledById: ctx.userId, cancelReason: reason, balance: 0 } });
    await tx.vehicle.update({ where: { id: s.vehicleId }, data: { status: "AVAILABLE", soldAt: null } });
    await tx.inventoryMovement.create({ data: { vehicleId: s.vehicleId, type: "SALE_CANCELLED", fromStatus: "SOLD", toStatus: "AVAILABLE", userId: ctx.userId, note: `${s.number}: ${reason}` } });
    await tx.accountReceivable.updateMany({ where: { saleId: s.id }, data: { status: "VOID", balance: 0 } });
    await tx.commission.updateMany({ where: { saleId: s.id, status: { not: "PAID" } }, data: { status: "VOID" } });
    await tx.invoice.updateMany({ where: { saleId: s.id, voidedAt: null }, data: { voidedAt: new Date() } });
    if (s.quotationId) await tx.quotation.update({ where: { id: s.quotationId }, data: { status: "ACCEPTED" } });
    if (s.opportunityId) {
      await tx.opportunity.update({ where: { id: s.opportunityId }, data: { stage: "NEGOTIATION", probability: STAGE_PROBABILITY.NEGOTIATION, closedAt: null } });
      await tx.opportunityStageHistory.create({ data: { opportunityId: s.opportunityId, fromStage: "WON", toStage: "NEGOTIATION", userId: ctx.userId, note: `Venta ${s.number} anulada` } });
    }
    await audit(tx, ctx, { action: "cancel", entity: "sale", entityId: s.id, branchId: s.branchId, summary: reason, before: s });
  });
}

// ── Consultas ────────────────────────────────────────────────
export async function listSales(ctx: Ctx, f: { status?: string; from?: Date; to?: Date } = {}) {
  assertCanAny(ctx, "sales.read.all", "sales.read.own");
  const where: Prisma.SaleWhereInput = {
    ...salesScope(ctx),
    ...(f.status ? { status: f.status as never } : {}),
    ...(f.from || f.to ? { soldAt: { ...(f.from ? { gte: f.from } : {}), ...(f.to ? { lte: f.to } : {}) } } : {}),
  };
  const rows = await db.sale.findMany({
    where,
    orderBy: { soldAt: "desc" },
    take: 300,
    include: { customer: { select: { id: true, firstName: true, lastName: true } }, vehicle: { select: { id: true, code: true, year: true, brand: { select: { name: true } }, model: { select: { name: true } } } }, seller: { select: { name: true } } },
  });
  const showProfit = can(ctx, "vehicles.costs.read");
  return { rows: rows.map((r) => ({ ...r, grossProfit: showProfit ? r.grossProfit : null, costAtSale: showProfit ? r.costAtSale : null })), showProfit };
}

export async function getSale(ctx: Ctx, id: string) {
  assertCanAny(ctx, "sales.read.all", "sales.read.own");
  const s = await db.sale.findFirst({
    where: { id, ...salesScope(ctx) },
    include: {
      customer: true, vehicle: { include: { brand: true, model: true } }, seller: { select: { id: true, name: true } }, branch: true,
      quotation: { select: { id: true, number: true } }, opportunity: { select: { id: true, title: true } },
      payments: { orderBy: { receivedAt: "desc" } }, invoices: true, commissions: { include: { user: { select: { name: true } } } },
      receivable: true, financing: { include: { institution: { select: { name: true } } } },
    },
  });
  if (!s) throw notFound("Venta");
  const showProfit = can(ctx, "vehicles.costs.read");
  return { ...s, grossProfit: showProfit ? s.grossProfit : null, costAtSale: showProfit ? s.costAtSale : null, showProfit };
}

// ── Comisiones ───────────────────────────────────────────────
export async function listCommissions(ctx: Ctx, status?: string) {
  const scope = requireScope(ownershipScope(ctx, "commissions.read.all", "commissions.read.own", "userId"));
  return db.commission.findMany({
    where: { ...scope, ...(status ? { status: status as never } : {}) },
    orderBy: { createdAt: "desc" },
    take: 300,
    include: { user: { select: { name: true } }, sale: { select: { id: true, number: true, status: true, soldAt: true } } },
  });
}

export async function setCommissionStatus(ctx: Ctx, id: string, status: "APPROVED" | "PAID") {
  assertCan(ctx, "commissions.manage");
  const c = await db.commission.findUnique({ where: { id }, include: { sale: true } });
  if (!c) throw notFound("Comisión");
  assertBranch(ctx, c.sale.branchId);
  if (c.status === "VOID") throw invalid("La comisión está anulada.");
  if (status === "APPROVED" && c.status !== "PENDING") throw invalid("Solo se aprueban comisiones pendientes.");
  if (status === "PAID" && c.status !== "APPROVED") throw invalid("Aprueba la comisión antes de marcarla como pagada.");
  if (status === "APPROVED" && c.sale.status !== "DELIVERED" && c.sale.status !== "PAID") throw invalid("La venta debe estar pagada o entregada para aprobar la comisión.");
  await db.commission.update({ where: { id }, data: { status, paidAt: status === "PAID" ? new Date() : null } });
  await audit(db, ctx, { action: "commission_status", entity: "commission", entityId: id, branchId: c.sale.branchId, summary: `${c.status} → ${status}` });
}

export { assertFunds };
