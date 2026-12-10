import { randomUUID } from "node:crypto";
import { z } from "zod";
import { db } from "../../db";
import { audit } from "../../audit";
import { assertBranch, assertCan, branchScope, type Ctx } from "../../rbac/guard";
import { conflict, invalid, notFound } from "../../errors";
import { emit } from "../../automation/engine";
import { fromCents, toCents } from "@/lib/money";
import { assertFunds, bankBalanceCents, cashSessionBalanceCents, resolveMoneyTarget } from "./ledger";
import { addVehicleCostTx } from "../inventory/vehicles";
import { homeBranchId } from "../../branch";
import type { Prisma } from "@/generated/prisma/client";

// ── Cajas ────────────────────────────────────────────────────
export async function createCashRegister(ctx: Ctx, branchId: string, name: string) {
  assertCan(ctx, "finance.cash");
  assertBranch(ctx, branchId);
  const r = await db.cashRegister.create({ data: { branchId, name } });
  await audit(db, ctx, { action: "create", entity: "cash_register", entityId: r.id, branchId });
  return r;
}

export async function openCashSession(ctx: Ctx, cashRegisterId: string, openingAmount: number) {
  assertCan(ctx, "finance.cash");
  const reg = await db.cashRegister.findUnique({ where: { id: cashRegisterId } });
  if (!reg?.active) throw notFound("Caja");
  assertBranch(ctx, reg.branchId);
  // Índice único parcial: solo una sesión abierta por caja.
  const s = await db.cashSession.create({ data: { cashRegisterId, openedById: ctx.userId, openingAmount: fromCents(toCents(openingAmount)) } });
  await audit(db, ctx, { action: "open", entity: "cash_session", entityId: s.id, branchId: reg.branchId, summary: `${reg.name}: apertura ${s.openingAmount}` });
  return s;
}

/** Cierre con arqueo: compara el efectivo contado con el esperado y registra la diferencia. */
export async function closeCashSession(ctx: Ctx, sessionId: string, countedAmount: number, notes?: string) {
  assertCan(ctx, "finance.cash");
  return db.$transaction(async (tx) => {
    const s = await tx.cashSession.findUnique({ where: { id: sessionId }, include: { cashRegister: true } });
    if (!s || s.closedAt) throw invalid("La sesión no está abierta.");
    assertBranch(ctx, s.cashRegister.branchId);
    const expected = await cashSessionBalanceCents(tx, sessionId);
    const counted = toCents(countedAmount);
    const upd = await tx.cashSession.updateMany({
      where: { id: sessionId, closedAt: null },
      data: { closedAt: new Date(), closedById: ctx.userId, countedAmount: fromCents(counted), expectedAmount: fromCents(expected), difference: fromCents(counted - expected), notes },
    });
    if (!upd.count) throw conflict("La caja ya fue cerrada.");
    await audit(tx, ctx, { action: "close", entity: "cash_session", entityId: sessionId, branchId: s.cashRegister.branchId, summary: `Esperado ${fromCents(expected)} · contado ${fromCents(counted)} · diferencia ${fromCents(counted - expected)}` });
    return { expected, counted, difference: counted - expected };
  });
}

export async function listCashRegisters(ctx: Ctx) {
  assertCan(ctx, "finance.read");
  const regs = await db.cashRegister.findMany({
    where: { ...branchScope(ctx), active: true },
    include: { branch: { select: { name: true } }, sessions: { where: { closedAt: null }, take: 1 } },
    orderBy: { name: "asc" },
  });
  return Promise.all(
    regs.map(async (r) => ({ ...r, openSession: r.sessions[0] ?? null, balanceCents: r.sessions[0] ? await cashSessionBalanceCents(db, r.sessions[0].id) : null })),
  );
}

export async function getCashRegister(ctx: Ctx, id: string) {
  assertCan(ctx, "finance.read");
  const r = await db.cashRegister.findUnique({
    where: { id },
    include: {
      branch: true,
      sessions: { orderBy: { openedAt: "desc" }, take: 20 },
    },
  });
  if (!r) throw notFound("Caja");
  assertBranch(ctx, r.branchId);
  const open = r.sessions.find((s) => !s.closedAt) ?? null;
  const txs = open ? await db.transaction.findMany({ where: { cashSessionId: open.id }, orderBy: { date: "desc" } }) : [];
  return { ...r, open, txs, balanceCents: open ? await cashSessionBalanceCents(db, open.id) : null };
}

// ── Bancos ───────────────────────────────────────────────────
export const bankSchema = z.object({
  name: z.string().min(1).max(80),
  bankName: z.string().min(1, "Indica el banco.").max(80),
  accountNumber: z.string().min(4, "Número de cuenta no válido.").max(30),
  currency: z.enum(["DOP", "USD"]).default("DOP"),
  openingBalance: z.coerce.number().default(0),
  branchId: z.string().optional(),
});

export async function createBankAccount(ctx: Ctx, input: z.infer<typeof bankSchema>) {
  assertCan(ctx, "finance.bank");
  if (input.branchId) assertBranch(ctx, input.branchId);
  const a = await db.bankAccount.create({ data: { ...input, openingBalance: fromCents(toCents(input.openingBalance)) } });
  await audit(db, ctx, { action: "create", entity: "bank_account", entityId: a.id, summary: `${a.bankName} ${a.accountNumber.slice(-4)}` });
  return a;
}

export async function listBankAccounts(ctx: Ctx) {
  assertCan(ctx, "finance.read");
  const accs = await db.bankAccount.findMany({ where: { active: true, ...(ctx.allBranches ? {} : { OR: [{ branchId: null }, { branchId: { in: ctx.branchIds } }] }) }, orderBy: { name: "asc" } });
  return Promise.all(accs.map(async (a) => ({ ...a, balanceCents: await bankBalanceCents(db, a.id), unreconciled: await db.transaction.count({ where: { bankAccountId: a.id, reconciled: false, voidedAt: null } }) })));
}

export async function setReconciled(ctx: Ctx, transactionId: string, reconciled: boolean) {
  assertCan(ctx, "finance.bank");
  const t = await db.transaction.findUnique({ where: { id: transactionId } });
  if (!t?.bankAccountId) throw notFound("Movimiento bancario");
  assertBranch(ctx, t.branchId);
  await db.transaction.update({ where: { id: transactionId }, data: { reconciled, reconciledAt: reconciled ? new Date() : null } });
  await audit(db, ctx, { action: reconciled ? "reconcile" : "unreconcile", entity: "transaction", entityId: transactionId, branchId: t.branchId });
}

// ── Movimientos manuales ─────────────────────────────────────
export const movementSchema = z.object({
  direction: z.enum(["IN", "OUT"]),
  kind: z.enum(["INCOME", "ADJUSTMENT"]).default("INCOME"),
  amount: z.coerce.number().positive("Debe ser mayor que cero."),
  description: z.string().min(3, "Describe el movimiento.").max(200),
  category: z.string().max(40).optional(),
  cashRegisterId: z.string().optional(),
  bankAccountId: z.string().optional(),
  reference: z.string().max(100).optional(),
});

export async function recordMovement(ctx: Ctx, input: z.infer<typeof movementSchema>) {
  assertCan(ctx, input.cashRegisterId ? "finance.cash" : "finance.bank");
  return db.$transaction(async (tx) => {
    const target = await resolveMoneyTarget(tx, ctx, input.cashRegisterId ? "CASH" : "TRANSFER", input);
    const cents = toCents(input.amount);
    if (input.direction === "OUT") await assertFunds(tx, target, cents);
    const type = input.direction === "IN" ? (input.kind === "ADJUSTMENT" ? "ADJUSTMENT_IN" : "INCOME") : input.kind === "ADJUSTMENT" ? "ADJUSTMENT_OUT" : "EXPENSE";
    const t = await tx.transaction.create({
      data: { type, amount: fromCents(cents), description: input.description, category: input.category ?? (input.kind === "ADJUSTMENT" ? "ADJUSTMENT" : "OTHER"), branchId: target.branchId ?? (await homeBranchId(tx, ctx)), cashRegisterId: target.cashRegisterId, cashSessionId: target.cashSessionId, bankAccountId: target.bankAccountId, reference: input.reference, createdById: ctx.userId },
    });
    await audit(tx, ctx, { action: "create", entity: "transaction", entityId: t.id, branchId: t.branchId, after: t });
    return t;
  });
}

export const transferSchema = z.object({
  amount: z.coerce.number().positive("Debe ser mayor que cero."),
  fromCashRegisterId: z.string().optional(),
  fromBankAccountId: z.string().optional(),
  toCashRegisterId: z.string().optional(),
  toBankAccountId: z.string().optional(),
  description: z.string().max(200).optional(),
});

/** Transferencia entre cajas y bancos (p.ej. depósito del efectivo del día). Dos movimientos enlazados. */
export async function transferFunds(ctx: Ctx, input: z.infer<typeof transferSchema>) {
  assertCan(ctx, "finance.cash");
  assertCan(ctx, "finance.bank");
  const from = { cashRegisterId: input.fromCashRegisterId, bankAccountId: input.fromBankAccountId };
  const to = { cashRegisterId: input.toCashRegisterId, bankAccountId: input.toBankAccountId };
  if (!!from.cashRegisterId === !!from.bankAccountId || !!to.cashRegisterId === !!to.bankAccountId) throw invalid("Indica un origen y un destino.");
  if ((from.cashRegisterId && from.cashRegisterId === to.cashRegisterId) || (from.bankAccountId && from.bankAccountId === to.bankAccountId)) throw invalid("El origen y el destino deben ser distintos.");
  return db.$transaction(async (tx) => {
    const src = await resolveMoneyTarget(tx, ctx, from.cashRegisterId ? "CASH" : "TRANSFER", from);
    const dst = await resolveMoneyTarget(tx, ctx, to.cashRegisterId ? "CASH" : "TRANSFER", to);
    const cents = toCents(input.amount);
    await assertFunds(tx, src, cents);
    const group = randomUUID();
    const desc = input.description ?? "Transferencia entre cuentas";
    const amount = fromCents(cents);
    await tx.transaction.create({ data: { type: "TRANSFER_OUT", amount, description: desc, category: "TRANSFER", branchId: src.branchId ?? dst.branchId ?? (await homeBranchId(tx, ctx)), cashRegisterId: src.cashRegisterId, cashSessionId: src.cashSessionId, bankAccountId: src.bankAccountId, transferGroupId: group, createdById: ctx.userId } });
    await tx.transaction.create({ data: { type: "TRANSFER_IN", amount, description: desc, category: "TRANSFER", branchId: dst.branchId ?? src.branchId ?? (await homeBranchId(tx, ctx)), cashRegisterId: dst.cashRegisterId, cashSessionId: dst.cashSessionId, bankAccountId: dst.bankAccountId, transferGroupId: group, createdById: ctx.userId } });
    await audit(tx, ctx, { action: "transfer", entity: "transaction", entityId: group, summary: `${amount}` });
  });
}

/** Anula un movimiento manual (los de ventas, gastos y CxP se anulan desde su origen). */
export async function voidTransaction(ctx: Ctx, id: string, reason: string) {
  assertCan(ctx, "finance.void");
  if (!reason?.trim()) throw invalid("Indica el motivo.");
  await db.$transaction(async (tx) => {
    const t = await tx.transaction.findUnique({ where: { id }, include: { cashSession: true } });
    if (!t || t.voidedAt) throw notFound("Movimiento");
    assertBranch(ctx, t.branchId);
    if (t.salePaymentId || t.expenseId || t.payablePaymentId) throw invalid("Este movimiento proviene de una venta, gasto o pago a proveedor: anúlalo desde su origen.");
    if (t.cashSession?.closedAt) throw invalid("La caja de este movimiento ya está cerrada.");
    const where = t.transferGroupId ? { transferGroupId: t.transferGroupId } : { id };
    await tx.transaction.updateMany({ where, data: { voidedAt: new Date(), voidReason: reason } });
    await audit(tx, ctx, { action: "void", entity: "transaction", entityId: id, branchId: t.branchId, summary: reason, before: t });
  });
}

export async function listTransactions(ctx: Ctx, f: { from?: Date; to?: Date; bankAccountId?: string; cashRegisterId?: string; type?: "IN" | "OUT"; page?: number }) {
  assertCan(ctx, "finance.read");
  const where: Prisma.TransactionWhereInput = {
    ...branchScope(ctx),
    ...(f.bankAccountId ? { bankAccountId: f.bankAccountId } : {}),
    ...(f.cashRegisterId ? { cashRegisterId: f.cashRegisterId } : {}),
    ...(f.type === "IN" ? { type: { in: ["INCOME", "TRANSFER_IN", "ADJUSTMENT_IN"] } } : f.type === "OUT" ? { type: { in: ["EXPENSE", "TRANSFER_OUT", "ADJUSTMENT_OUT"] } } : {}),
    ...(f.from || f.to ? { date: { ...(f.from ? { gte: f.from } : {}), ...(f.to ? { lte: f.to } : {}) } } : {}),
  };
  const page = f.page ?? 1;
  const [rows, total] = await Promise.all([
    db.transaction.findMany({ where, orderBy: { date: "desc" }, skip: (page - 1) * 50, take: 50, include: { cashRegister: { select: { name: true } }, bankAccount: { select: { name: true, bankName: true } } } }),
    db.transaction.count({ where }),
  ]);
  return { rows, total, page, pageSize: 50 };
}

// ── Gastos ───────────────────────────────────────────────────
export const expenseSchema = z.object({
  categoryId: z.string().min(1, "Selecciona la categoría."),
  costCenterId: z.string().optional(),
  branchId: z.string().min(1, "Selecciona la sucursal."),
  supplierId: z.string().optional(),
  vehicleId: z.string().optional(),
  description: z.string().min(3, "Describe el gasto.").max(200),
  amount: z.coerce.number().positive("Debe ser mayor que cero."),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha no válida."),
  payNow: z.enum(["CASH", "BANK", "LATER"]),
  cashRegisterId: z.string().optional(),
  bankAccountId: z.string().optional(),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  reference: z.string().max(100).optional(),
  vehicleCostCategory: z.enum(["TRANSPORT", "CUSTOMS", "TAXES", "REPAIR", "PREPARATION", "OTHER"]).optional(),
});

export async function recordExpense(ctx: Ctx, input: z.infer<typeof expenseSchema>) {
  assertCan(ctx, "expenses.manage");
  assertBranch(ctx, input.branchId);
  if (input.payNow === "LATER" && !input.supplierId) throw invalid("Para registrar un gasto por pagar indica el proveedor.");
  const exp = await db.$transaction(async (tx) => {
    const cents = toCents(input.amount);
    const amount = fromCents(cents);
    const date = new Date(`${input.date}T12:00:00-04:00`);
    const e = await tx.expense.create({
      data: {
        categoryId: input.categoryId, costCenterId: input.costCenterId, branchId: input.branchId, supplierId: input.supplierId, vehicleId: input.vehicleId,
        description: input.description, amount, date, status: input.payNow === "LATER" ? "PENDING" : "PAID", reference: input.reference, createdById: ctx.userId,
      },
    });
    if (input.payNow === "LATER") {
      await tx.accountPayable.create({ data: { supplierId: input.supplierId!, expenseId: e.id, description: input.description, amount, balance: amount, dueDate: input.dueDate ? new Date(`${input.dueDate}T23:59:59-04:00`) : null } });
    } else {
      const target = await resolveMoneyTarget(tx, ctx, input.payNow === "CASH" ? "CASH" : "TRANSFER", input);
      await assertFunds(tx, target, cents);
      await tx.transaction.create({ data: { type: "EXPENSE", amount, date, description: input.description, category: "EXPENSE", branchId: input.branchId, cashRegisterId: target.cashRegisterId, cashSessionId: target.cashSessionId, bankAccountId: target.bankAccountId, expenseId: e.id, reference: input.reference, createdById: ctx.userId } });
    }
    // Gasto imputable a un vehículo: aumenta su costo real.
    if (input.vehicleId) {
      await addVehicleCostTx(tx, ctx, { vehicleId: input.vehicleId, category: input.vehicleCostCategory ?? "OTHER", description: input.description, amount: input.amount, date, supplierId: input.supplierId, expenseId: e.id });
    }
    await audit(tx, ctx, { action: "create", entity: "expense", entityId: e.id, branchId: e.branchId, summary: `${input.description} · ${amount}`, after: e });
    return e;
  });
  await emit("EXPENSE_RECORDED", { entityType: "expense", entityId: exp.id, branchId: exp.branchId, title: `Gasto registrado: ${exp.description} (RD$ ${exp.amount})`, link: `/app/finanzas/gastos`, actorId: ctx.userId });
  return exp;
}

export async function voidExpense(ctx: Ctx, id: string, reason: string) {
  assertCan(ctx, "finance.void");
  if (!reason?.trim()) throw invalid("Indica el motivo.");
  await db.$transaction(async (tx) => {
    const e = await tx.expense.findUnique({ where: { id }, include: { transaction: { include: { cashSession: true } }, payable: { include: { payments: true } }, vehicleCost: true, vehicle: true } });
    if (!e || e.status === "VOID") throw notFound("Gasto");
    assertBranch(ctx, e.branchId);
    if (e.transaction?.cashSession?.closedAt) throw invalid("El gasto se pagó desde una caja ya cerrada. Registra un ajuste de entrada en la caja actual.");
    if (e.payable && e.payable.payments.length) throw invalid("El gasto ya tiene pagos al proveedor registrados.");
    if (e.vehicle && ["SOLD", "DELIVERED"].includes(e.vehicle.status)) throw invalid("El vehículo asociado ya fue vendido: su costo quedó cerrado.");
    await tx.expense.update({ where: { id }, data: { status: "VOID", voidedAt: new Date(), voidReason: reason } });
    if (e.transaction) await tx.transaction.update({ where: { id: e.transaction.id }, data: { voidedAt: new Date(), voidReason: reason } });
    if (e.payable) await tx.accountPayable.update({ where: { id: e.payable.id }, data: { status: "VOID", balance: 0 } });
    if (e.vehicleCost) {
      await tx.vehicleCost.update({ where: { id: e.vehicleCost.id }, data: { voidedAt: new Date(), voidReason: reason } });
      const { recomputeVehicleCost } = await import("../inventory/vehicles");
      await recomputeVehicleCost(tx, e.vehicleCost.vehicleId);
    }
    await audit(tx, ctx, { action: "void", entity: "expense", entityId: id, branchId: e.branchId, summary: reason });
  });
}

export async function listExpenses(ctx: Ctx, f: { from?: Date; to?: Date; categoryId?: string }) {
  assertCan(ctx, "finance.read");
  return db.expense.findMany({
    where: { ...branchScope(ctx), ...(f.categoryId ? { categoryId: f.categoryId } : {}), ...(f.from || f.to ? { date: { ...(f.from ? { gte: f.from } : {}), ...(f.to ? { lte: f.to } : {}) } } : {}) },
    orderBy: { date: "desc" },
    take: 300,
    include: { category: true, costCenter: true, supplier: { select: { name: true } }, vehicle: { select: { id: true, code: true } }, branch: { select: { name: true } } },
  });
}

// ── Cuentas por pagar ────────────────────────────────────────
export const payableSchema = z.object({
  supplierId: z.string().min(1, "Selecciona el proveedor."),
  description: z.string().min(3).max(200),
  amount: z.coerce.number().positive(),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

export async function createPayable(ctx: Ctx, input: z.infer<typeof payableSchema>) {
  assertCan(ctx, "payables.manage");
  const amount = fromCents(toCents(input.amount));
  const p = await db.accountPayable.create({ data: { supplierId: input.supplierId, description: input.description, amount, balance: amount, dueDate: input.dueDate ? new Date(`${input.dueDate}T23:59:59-04:00`) : null } });
  await audit(db, ctx, { action: "create", entity: "account_payable", entityId: p.id, after: p });
  return p;
}

export const payPayableSchema = z.object({
  payableId: z.string().min(1),
  amount: z.coerce.number().positive("Debe ser mayor que cero."),
  method: z.enum(["CASH", "TRANSFER", "CHECK", "CARD"]),
  cashRegisterId: z.string().optional(),
  bankAccountId: z.string().optional(),
  reference: z.string().max(100).optional(),
});

export async function payPayable(ctx: Ctx, input: z.infer<typeof payPayableSchema>) {
  assertCan(ctx, "payables.manage");
  return db.$transaction(async (tx) => {
    const ap = await tx.accountPayable.findUnique({ where: { id: input.payableId }, include: { supplier: true } });
    if (!ap || ap.status === "VOID" || ap.status === "PAID") throw invalid("La cuenta por pagar no tiene saldo pendiente.");
    const cents = toCents(input.amount);
    if (cents > toCents(ap.balance)) throw invalid(`El pago supera el saldo (RD$ ${ap.balance}).`);
    const target = await resolveMoneyTarget(tx, ctx, input.method, input);
    await assertFunds(tx, target, cents);
    const amount = fromCents(cents);
    const upd = await tx.accountPayable.updateMany({ where: { id: ap.id, balance: { gte: amount } }, data: { balance: { decrement: amount } } });
    if (!upd.count) throw conflict("El saldo cambió mientras tanto.");
    const after = await tx.accountPayable.findUniqueOrThrow({ where: { id: ap.id } });
    await tx.accountPayable.update({ where: { id: ap.id }, data: { status: toCents(after.balance) === 0 ? "PAID" : "PARTIAL" } });
    if (ap.expenseId && toCents(after.balance) === 0) await tx.expense.update({ where: { id: ap.expenseId }, data: { status: "PAID" } });
    const pay = await tx.payablePayment.create({ data: { payableId: ap.id, amount, method: input.method, reference: input.reference, createdById: ctx.userId } });
    await tx.transaction.create({ data: { type: "EXPENSE", amount, description: `Pago a ${ap.supplier.name}: ${ap.description}`, category: "AP_PAYMENT", branchId: target.branchId ?? (await homeBranchId(tx, ctx)), cashRegisterId: target.cashRegisterId, cashSessionId: target.cashSessionId, bankAccountId: target.bankAccountId, payablePaymentId: pay.id, reference: input.reference, createdById: ctx.userId } });
    await audit(tx, ctx, { action: "pay", entity: "account_payable", entityId: ap.id, summary: `${amount} a ${ap.supplier.name}` });
    return pay;
  });
}

export async function listPayables(ctx: Ctx, open = true) {
  assertCan(ctx, "finance.read");
  return db.accountPayable.findMany({
    where: open ? { status: { in: ["OPEN", "PARTIAL"] } } : {},
    orderBy: [{ dueDate: { sort: "asc", nulls: "last" } }],
    take: 300,
    include: { supplier: { select: { id: true, name: true } }, purchase: { select: { id: true, number: true } }, payments: { orderBy: { paidAt: "desc" } } },
  });
}

export async function listReceivables(ctx: Ctx, open = true) {
  assertCan(ctx, "finance.read");
  return db.accountReceivable.findMany({
    where: { ...(open ? { status: { in: ["OPEN", "PARTIAL"] } } : {}), ...(ctx.allBranches ? {} : { sale: { branchId: { in: ctx.branchIds } } }) },
    orderBy: [{ dueDate: { sort: "asc", nulls: "last" } }],
    take: 300,
    include: { customer: { select: { id: true, firstName: true, lastName: true, phone: true } }, sale: { select: { id: true, number: true, seller: { select: { name: true } } } } },
  });
}

export async function financeLookups(ctx: Ctx) {
  const [registers, banks, categories, costCenters, suppliers, branches] = await Promise.all([
    db.cashRegister.findMany({ where: { active: true, ...branchScope(ctx) }, include: { sessions: { where: { closedAt: null }, select: { id: true } } }, orderBy: { name: "asc" } }),
    db.bankAccount.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
    db.expenseCategory.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
    db.costCenter.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
    db.supplier.findMany({ where: { active: true }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    db.branch.findMany({ where: { active: true, ...(ctx.allBranches ? {} : { id: { in: ctx.branchIds } }) }, orderBy: { name: "asc" } }),
  ]);
  return {
    // Cajas abiertas primero: son las que pueden recibir o entregar efectivo.
    registers: [...registers].sort((a, b) => b.sessions.length - a.sessions.length).map((r) => ({ value: r.id, label: `${r.name}${r.sessions.length ? "" : " (cerrada)"}` })),
    banks: banks.map((b) => ({ value: b.id, label: `${b.name} · ${b.bankName} ••${b.accountNumber.slice(-4)}` })),
    categories: categories.map((c) => ({ value: c.id, label: c.name })),
    costCenters: costCenters.map((c) => ({ value: c.id, label: c.name })),
    suppliers: suppliers.map((s) => ({ value: s.id, label: s.name })),
    branches: branches.map((b) => ({ value: b.id, label: b.name })),
  };
}
