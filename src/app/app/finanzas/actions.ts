"use server";

import { z } from "zod";
import { action, zs } from "@/server/action";
import {
  closeCashSession, createBankAccount, createCashRegister, createPayable, bankSchema, expenseSchema, movementSchema, openCashSession,
  payPayable, payPayableSchema, payableSchema, recordExpense, recordMovement, setReconciled, transferFunds, transferSchema,
  voidExpense, voidTransaction,
} from "@/server/modules/finance/service";
import { fromCents } from "@/lib/money";
import { money } from "@/lib/format";

export const createRegisterAction = action(z.object({ branchId: zs.id, name: zs.text(60) }), async (ctx, d) => {
  await createCashRegister(ctx, d.branchId, d.name);
  return { message: "Caja creada." };
});

export const openSessionAction = action(z.object({ cashRegisterId: zs.id, openingAmount: zs.money }), async (ctx, d) => {
  await openCashSession(ctx, d.cashRegisterId, d.openingAmount);
  return { message: "Caja abierta." };
});

export const closeSessionAction = action(z.object({ sessionId: zs.id, countedAmount: zs.money, notes: zs.optText(300) }), async (ctx, d) => {
  const r = await closeCashSession(ctx, d.sessionId, d.countedAmount, d.notes);
  const diff = r.difference === 0 ? "sin diferencia" : `diferencia de ${money(fromCents(r.difference))}`;
  return { message: `Caja cerrada: esperado ${money(fromCents(r.expected))}, contado ${money(fromCents(r.counted))}, ${diff}.` };
});

export const createBankAction = action(bankSchema, async (ctx, d) => {
  await createBankAccount(ctx, d);
  return { message: "Cuenta bancaria registrada." };
});

export const reconcileAction = action(z.object({ id: zs.id, reconciled: z.enum(["true", "false"]) }), async (ctx, d) => {
  await setReconciled(ctx, d.id, d.reconciled === "true");
  return { message: d.reconciled === "true" ? "Movimiento conciliado." : "Conciliación revertida." };
});

export const movementAction = action(movementSchema, async (ctx, d) => {
  await recordMovement(ctx, d);
  return { message: "Movimiento registrado." };
});

export const transferAction = action(transferSchema, async (ctx, d) => {
  await transferFunds(ctx, d);
  return { message: "Transferencia registrada." };
});

export const voidTransactionAction = action(z.object({ id: zs.id, reason: zs.text(300) }), async (ctx, d) => {
  await voidTransaction(ctx, d.id, d.reason);
  return { message: "Movimiento anulado." };
});

export const expenseAction = action(expenseSchema, async (ctx, d) => {
  await recordExpense(ctx, d);
  return { message: d.payNow === "LATER" ? "Gasto registrado como cuenta por pagar." : "Gasto registrado y pagado." };
});

export const voidExpenseAction = action(z.object({ id: zs.id, reason: zs.text(300) }), async (ctx, d) => {
  await voidExpense(ctx, d.id, d.reason);
  return { message: "Gasto anulado." };
});

export const createPayableAction = action(payableSchema, async (ctx, d) => {
  await createPayable(ctx, d);
  return { message: "Cuenta por pagar registrada." };
});

export const payPayableAction = action(payPayableSchema, async (ctx, d) => {
  await payPayable(ctx, d);
  return { message: "Pago al proveedor registrado." };
});
