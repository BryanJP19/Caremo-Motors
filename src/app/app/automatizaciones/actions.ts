"use server";

import { z } from "zod";
import { action, zs } from "@/server/action";
import { assertCan } from "@/server/rbac/guard";
import { updateAutomationRule } from "@/server/modules/admin/service";
import { runScheduled } from "@/server/automation/engine";
import { db } from "@/server/db";
import { audit } from "@/server/audit";
import { invalid, notFound } from "@/server/errors";

/**
 * Guarda activación y parámetros simples (números, textos y sí/no) de una regla.
 * Solo se aceptan claves que la regla ya tiene: no se pueden inyectar parámetros nuevos.
 */
export const saveRuleAction = action(z.object({ id: zs.id, enabled: zs.bool }).catchall(z.unknown()), async (ctx, d) => {
  const rule = await db.automationRule.findUnique({ where: { id: d.id } });
  if (!rule) throw notFound("Regla");
  const current = (rule.config ?? {}) as Record<string, unknown>;
  const next: Record<string, unknown> = { ...current };
  for (const [k, v] of Object.entries(current)) {
    const field = `cfg_${k}`;
    if (typeof v === "boolean") next[k] = d[field] === "on" || d[field] === true;
    else if (typeof v === "number") {
      if (d[field] === undefined) continue;
      const n = Number(d[field]);
      if (!Number.isFinite(n) || n < 0 || n > 10_000) throw invalid(`Valor no válido para ${k}.`);
      next[k] = n;
    } else if (typeof v === "string" && typeof d[field] === "string") next[k] = String(d[field]).slice(0, 300);
  }
  await updateAutomationRule(ctx, d.id, { enabled: d.enabled, config: next });
  return { message: "Regla guardada." };
});

export const runNowAction = action(z.object({ trigger: z.string().regex(/^SCHEDULE_[A-Z_]+$/) }), async (ctx, d) => {
  assertCan(ctx, "automations.manage");
  const n = await runScheduled([d.trigger]);
  await audit(db, ctx, { action: "run", entity: "automation_rule", entityId: d.trigger, summary: `Ejecución manual (${n} regla(s))` });
  return { message: n ? "Ejecutada. Revisa el historial." : "La regla está desactivada." };
});
