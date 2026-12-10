import { z } from "zod";
import { db } from "../../db";
import { audit } from "../../audit";
import { assertCan, type Ctx } from "../../rbac/guard";
import { conflict, forbidden, invalid, notFound } from "../../errors";
import { hashPassword, revokeAllSessions, validatePasswordStrength } from "../../auth/service";
import { ALL_PERMISSIONS, type PermissionKey } from "../../rbac/catalog";
import { fromCents, toCents } from "@/lib/money";

// ── Usuarios ─────────────────────────────────────────────────
export const userSchema = z.object({
  name: z.string().min(2, "Indica el nombre.").max(120),
  email: z.email("Correo no válido."),
  password: z.string().optional(),
  roleIds: z.array(z.string()).min(1, "Asigna al menos un rol."),
  branchIds: z.array(z.string()).default([]),
  allBranches: z.preprocess((v) => v === "on" || v === "true" || v === true, z.boolean()).default(false),
});

async function assertNotEscalating(ctx: Ctx, roleIds: string[]) {
  // Nadie puede otorgar permisos que no tiene.
  const perms = await db.rolePermission.findMany({ where: { roleId: { in: roleIds } }, select: { permissionKey: true } });
  const missing = perms.find((p) => !ctx.permissions.has(p.permissionKey));
  if (missing) throw forbidden(`No puedes asignar un rol con permisos que tú no tienes (${missing.permissionKey}).`);
}

/**
 * Solo se administra a usuarios cuyos permisos efectivos están contenidos en los propios:
 * de lo contrario, cambiarle la contraseña o el correo equivaldría a apropiarse de su cuenta.
 */
async function assertCanManageUser(ctx: Ctx, targetId: string) {
  if (targetId === ctx.userId) return;
  // Permisos efectivos del usuario objetivo, esté activo o no (reactivarlo no debe saltarse la regla).
  const u = await db.user.findUnique({ where: { id: targetId }, include: { roles: { include: { role: { include: { permissions: true } } } }, permissionOverrides: true } });
  if (!u) throw notFound("Usuario");
  const perms = new Set<string>(u.roles.flatMap((r) => r.role.permissions.map((p) => p.permissionKey)));
  for (const o of u.permissionOverrides) {
    if (o.granted) perms.add(o.permissionKey);
    else perms.delete(o.permissionKey);
  }
  if ([...perms].some((p) => !ctx.permissions.has(p))) throw forbidden("Este usuario tiene permisos que tú no tienes; solo puede administrarlo alguien con un nivel igual o superior.");
  if (u.allBranches && !ctx.allBranches) throw forbidden("Este usuario tiene acceso a todas las sucursales; no puedes administrarlo.");
}

export async function createUser(ctx: Ctx, input: z.infer<typeof userSchema>) {
  assertCan(ctx, "users.manage");
  if (!input.password) throw invalid("Indica una contraseña inicial.", { password: ["Obligatoria."] });
  const weak = validatePasswordStrength(input.password);
  if (weak) throw invalid(weak, { password: [weak] });
  if (!input.allBranches && !input.branchIds.length) throw invalid("Asigna al menos una sucursal o acceso a todas.");
  await assertNotEscalating(ctx, input.roleIds);
  if (input.allBranches && !ctx.allBranches) throw forbidden("No puedes dar acceso a todas las sucursales.");
  if (input.branchIds.some((b) => !ctx.allBranches && !ctx.branchIds.includes(b))) throw forbidden("No puedes dar acceso a una sucursal a la que tú no tienes acceso.");
  const email = input.email.toLowerCase();
  if (await db.user.findUnique({ where: { email } })) throw conflict("Ese correo ya está registrado.");
  const u = await db.user.create({
    data: {
      name: input.name, email, passwordHash: await hashPassword(input.password), allBranches: input.allBranches,
      roles: { create: input.roleIds.map((roleId) => ({ roleId })) },
      branches: { create: input.allBranches ? [] : input.branchIds.map((branchId) => ({ branchId })) },
    },
  });
  await audit(db, ctx, { action: "create", entity: "user", entityId: u.id, summary: `${u.name} <${u.email}>`, after: { roles: input.roleIds, branches: input.branchIds, allBranches: input.allBranches } });
  return u;
}

export async function updateUser(ctx: Ctx, id: string, input: z.infer<typeof userSchema>) {
  assertCan(ctx, "users.manage");
  const before = await db.user.findUnique({ where: { id }, include: { roles: true, branches: true } });
  if (!before) throw notFound("Usuario");
  await assertCanManageUser(ctx, id);
  await assertNotEscalating(ctx, input.roleIds);
  if (input.allBranches && !ctx.allBranches) throw forbidden("No puedes dar acceso a todas las sucursales.");
  const foreign = input.branchIds.find((b) => !ctx.allBranches && !ctx.branchIds.includes(b));
  if (foreign) throw forbidden("No puedes dar acceso a una sucursal a la que tú no tienes acceso.");
  if (id === ctx.userId && !input.roleIds.length) throw invalid("No puedes quitarte todos los roles.");
  await db.$transaction(async (tx) => {
    await tx.user.update({ where: { id }, data: { name: input.name, email: input.email.toLowerCase(), allBranches: input.allBranches } });
    await tx.userRole.deleteMany({ where: { userId: id } });
    await tx.userRole.createMany({ data: input.roleIds.map((roleId) => ({ userId: id, roleId })) });
    await tx.userBranch.deleteMany({ where: { userId: id } });
    if (!input.allBranches) await tx.userBranch.createMany({ data: input.branchIds.map((branchId) => ({ userId: id, branchId })) });
    if (input.password) {
      const weak = validatePasswordStrength(input.password);
      if (weak) throw invalid(weak, { password: [weak] });
      await tx.user.update({ where: { id }, data: { passwordHash: await hashPassword(input.password), passwordChangedAt: new Date() } });
      await revokeAllSessions(tx, id);
    }
    await audit(tx, ctx, {
      action: "update", entity: "user", entityId: id,
      before: { roles: before.roles.map((r) => r.roleId), branches: before.branches.map((b) => b.branchId), allBranches: before.allBranches },
      after: { roles: input.roleIds, branches: input.branchIds, allBranches: input.allBranches, passwordReset: !!input.password },
    });
  });
}

export async function setUserStatus(ctx: Ctx, id: string, status: "ACTIVE" | "LOCKED" | "DISABLED") {
  assertCan(ctx, "users.manage");
  if (id === ctx.userId) throw invalid("No puedes bloquear tu propio usuario.");
  const u = await db.user.findUnique({ where: { id } });
  if (!u) throw notFound("Usuario");
  await assertCanManageUser(ctx, id);
  await db.$transaction(async (tx) => {
    await tx.user.update({ where: { id }, data: { status, failedLoginCount: 0, lockedUntil: null } });
    if (status !== "ACTIVE") await revokeAllSessions(tx, id);
    await audit(tx, ctx, { action: "status_change", entity: "user", entityId: id, summary: `${u.status} → ${status}` });
  });
}

export async function revokeUserSessions(ctx: Ctx, id: string) {
  assertCan(ctx, "users.manage");
  await assertCanManageUser(ctx, id);
  await revokeAllSessions(db, id);
  await audit(db, ctx, { action: "revoke_sessions", entity: "user", entityId: id });
}

/** Ajuste individual de un permiso: concede, revoca o vuelve a heredar del rol (null). */
export async function setUserPermission(ctx: Ctx, userId: string, key: PermissionKey, granted: boolean | null) {
  assertCan(ctx, "roles.manage");
  if (!ALL_PERMISSIONS.includes(key)) throw invalid("Permiso desconocido.");
  await assertCanManageUser(ctx, userId);
  if (granted && !ctx.permissions.has(key)) throw forbidden("No puedes conceder un permiso que no tienes.");
  if (granted === null) await db.userPermission.deleteMany({ where: { userId, permissionKey: key } });
  else await db.userPermission.upsert({ where: { userId_permissionKey: { userId, permissionKey: key } }, create: { userId, permissionKey: key, granted }, update: { granted } });
  await audit(db, ctx, { action: "permission_override", entity: "user", entityId: userId, summary: `${key}: ${granted === null ? "heredado" : granted ? "concedido" : "revocado"}` });
}

// ── Roles ────────────────────────────────────────────────────
export async function saveRole(ctx: Ctx, input: { id?: string; key?: string; name: string; description?: string; permissions: string[] }) {
  assertCan(ctx, "roles.manage");
  const perms = input.permissions.filter((p): p is PermissionKey => (ALL_PERMISSIONS as string[]).includes(p));
  const notOwned = perms.find((p) => !ctx.permissions.has(p));
  if (notOwned) throw forbidden(`No puedes otorgar un permiso que no tienes (${notOwned}).`);
  return db.$transaction(async (tx) => {
    let role;
    if (input.id) {
      role = await tx.role.findUnique({ where: { id: input.id }, include: { permissions: true } });
      if (!role) throw notFound("Rol");
      if (role.key === "superadmin") throw invalid("El rol Superadministrador siempre tiene todos los permisos.");
      await tx.role.update({ where: { id: role.id }, data: { name: input.name, description: input.description } });
      await tx.rolePermission.deleteMany({ where: { roleId: role.id } });
    } else {
      const key = (input.key ?? input.name).toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "_").replace(/(^_|_$)/g, "");
      role = await tx.role.create({ data: { key, name: input.name, description: input.description }, include: { permissions: true } });
    }
    await tx.rolePermission.createMany({ data: perms.map((permissionKey) => ({ roleId: role.id, permissionKey })) });
    await audit(tx, ctx, { action: input.id ? "update" : "create", entity: "role", entityId: role.id, summary: input.name, before: input.id ? role.permissions.map((p) => p.permissionKey) : undefined, after: perms });
    return role;
  });
}

// ── Sucursales y configuración ───────────────────────────────
export async function saveBranch(ctx: Ctx, input: { id?: string; code: string; name: string; address?: string; city?: string; phone?: string; active?: boolean }) {
  assertCan(ctx, "branches.manage");
  const { id, ...data } = input;
  const b = id ? await db.branch.update({ where: { id }, data }) : await db.branch.create({ data });
  await audit(db, ctx, { action: id ? "update" : "create", entity: "branch", entityId: b.id, summary: b.name });
  return b;
}

export const settingsSchema = z.object({
  legalName: z.string().min(2).max(150),
  tradeName: z.string().min(2).max(150),
  rnc: z.string().regex(/^[\d-]{9,13}$/, "RNC no válido.").optional(),
  phone: z.string().max(30).optional(),
  email: z.email().optional(),
  address: z.string().max(300).optional(),
  defaultTaxRate: z.coerce.number().min(0).max(50),
  purchaseApprovalLimit: z.coerce.number().min(0),
  maxDiscountPctNoAuth: z.coerce.number().min(0).max(100),
  reservationHours: z.coerce.number().int().min(1).max(720),
  staleInventoryDays: z.coerce.number().int().min(7).max(720),
  followUpAlertDays: z.coerce.number().int().min(1).max(60),
  defaultCommissionPct: z.coerce.number().min(0).max(50),
});

export async function updateSettings(ctx: Ctx, input: z.infer<typeof settingsSchema>) {
  assertCan(ctx, "settings.manage");
  const before = await db.companySettings.findUnique({ where: { id: 1 } });
  const after = await db.companySettings.update({
    where: { id: 1 },
    data: {
      ...input,
      rnc: input.rnc?.replace(/\D/g, ""),
      defaultTaxRate: input.defaultTaxRate.toFixed(2),
      purchaseApprovalLimit: fromCents(toCents(input.purchaseApprovalLimit)),
      maxDiscountPctNoAuth: input.maxDiscountPctNoAuth.toFixed(2),
      defaultCommissionPct: input.defaultCommissionPct.toFixed(2),
    },
  });
  await audit(db, ctx, { action: "update", entity: "company_settings", entityId: "1", before, after });
}

export async function updateSequence(ctx: Ctx, key: string, prefix: string, nextNumber: number) {
  assertCan(ctx, "settings.manage");
  const seq = await db.documentSequence.findUnique({ where: { key } });
  if (!seq) throw notFound("Secuencia");
  if (nextNumber < seq.nextNumber) throw invalid("El próximo número no puede ser menor que el actual (evita números repetidos).");
  await db.documentSequence.update({ where: { key }, data: { prefix, nextNumber } });
  await audit(db, ctx, { action: "update", entity: "document_sequence", entityId: key, before: seq, after: { prefix, nextNumber } });
}

// ── Automatizaciones ─────────────────────────────────────────
export async function updateAutomationRule(ctx: Ctx, id: string, input: { enabled: boolean; config: Record<string, unknown> }) {
  assertCan(ctx, "automations.manage");
  const before = await db.automationRule.findUnique({ where: { id } });
  if (!before) throw notFound("Regla");
  await db.automationRule.update({ where: { id }, data: { enabled: input.enabled, config: input.config as never } });
  await audit(db, ctx, { action: "update", entity: "automation_rule", entityId: id, before, after: input });
}
