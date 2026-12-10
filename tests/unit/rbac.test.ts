import { describe, expect, it } from "vitest";
import { ALL_PERMISSIONS, PERMISSIONS, ROLES } from "@/server/rbac/catalog";
import { assertBranch, assertCan, branchScope, ownershipScope, type Ctx } from "@/server/rbac/guard";
import { validatePasswordStrength } from "@/lib/password";

const ctx = (perms: string[], branches: string[] = ["b1"], all = false): Ctx => ({
  userId: "u1", name: "Prueba", email: "p@x.test", roles: [], permissions: new Set(perms), allBranches: all, branchIds: branches,
});

describe("catálogo de roles", () => {
  it("tiene los 12 roles del sistema", () => {
    expect(Object.keys(ROLES)).toHaveLength(12);
  });
  it("cada rol usa solo permisos existentes", () => {
    for (const [key, role] of Object.entries(ROLES)) {
      for (const p of role.permissions) expect(PERMISSIONS, `${key} → ${p}`).toHaveProperty([p]);
    }
  });
  it("solo el superadministrador tiene todos los permisos", () => {
    const full = Object.entries(ROLES).filter(([, r]) => ALL_PERMISSIONS.every((p) => r.permissions.includes(p))).map(([k]) => k);
    expect(full).toEqual(["superadmin"]);
  });
  it("el vendedor no ve costos ni finanzas ni administra usuarios", () => {
    const seller = new Set(ROLES.seller.permissions);
    for (const p of ["vehicles.costs.read", "finance.read", "users.manage", "roles.manage", "audit.read"]) expect(seller.has(p as never)).toBe(false);
  });
});

describe("guardas de acceso", () => {
  it("assertCan exige todos los permisos indicados", () => {
    expect(() => assertCan(ctx(["a.b"]), "vehicles.read")).toThrow();
    expect(() => assertCan(ctx(["vehicles.read"]), "vehicles.read")).not.toThrow();
    expect(() => assertCan(ctx(["vehicles.read"]), "vehicles.read", "vehicles.price")).toThrow();
  });
  it("assertBranch limita a las sucursales del usuario", () => {
    expect(() => assertBranch(ctx([], ["b1"]), "b2")).toThrow();
    expect(() => assertBranch(ctx([], ["b1"]), "b1")).not.toThrow();
    expect(() => assertBranch(ctx([], [], true), "b2")).not.toThrow();
  });
  it("branchScope filtra salvo acceso total", () => {
    expect(branchScope(ctx([], ["b1", "b2"]))).toEqual({ branchId: { in: ["b1", "b2"] } });
    expect(branchScope(ctx([], [], true))).toEqual({});
  });
  it("ownershipScope distingue propios de todos", () => {
    expect(ownershipScope(ctx(["leads.read.all"]), "leads.read.all", "leads.read.own", "assignedToId")).toEqual({});
    expect(ownershipScope(ctx(["leads.read.own"]), "leads.read.all", "leads.read.own", "assignedToId")).toEqual({ assignedToId: "u1" });
    expect(ownershipScope(ctx([]), "leads.read.all", "leads.read.own", "assignedToId")).toBeNull();
  });
});

describe("contraseñas", () => {
  it("exige longitud, mayúscula, minúscula y número", () => {
    expect(validatePasswordStrength("corta1A")).not.toBeNull();
    expect(validatePasswordStrength("sinnumerosAAAA")).not.toBeNull();
    expect(validatePasswordStrength("sinmayusculas123")).not.toBeNull();
    expect(validatePasswordStrength("Segura2026dealer")).toBeNull();
  });
});
