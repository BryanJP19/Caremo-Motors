import { cache } from "react";
import "server-only";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { buildCtx, validateSession } from "./service";
import type { Ctx } from "../rbac/guard";
import { can, type Ctx as _Ctx } from "../rbac/guard";
import type { PermissionKey } from "../rbac/catalog";

export const SESSION_COOKIE = "cm_session";

export async function clientIp() {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || null;
}

export async function setSessionCookie(token: string, expiresAt: Date) {
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

export async function clearSessionCookie() {
  (await cookies()).delete(SESSION_COOKIE);
}

export async function getSessionToken() {
  return (await cookies()).get(SESSION_COOKIE)?.value ?? null;
}

/** Contexto del usuario autenticado o null. */
// cache(): una sola validación de sesión por petición aunque la pidan layout, cabecera y página.
export const getCtx = cache(async (): Promise<Ctx | null> => {
  const userId = await validateSession(await getSessionToken());
  if (!userId) return null;
  return buildCtx(userId, await clientIp());
});

/** Para páginas del ERP: redirige al login si no hay sesión válida. */
export async function requireCtx(): Promise<Ctx> {
  const ctx = await getCtx();
  if (!ctx) redirect("/login");
  return ctx;
}

/** Para páginas: exige un permiso o muestra la página de acceso denegado. */
export async function requirePage(...anyOf: PermissionKey[]): Promise<_Ctx> {
  const ctx = await requireCtx();
  if (anyOf.length && !anyOf.some((p) => can(ctx, p))) redirect("/app/denegado");
  return ctx;
}
