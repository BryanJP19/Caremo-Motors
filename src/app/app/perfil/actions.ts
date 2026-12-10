"use server";

import { z } from "zod";
import { action } from "@/server/action";
import { changeOwnPassword, sha256 } from "@/server/auth/service";
import { getSessionToken } from "@/server/auth/next";
import { db } from "@/server/db";
import { audit } from "@/server/audit";
import { invalid } from "@/server/errors";

export const changePasswordAction = action(
  z.object({ current: z.string().min(1, "Introduce tu contraseña actual."), next: z.string().min(1, "Introduce la nueva contraseña."), confirm: z.string() }),
  async (ctx, d) => {
    if (d.next !== d.confirm) throw invalid("La confirmación no coincide.", { confirm: ["La confirmación no coincide."] });
    await changeOwnPassword(ctx, d.current, d.next);
    // Cierra las demás sesiones: si alguien conocía la contraseña anterior, pierde el acceso.
    const token = await getSessionToken();
    await db.session.updateMany({ where: { userId: ctx.userId, revokedAt: null, ...(token ? { tokenHash: { not: sha256(token) } } : {}) }, data: { revokedAt: new Date() } });
    return { message: "Contraseña actualizada. Se cerraron tus otras sesiones." };
  },
);

export const revokeOthersAction = action(z.object({}), async (ctx) => {
  const token = await getSessionToken();
  const r = await db.session.updateMany({ where: { userId: ctx.userId, revokedAt: null, ...(token ? { tokenHash: { not: sha256(token) } } : {}) }, data: { revokedAt: new Date() } });
  await audit(db, ctx, { action: "revoke_sessions", entity: "user", entityId: ctx.userId, summary: `${r.count} sesión(es)` });
  return { message: `Se cerraron ${r.count} sesión(es).` };
});
