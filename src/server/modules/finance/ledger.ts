import { db, type Tx, type DbOrTx } from "../../db";
import { assertBranch, type Ctx } from "../../rbac/guard";
import { invalid, notFound } from "../../errors";
import { fromCents, sumCents, toCents } from "@/lib/money";
import type { PaymentMethod, TransactionType } from "@/generated/prisma/client";

export const INFLOW: TransactionType[] = ["INCOME", "TRANSFER_IN", "ADJUSTMENT_IN"];

export type MoneyTarget = { cashRegisterId?: string | null; bankAccountId?: string | null };

/** Valida el destino/origen del dinero según el método de pago. */
export async function resolveMoneyTarget(tx: Tx, ctx: Ctx, method: PaymentMethod, t: MoneyTarget) {
  if (method === "TRADE_IN") return { branchId: null, cashRegisterId: null, cashSessionId: null, bankAccountId: null, movesMoney: false };
  if (method === "CASH") {
    if (!t.cashRegisterId) throw invalid("Selecciona la caja para un pago en efectivo.");
    const reg = await tx.cashRegister.findUnique({ where: { id: t.cashRegisterId } });
    if (!reg?.active) throw notFound("Caja");
    assertBranch(ctx, reg.branchId);
    const session = await tx.cashSession.findFirst({ where: { cashRegisterId: reg.id, closedAt: null } });
    if (!session) throw invalid(`La caja "${reg.name}" está cerrada. Ábrela antes de registrar efectivo.`);
    return { branchId: reg.branchId, cashRegisterId: reg.id, cashSessionId: session.id, bankAccountId: null, movesMoney: true };
  }
  if (!t.bankAccountId) throw invalid("Selecciona la cuenta bancaria del movimiento.");
  const acc = await tx.bankAccount.findUnique({ where: { id: t.bankAccountId } });
  if (!acc?.active) throw notFound("Cuenta bancaria");
  if (acc.branchId) assertBranch(ctx, acc.branchId);
  return { branchId: acc.branchId, cashRegisterId: null, cashSessionId: null, bankAccountId: acc.id, movesMoney: true };
}

export async function cashSessionBalanceCents(dbx: DbOrTx, sessionId: string) {
  const s = await dbx.cashSession.findUniqueOrThrow({ where: { id: sessionId }, include: { transactions: { where: { voidedAt: null }, select: { type: true, amount: true } } } });
  const net = s.transactions.reduce((acc, t) => acc + (INFLOW.includes(t.type) ? 1 : -1) * toCents(t.amount), 0);
  return toCents(s.openingAmount) + net;
}

export async function bankBalanceCents(dbx: DbOrTx, bankAccountId: string) {
  const acc = await dbx.bankAccount.findUniqueOrThrow({ where: { id: bankAccountId } });
  const txs = await dbx.transaction.groupBy({ by: ["type"], where: { bankAccountId, voidedAt: null }, _sum: { amount: true } });
  const net = txs.reduce((acc2, t) => acc2 + (INFLOW.includes(t.type) ? 1 : -1) * toCents(t._sum.amount), 0);
  return toCents(acc.openingBalance) + net;
}

/** Comprueba que haya fondos para una salida de efectivo. */
export async function assertFunds(tx: Tx, target: { cashSessionId: string | null; bankAccountId: string | null }, amountCents: number) {
  if (target.cashSessionId) {
    const bal = await cashSessionBalanceCents(tx, target.cashSessionId);
    if (bal < amountCents) throw invalid(`Fondos insuficientes en caja (disponible: RD$ ${fromCents(bal)}).`);
  }
}

export function sumByType(rows: { type: TransactionType; amount: unknown }[]) {
  const inflow = sumCents(rows.filter((r) => INFLOW.includes(r.type)).map((r) => r.amount as string));
  const outflow = sumCents(rows.filter((r) => !INFLOW.includes(r.type)).map((r) => r.amount as string));
  return { inflow, outflow, net: inflow - outflow };
}

export { db };
