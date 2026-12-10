"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { login, requestPasswordReset, resetPassword, revokeSession } from "@/server/auth/service";
import { clearSessionCookie, clientIp, getSessionToken, setSessionCookie } from "@/server/auth/next";
import { normalizeError } from "@/server/errors";
import { sendEmail } from "@/server/integrations/email";
import type { ActionState } from "@/server/action";

const loginSchema = z.object({ email: z.email("Correo no válido."), password: z.string().min(1, "Introduce tu contraseña."), next: z.string().optional() });

export async function loginAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = loginSchema.safeParse({ email: fd.get("email"), password: fd.get("password"), next: fd.get("next") || undefined });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  let ok = false;
  try {
    const res = await login({ email: parsed.data.email, password: parsed.data.password, ip: await clientIp(), userAgent: (await headers()).get("user-agent") });
    await setSessionCookie(res.token, res.expiresAt);
    ok = true;
  } catch (err) {
    return { error: normalizeError(err).message };
  }
  const next = parsed.data.next;
  if (ok) redirect(next && next.startsWith("/app") && !next.startsWith("//") ? next : "/app");
  return null;
}

export async function logoutAction() {
  const token = await getSessionToken();
  if (token) await revokeSession(token);
  await clearSessionCookie();
  redirect("/login");
}

export async function forgotAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const email = String(fd.get("email") ?? "");
  if (!z.email().safeParse(email).success) return { error: "Correo no válido." };
  try {
    const res = await requestPasswordReset(email, await clientIp());
    if (res) {
      const link = `${process.env.APP_URL ?? ""}/restablecer?token=${res.token}`;
      const sent = await sendEmail({ to: email, subject: "Restablecer tu contraseña de CAREMO ERP", text: `Para crear una nueva contraseña abre este enlace (válido 1 hora):\n${link}\n\nSi no lo solicitaste, ignora este correo.` });
      if (!sent && process.env.NODE_ENV !== "production") console.info(`[reset] enlace de desarrollo: ${link}`);
    }
  } catch (err) {
    return { error: normalizeError(err).message };
  }
  // Misma respuesta exista o no la cuenta.
  return { ok: true, message: "Si el correo está registrado, recibirás un enlace para restablecer la contraseña. Si no llega, pide al administrador que la restablezca." };
}

export async function resetAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const token = String(fd.get("token") ?? "");
  const pw = String(fd.get("password") ?? "");
  if (pw !== String(fd.get("confirm") ?? "")) return { error: "Las contraseñas no coinciden." };
  try {
    await resetPassword(token, pw);
  } catch (err) {
    return { error: normalizeError(err).message };
  }
  redirect("/login?reset=1");
}
