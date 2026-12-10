"use server";

import { z } from "zod";
import { redirect } from "next/navigation";
import { action, zs } from "@/server/action";
import {
  addPurchaseCost, approvePurchase, cancelPurchase, createPurchase, purchaseCostSchema, purchaseSchema, receivePurchase, rejectPurchase, submitPurchase,
} from "@/server/modules/purchases/service";

export const createPurchaseAction = action(purchaseSchema, async (ctx, d) => {
  const p = await createPurchase(ctx, d);
  redirect(`/app/adquisiciones/${p.id}`);
});

export const addPurchaseCostAction = action(purchaseCostSchema, async (ctx, d) => {
  await addPurchaseCost(ctx, d);
  return { message: "Costo agregado." };
});

const byId = z.object({ id: zs.id });

export const submitPurchaseAction = action(byId, async (ctx, d) => {
  const r = await submitPurchase(ctx, d.id);
  return { message: r === "APPROVED" ? "Adquisición aprobada: el vehículo ya está en inventario." : "Enviada a aprobación. Se notificó a los aprobadores." };
});

export const approvePurchaseAction = action(byId, async (ctx, d) => {
  await approvePurchase(ctx, d.id);
  return { message: "Adquisición aprobada: el vehículo ya está en inventario." };
});

export const rejectPurchaseAction = action(byId.extend({ reason: zs.text(500) }), async (ctx, d) => {
  await rejectPurchase(ctx, d.id, d.reason);
  return { message: "Adquisición rechazada." };
});

export const cancelPurchaseAction = action(byId.extend({ reason: zs.text(500) }), async (ctx, d) => {
  await cancelPurchase(ctx, d.id, d.reason);
  return { message: "Adquisición cancelada." };
});

export const receivePurchaseAction = action(byId, async (ctx, d) => {
  await receivePurchase(ctx, d.id);
  return { message: "Vehículo recibido en la sucursal." };
});
