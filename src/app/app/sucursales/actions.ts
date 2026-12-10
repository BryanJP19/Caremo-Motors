"use server";

import { z } from "zod";
import { action, zs } from "@/server/action";
import { saveBranch } from "@/server/modules/admin/service";

const branchSchema = z.object({
  id: zs.optId,
  code: z.string().min(2, "Código muy corto.").max(10).regex(/^[A-Z0-9-]+$/, "Usa mayúsculas, números y guiones."),
  name: zs.text(80),
  address: zs.optText(200),
  city: zs.optText(80),
  phone: zs.phone,
  active: zs.bool,
});

export const saveBranchAction = action(branchSchema, async (ctx, d) => {
  await saveBranch(ctx, { ...d, active: d.id ? d.active : true });
  return { message: d.id ? "Sucursal actualizada." : "Sucursal creada." };
});
