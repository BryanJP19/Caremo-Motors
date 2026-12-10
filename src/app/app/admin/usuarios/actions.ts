"use server";

import { z } from "zod";
import { redirect } from "next/navigation";
import { action, zs } from "@/server/action";
import { createUser, revokeUserSessions, setUserPermission, setUserStatus, updateUser, userSchema } from "@/server/modules/admin/service";
import { ALL_PERMISSIONS, type PermissionKey } from "@/server/rbac/catalog";

export const createUserAction = action(userSchema, async (ctx, d) => {
  const u = await createUser(ctx, d);
  redirect(`/app/admin/usuarios/${u.id}`);
});

export const updateUserAction = action(userSchema.extend({ id: zs.id }), async (ctx, { id, ...d }) => {
  await updateUser(ctx, id, d);
  return { message: d.password ? "Usuario actualizado. Se cerraron sus sesiones por el cambio de contraseña." : "Usuario actualizado." };
});

export const userStatusAction = action(z.object({ id: zs.id, status: z.enum(["ACTIVE", "LOCKED", "DISABLED"]) }), async (ctx, d) => {
  await setUserStatus(ctx, d.id, d.status);
  return { message: "Estado actualizado." };
});

export const revokeSessionsAction = action(z.object({ id: zs.id }), async (ctx, d) => {
  await revokeUserSessions(ctx, d.id);
  return { message: "Sesiones cerradas." };
});

export const permissionOverrideAction = action(
  z.object({ userId: zs.id, key: z.string().refine((k) => (ALL_PERMISSIONS as string[]).includes(k), "Permiso desconocido."), mode: z.enum(["inherit", "grant", "revoke"]) }),
  async (ctx, d) => {
    await setUserPermission(ctx, d.userId, d.key as PermissionKey, d.mode === "inherit" ? null : d.mode === "grant");
    return { message: "Permiso ajustado." };
  },
);
