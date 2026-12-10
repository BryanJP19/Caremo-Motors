"use server";

import { z } from "zod";
import { redirect } from "next/navigation";
import { action, zs } from "@/server/action";
import { createFinancingRequest, createInstitution, financingSchema, setFinancingStatus } from "@/server/modules/financing/service";

export const createFinancingAction = action(financingSchema, async (ctx, d) => {
  const f = await createFinancingRequest(ctx, d);
  redirect(`/app/financiamiento/${f.id}`);
});

export const financingStatusAction = action(
  z.object({ id: zs.id, to: z.enum(["SUBMITTED", "IN_REVIEW", "APPROVED", "REJECTED", "DISBURSED", "CANCELLED"]), note: zs.optText(500), nextActionAt: zs.optDate }),
  async (ctx, d) => {
    await setFinancingStatus(ctx, d.id, d.to, d.note, d.nextActionAt ? new Date(`${d.nextActionAt}T09:00:00-04:00`) : undefined);
    return { message: "Solicitud actualizada." };
  },
);

export const createInstitutionAction = action(
  z.object({ name: zs.text(100), type: z.enum(["BANK", "COOPERATIVE", "FINANCIERA"]), contactName: zs.optText(100), phone: zs.phone, email: zs.optEmail, defaultRate: z.coerce.number().min(0).max(100).optional() }),
  async (ctx, d) => {
    await createInstitution(ctx, d);
    return { message: "Entidad registrada." };
  },
);
