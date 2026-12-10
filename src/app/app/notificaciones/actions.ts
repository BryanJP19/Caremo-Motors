"use server";

import { z } from "zod";
import { action, zs } from "@/server/action";
import { db } from "@/server/db";

export const markReadAction = action(z.object({ id: zs.id }), async (ctx, d) => {
  // Solo las propias: el filtro por userId impide marcar notificaciones ajenas.
  await db.notification.updateMany({ where: { id: d.id, userId: ctx.userId, readAt: null }, data: { readAt: new Date() } });
  return { message: "Marcada como leída." };
});

export const markAllReadAction = action(z.object({}), async (ctx) => {
  const r = await db.notification.updateMany({ where: { userId: ctx.userId, readAt: null }, data: { readAt: new Date() } });
  return { message: `${r.count} notificación(es) marcadas como leídas.` };
});
