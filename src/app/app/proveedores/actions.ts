"use server";

import { z } from "zod";
import { redirect } from "next/navigation";
import { action, zs } from "@/server/action";
import { addSupplierContact, createSupplier, supplierSchema, updateSupplier } from "@/server/modules/purchases/service";

export const createSupplierAction = action(supplierSchema, async (ctx, d) => {
  const s = await createSupplier(ctx, d);
  redirect(`/app/proveedores/${s.id}`);
});

export const updateSupplierAction = action(supplierSchema.extend({ id: zs.id, active: zs.bool }), async (ctx, { id, ...d }) => {
  await updateSupplier(ctx, id, d);
  return { message: "Proveedor actualizado." };
});

export const addContactAction = action(
  z.object({ supplierId: zs.id, name: zs.text(120), role: zs.optText(80), phone: zs.phone, email: zs.optEmail }),
  async (ctx, { supplierId, ...c }) => {
    await addSupplierContact(ctx, supplierId, c);
    return { message: "Contacto agregado." };
  },
);
