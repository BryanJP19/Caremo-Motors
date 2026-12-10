"use server";

import { z } from "zod";
import { action, zs } from "@/server/action";
import { assertCan } from "@/server/rbac/guard";
import { settingsSchema, updateSequence, updateSettings } from "@/server/modules/admin/service";
import { db } from "@/server/db";
import { audit } from "@/server/audit";

export const settingsAction = action(settingsSchema, async (ctx, d) => {
  await updateSettings(ctx, d);
  return { message: "Configuración guardada." };
});

export const sequenceAction = action(
  z.object({ key: zs.id, prefix: z.string().min(1).max(8).regex(/^[A-Z0-9-]+$/, "Mayúsculas, números y guiones."), nextNumber: zs.int.min(1) }),
  async (ctx, d) => {
    await updateSequence(ctx, d.key, d.prefix, d.nextNumber);
    return { message: "Numeración actualizada." };
  },
);

const code = z.string().min(2).max(20).regex(/^[A-Z0-9_]+$/, "Mayúsculas, números y guion bajo.");

export const catalogAction = action(
  z.object({ kind: z.enum(["expense_category", "cost_center", "department"]), code: code.optional(), name: zs.text(80) }),
  async (ctx, d) => {
    assertCan(ctx, "settings.manage");
    const autoCode = d.code ?? d.name.toUpperCase().normalize("NFD").replace(/[^A-Z0-9]+/g, "_").replace(/(^_|_$)/g, "").slice(0, 20);
    const row =
      d.kind === "department" ? await db.department.create({ data: { name: d.name } })
      : d.kind === "cost_center" ? await db.costCenter.create({ data: { code: autoCode, name: d.name } })
      : await db.expenseCategory.create({ data: { code: autoCode, name: d.name } });
    await audit(db, ctx, { action: "create", entity: d.kind, entityId: row.id, summary: d.name });
    return { message: "Agregado." };
  },
);

export const toggleCatalogAction = action(z.object({ kind: z.enum(["expense_category", "cost_center"]), id: zs.id, active: z.enum(["true", "false"]) }), async (ctx, d) => {
  assertCan(ctx, "settings.manage");
  const active = d.active === "true";
  if (d.kind === "cost_center") await db.costCenter.update({ where: { id: d.id }, data: { active } });
  else await db.expenseCategory.update({ where: { id: d.id }, data: { active } });
  await audit(db, ctx, { action: active ? "enable" : "disable", entity: d.kind, entityId: d.id });
  return { message: active ? "Activado." : "Desactivado." };
});
