"use server";

import { z } from "zod";
import { redirect } from "next/navigation";
import { action, zs } from "@/server/action";
import {
  cancelSale, createQuotation, createSale, deliverSale, markQuotation, paymentSchema, quotationSchema, recordPayment, saleSchema,
  setCommissionStatus, voidPayment,
} from "@/server/modules/sales/service";

export const createQuotationAction = action(quotationSchema, async (ctx, d) => {
  const q = await createQuotation(ctx, d);
  redirect(`/app/ventas/cotizaciones/${q.id}`);
});

export const markQuotationAction = action(z.object({ id: zs.id, status: z.enum(["SENT", "ACCEPTED", "REJECTED"]) }), async (ctx, d) => {
  await markQuotation(ctx, d.id, d.status);
  return { message: "Cotización actualizada." };
});

export const createSaleAction = action(saleSchema, async (ctx, d) => {
  const s = await createSale(ctx, d);
  redirect(`/app/ventas/${s.id}`);
});

export const recordPaymentAction = action(paymentSchema, async (ctx, d) => {
  const p = await recordPayment(ctx, d);
  return { message: `Pago registrado con el recibo ${p.receiptNumber}.` };
});

export const voidPaymentAction = action(z.object({ id: zs.id, reason: zs.text(300) }), async (ctx, d) => {
  await voidPayment(ctx, d.id, d.reason);
  return { message: "Pago anulado." };
});

export const deliverSaleAction = action(z.object({ id: zs.id, allowWithBalance: zs.bool, note: zs.optText(300) }), async (ctx, d) => {
  await deliverSale(ctx, d.id, { allowWithBalance: d.allowWithBalance, note: d.note });
  return { message: "Entrega registrada." };
});

export const cancelSaleAction = action(z.object({ id: zs.id, reason: zs.text(500) }), async (ctx, d) => {
  await cancelSale(ctx, d.id, d.reason);
  return { message: "Venta anulada. El vehículo volvió a estar disponible." };
});

export const commissionStatusAction = action(z.object({ id: zs.id, status: z.enum(["APPROVED", "PAID"]) }), async (ctx, d) => {
  await setCommissionStatus(ctx, d.id, d.status);
});
