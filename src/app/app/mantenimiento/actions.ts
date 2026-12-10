"use server";

import { z } from "zod";
import { redirect } from "next/navigation";
import { action, zs } from "@/server/action";
import { addMaintenanceItem, cancelMaintenance, completeMaintenance, createMaintenanceOrder, itemSchema, maintenanceSchema, startMaintenance } from "@/server/modules/maintenance/service";

export const createOrderAction = action(maintenanceSchema, async (ctx, d) => {
  const o = await createMaintenanceOrder(ctx, d);
  redirect(`/app/mantenimiento/${o.id}`);
});

export const addItemAction = action(itemSchema, async (ctx, d) => {
  await addMaintenanceItem(ctx, d);
  return { message: "Concepto agregado." };
});

export const startOrderAction = action(z.object({ id: zs.id }), async (ctx, d) => {
  await startMaintenance(ctx, d.id);
  return { message: "Orden en proceso." };
});

export const completeOrderAction = action(z.object({ id: zs.id, createPayable: zs.bool }), async (ctx, d) => {
  await completeMaintenance(ctx, d.id, { createPayable: d.createPayable });
  return { message: "Orden completada. El costo se cargó al vehículo." };
});

export const cancelOrderAction = action(z.object({ id: zs.id }), async (ctx, d) => {
  await cancelMaintenance(ctx, d.id);
  return { message: "Orden cancelada." };
});
