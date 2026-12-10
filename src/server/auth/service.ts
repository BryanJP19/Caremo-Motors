import { createHash, randomBytes } from "node:crypto";
import { hash, verify } from "@node-rs/argon2";
import { db, type DbOrTx } from "../db";
import { AppError } from "../errors";
import type { Ctx } from "../rbac/guard";
import { audit } from "../audit";
import { rateLimit } from "../rate-limit";

export const SESSION_IDLE_MS = 12 * 60 * 60 * 1000; // 12 h sin actividad
export const SESSION_ABSOLUTE_MS = 7 * 24 * 60 * 60 * 1000; // 7 días máximo
export const MAX_FAILED_LOGINS = 5;
export const LOCK_MINUTES = 15;

export const PASSWORD_RULES = "Mínimo 10 caracteres, con mayúsculas, minúsculas y números.";

export function validatePasswordStrength(pw: string): string | null {
  if (pw.length < 10) return PASSWORD_RULES;
  if (!/[a-z]/.test(pw) || !/[A-Z]/.test(pw) || !/\d/.test(pw)) return PASSWORD_RULES;
  return null;
}

export function hashPassword(pw: string) {
  return hash(pw, { memoryCost: 19456, timeCost: 2, parallelism: 1 });
}

export function sha256(v: string) {
  return createHash("sha256").update(v).digest("hex");
}

export function newToken() {
  return randomBytes(32).toString("base64url");
}

// Hash real calculado una vez: iguala el tiempo de respuesta cuando el usuario no existe.
let dummyHash: Promise<string> | null = null;
const getDummyHash = () => (dummyHash ??= hashPassword(newToken()));

export type LoginResult = { token: string; userId: string; expiresAt: Date };

export async function login(input: { email: string; password: string; ip?: string | null; userAgent?: string | null }): Promise<LoginResult> {
  const email = input.email.trim().toLowerCase();
  const generic = new AppError("Correo o contraseña incorrectos.", "UNAUTHENTICATED");

  await rateLimit(`login:ip:${input.ip ?? "unknown"}`, 30, 15 * 60);
  await rateLimit(`login:email:${email}`, 10, 15 * 60);

  const user = await db.user.findUnique({ where: { email } });
  const log = (success: boolean, reason?: string) =>
    db.loginEvent.create({ data: { email, userId: user?.id, success, reason, ip: input.ip, userAgent: input.userAgent?.slice(0, 300) } });

  if (!user) {
    await verify(await getDummyHash(), input.password).catch(() => false);
    await log(false, "unknown_user");
    throw generic;
  }
  if (user.status === "DISABLED") {
    await log(false, "disabled");
    throw new AppError("Tu usuario está desactivado. Contacta al administrador.", "FORBIDDEN");
  }
  if (user.status === "LOCKED") {
    await log(false, "blocked_by_admin");
    throw new AppError("Tu usuario está bloqueado. Contacta al administrador.", "FORBIDDEN");
  }
  if (user.lockedUntil && user.lockedUntil > new Date()) {
    await log(false, "temporarily_locked");
    throw new AppError(`Demasiados intentos fallidos. Inténtalo de nuevo en ${LOCK_MINUTES} minutos.`, "RATE_LIMITED");
  }

  const ok = await verify(user.passwordHash, input.password).catch(() => false);
  if (!ok) {
    const failed = user.failedLoginCount + 1;
    await db.user.update({
      where: { id: user.id },
      data: {
        failedLoginCount: failed >= MAX_FAILED_LOGINS ? 0 : failed,
        lockedUntil: failed >= MAX_FAILED_LOGINS ? new Date(Date.now() + LOCK_MINUTES * 60_000) : null,
      },
    });
    await log(false, failed >= MAX_FAILED_LOGINS ? "bad_password_locked" : "bad_password");
    throw generic;
  }

  const token = newToken();
  const expiresAt = new Date(Date.now() + SESSION_ABSOLUTE_MS);
  await db.$transaction([
    db.session.create({ data: { tokenHash: sha256(token), userId: user.id, ip: input.ip, userAgent: input.userAgent?.slice(0, 300), expiresAt } }),
    db.user.update({ where: { id: user.id }, data: { failedLoginCount: 0, lockedUntil: null, lastLoginAt: new Date() } }),
  ]);
  await log(true);
  return { token, userId: user.id, expiresAt };
}

/** Valida un token de sesión y renueva su actividad. Devuelve el userId o null. */
export async function validateSession(token: string | undefined | null): Promise<string | null> {
  if (!token) return null;
  const session = await db.session.findUnique({ where: { tokenHash: sha256(token) }, include: { user: { select: { status: true } } } });
  if (!session || session.revokedAt) return null;
  const now = Date.now();
  if (session.expiresAt.getTime() < now || session.lastSeenAt.getTime() + SESSION_IDLE_MS < now) return null;
  if (session.user.status !== "ACTIVE") return null;
  if (now - session.lastSeenAt.getTime() > 5 * 60_000) {
    await db.session.update({ where: { id: session.id }, data: { lastSeenAt: new Date() } });
  }
  return session.userId;
}

export async function revokeSession(token: string) {
  await db.session.updateMany({ where: { tokenHash: sha256(token), revokedAt: null }, data: { revokedAt: new Date() } });
}

export async function revokeAllSessions(dbx: DbOrTx, userId: string) {
  await dbx.session.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
}

/** Carga roles, permisos efectivos (rol + ajustes individuales) y sucursales del usuario. */
export async function buildCtx(userId: string, ip?: string | null): Promise<Ctx | null> {
  const user = await db.user.findUnique({
    where: { id: userId },
    include: {
      roles: { include: { role: { include: { permissions: true } } } },
      permissionOverrides: true,
      branches: true,
    },
  });
  if (!user || user.status !== "ACTIVE") return null;
  const perms = new Set<string>();
  for (const ur of user.roles) for (const rp of ur.role.permissions) perms.add(rp.permissionKey);
  for (const o of user.permissionOverrides) {
    if (o.granted) perms.add(o.permissionKey);
    else perms.delete(o.permissionKey);
  }
  return {
    userId: user.id,
    name: user.name,
    email: user.email,
    roles: user.roles.map((r) => r.role.key),
    permissions: perms,
    allBranches: user.allBranches,
    branchIds: user.branches.map((b) => b.branchId),
    ip,
  };
}

// ── Recuperación de contraseña ─────────────────────────────────

export async function requestPasswordReset(emailRaw: string, ip?: string | null): Promise<{ token: string; userId: string } | null> {
  const email = emailRaw.trim().toLowerCase();
  await rateLimit(`reset:${ip ?? "unknown"}`, 5, 15 * 60);
  const user = await db.user.findUnique({ where: { email } });
  if (!user || user.status !== "ACTIVE") return null; // no revelar si existe
  const token = newToken();
  await db.passwordResetToken.create({ data: { tokenHash: sha256(token), userId: user.id, expiresAt: new Date(Date.now() + 60 * 60_000) } });
  return { token, userId: user.id };
}

export async function resetPassword(token: string, newPassword: string) {
  const weak = validatePasswordStrength(newPassword);
  if (weak) throw new AppError(weak, "VALIDATION");
  const rec = await db.passwordResetToken.findUnique({ where: { tokenHash: sha256(token) } });
  if (!rec || rec.usedAt || rec.expiresAt < new Date()) throw new AppError("El enlace no es válido o ya expiró.", "VALIDATION");
  const passwordHash = await hashPassword(newPassword);
  await db.$transaction(async (tx) => {
    await tx.user.update({ where: { id: rec.userId }, data: { passwordHash, passwordChangedAt: new Date(), failedLoginCount: 0, lockedUntil: null } });
    await tx.passwordResetToken.update({ where: { id: rec.id }, data: { usedAt: new Date() } });
    await revokeAllSessions(tx, rec.userId);
    await audit(tx, { userId: rec.userId }, { action: "password_reset", entity: "user", entityId: rec.userId });
  });
}

export async function changeOwnPassword(ctx: Ctx, current: string, next: string) {
  const user = await db.user.findUniqueOrThrow({ where: { id: ctx.userId } });
  if (!(await verify(user.passwordHash, current).catch(() => false))) throw new AppError("La contraseña actual no es correcta.", "VALIDATION");
  const weak = validatePasswordStrength(next);
  if (weak) throw new AppError(weak, "VALIDATION");
  await db.user.update({ where: { id: ctx.userId }, data: { passwordHash: await hashPassword(next), passwordChangedAt: new Date() } });
  await audit(db, ctx, { action: "password_change", entity: "user", entityId: ctx.userId });
}
