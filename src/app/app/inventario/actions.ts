"use server";

import { z } from "zod";
import { redirect } from "next/navigation";
import { action, zs } from "@/server/action";
import { invalid } from "@/server/errors";
import {
  addVehicleCost, changeVehiclePrice, changeVehicleStatus, costSchema, createVehicle, transferVehicle,
  updateVehicle, vehicleSchema, voidVehicleCost,
} from "@/server/modules/inventory/vehicles";
import { removeImage, setCoverImage, uploadVehicleDocument, uploadVehicleImages } from "@/server/modules/inventory/media";
import { cancelReservation, reservationSchema, reserveVehicle } from "@/server/modules/sales/reservations";
import type { VehicleStatus } from "@/generated/prisma/client";

export const createVehicleAction = action(vehicleSchema, async (ctx, data) => {
  const v = await createVehicle(ctx, data);
  redirect(`/app/inventario/${v.id}`);
});

export const updateVehicleAction = action(vehicleSchema.omit({ status: true, listPrice: true, minPrice: true, branchId: true }).extend({ id: zs.id }), async (ctx, { id, ...data }) => {
  await updateVehicle(ctx, id, data);
  redirect(`/app/inventario/${id}`);
});

export const changeStatusAction = action(z.object({ id: zs.id, to: z.string().min(1, "Elige el nuevo estado."), note: zs.optText(500) }), async (ctx, d) => {
  await changeVehicleStatus(ctx, d.id, d.to as VehicleStatus, d.note);
  return { message: "Estado actualizado." };
});

export const changePriceAction = action(z.object({ id: zs.id, listPrice: zs.positiveMoney, minPrice: zs.optMoney, reason: zs.optText(300) }), async (ctx, d) => {
  if (d.minPrice !== undefined && d.minPrice > d.listPrice) throw invalid("El precio mínimo no puede superar el precio de venta.");
  await changeVehiclePrice(ctx, d.id, d.listPrice, d.minPrice, d.reason);
  return { message: "Precio actualizado y registrado en el historial." };
});

export const transferAction = action(z.object({ id: zs.id, toBranchId: zs.id, note: zs.optText(500) }), async (ctx, d) => {
  await transferVehicle(ctx, d.id, d.toBranchId, d.note);
  return { message: "Traslado registrado." };
});

export const addCostAction = action(costSchema, async (ctx, d) => {
  await addVehicleCost(ctx, d);
  return { message: "Costo agregado." };
});

export const voidCostAction = action(z.object({ costId: zs.id, reason: zs.text(300) }), async (ctx, d) => {
  await voidVehicleCost(ctx, d.costId, d.reason);
  return { message: "Costo anulado." };
});

const fileList = z.preprocess((v) => (Array.isArray(v) ? v : v ? [v] : []), z.array(z.instanceof(File)));

export const uploadImagesAction = action(z.object({ vehicleId: zs.id, files: fileList }), async (ctx, d) => {
  const n = await uploadVehicleImages(ctx, d.vehicleId, d.files);
  return { message: `${n} foto(s) subidas.` };
});

export const coverImageAction = action(z.object({ imageId: zs.id }), async (ctx, d) => {
  await setCoverImage(ctx, d.imageId);
});

export const removeImageAction = action(z.object({ imageId: zs.id }), async (ctx, d) => {
  await removeImage(ctx, d.imageId);
});

export const uploadDocumentAction = action(
  z.object({ vehicleId: zs.id, type: z.string().min(1), name: zs.optText(150), file: z.instanceof(File, { message: "Selecciona un archivo." }) }),
  async (ctx, d) => {
    if (d.file.size === 0) throw invalid("Selecciona un archivo.");
    await uploadVehicleDocument(ctx, d.vehicleId, d.type, d.name ?? "", d.file);
    return { message: "Documento agregado al expediente." };
  },
);

export const reserveAction = action(reservationSchema, async (ctx, d) => {
  await reserveVehicle(ctx, d);
  return { message: "Vehículo reservado." };
});

export const cancelReservationAction = action(z.object({ id: zs.id, note: zs.optText(300) }), async (ctx, d) => {
  await cancelReservation(ctx, d.id, d.note);
  return { message: "Reserva cancelada." };
});
