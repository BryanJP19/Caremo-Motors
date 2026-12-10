"use server";

import { z } from "zod";
import { redirect } from "next/navigation";
import { action, zs } from "@/server/action";
import {
  activitySchema, assignLead, completeActivity, createCustomer, createLead, createOpportunity, customerSchema, leadSchema, logActivity,
  moveOpportunity, opportunitySchema, updateCustomer, updateLeadStatus,
} from "@/server/modules/crm/service";
import { STAGES } from "@/lib/labels";
import { invalid } from "@/server/errors";

// ── Clientes ────────────────────────────────────────────────
export const createCustomerAction = action(
  z.intersection(customerSchema, z.object({ allowDuplicate: zs.bool })),
  async (ctx, { allowDuplicate, ...d }) => {
    const c = await createCustomer(ctx, d, { allowDuplicate });
    redirect(`/app/clientes/${c.id}`);
  },
);

export const updateCustomerAction = action(z.intersection(customerSchema, z.object({ id: zs.id })), async (ctx, { id, ...d }) => {
  await updateCustomer(ctx, id, d);
  redirect(`/app/clientes/${id}`);
});

// ── Prospectos ──────────────────────────────────────────────
export const createLeadAction = action(leadSchema, async (ctx, d) => {
  const r = await createLead(ctx, d);
  redirect(`/app/crm/prospectos/${r.lead.id}`);
});

export const leadStatusAction = action(
  z.object({ id: zs.id, status: z.enum(["NEW", "CONTACTED", "QUALIFIED", "DISQUALIFIED"]), note: zs.optText(300) }),
  async (ctx, d) => {
    if (d.status === "DISQUALIFIED" && !d.note) throw invalid("Indica el motivo del descarte.");
    await updateLeadStatus(ctx, d.id, d.status, d.note);
    return { message: "Estado actualizado." };
  },
);

export const assignLeadAction = action(z.object({ id: zs.id, userId: zs.id }), async (ctx, d) => {
  await assignLead(ctx, d.id, d.userId);
  return { message: "Prospecto reasignado y vendedor notificado." };
});

// ── Oportunidades ───────────────────────────────────────────
export const createOpportunityAction = action(opportunitySchema, async (ctx, d) => {
  const o = await createOpportunity(ctx, d);
  redirect(`/app/crm/oportunidades/${o.id}`);
});

export const moveOpportunityAction = action(
  z.object({ id: zs.id, to: z.enum(STAGES), note: zs.optText(500) }),
  async (ctx, d) => {
    await moveOpportunity(ctx, d.id, d.to, d.note);
    return { message: "Etapa actualizada." };
  },
);

// ── Actividades ─────────────────────────────────────────────
export const logActivityAction = action(activitySchema, async (ctx, d) => {
  await logActivity(ctx, d);
  return { message: d.done ? "Actividad registrada." : "Seguimiento programado." };
});

export const completeActivityAction = action(z.object({ id: zs.id, outcome: zs.optText(500) }), async (ctx, d) => {
  await completeActivity(ctx, d.id, d.outcome);
  return { message: "Seguimiento completado." };
});
