import { PERMISSIONS, type PermissionKey } from "@/server/rbac/catalog";

export const GROUP_LABEL: Record<string, string> = {
  general: "General", inventario: "Inventario", compras: "Adquisiciones", crm: "CRM y clientes", ventas: "Ventas", financiamiento: "Financiamiento",
  finanzas: "Finanzas", operaciones: "Operaciones", gestion: "Gestión", admin: "Administración",
};

export function permissionGroups() {
  const groups = new Map<string, { key: PermissionKey; label: string }[]>();
  for (const [key, [group, label]] of Object.entries(PERMISSIONS) as [PermissionKey, readonly [string, string]][]) {
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group)!.push({ key, label });
  }
  return [...groups.entries()].map(([g, items]) => ({ group: g, label: GROUP_LABEL[g] ?? g, items }));
}
