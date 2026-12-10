import { db, type DbOrTx } from "./db";
import type { NotificationCategory, Priority } from "@/generated/prisma/enums";
import type { PermissionKey } from "./rbac/catalog";
import { sendEmail } from "./integrations/email";

export type NotifyInput = {
  category: NotificationCategory;
  title: string;
  body?: string;
  link?: string;
  priority?: Priority;
  /** Evita duplicados (p.ej. una alerta diaria por vehículo). */
  dedupeKey?: string;
};

/** Crea notificaciones internas respetando las preferencias de cada usuario. */
export async function notifyUsers(dbx: DbOrTx, userIds: (string | null | undefined)[], n: NotifyInput) {
  const ids = [...new Set(userIds.filter((x): x is string => !!x))];
  if (!ids.length) return 0;
  const prefs = await dbx.notificationPreference.findMany({ where: { userId: { in: ids }, category: n.category } });
  const prefMap = new Map(prefs.map((p) => [p.userId, p]));
  const targets = ids.filter((id) => prefMap.get(id)?.inApp !== false);
  if (!targets.length) return 0;
  const res = await dbx.notification.createMany({
    data: targets.map((userId) => ({
      userId,
      category: n.category,
      title: n.title,
      body: n.body,
      link: n.link,
      priority: n.priority ?? "NORMAL",
      dedupeKey: n.dedupeKey,
    })),
    skipDuplicates: true,
  });
  // Correo: solo a quienes lo activaron y si hay proveedor configurado.
  const emailTargets = ids.filter((id) => prefMap.get(id)?.email === true);
  if (emailTargets.length) {
    const users = await dbx.user.findMany({ where: { id: { in: emailTargets } }, select: { email: true } });
    for (const u of users) {
      void sendEmail({ to: u.email, subject: n.title, text: `${n.body ?? ""}\n\n${n.link ? (process.env.APP_URL ?? "") + n.link : ""}` });
    }
  }
  return res.count;
}

/** Notifica a todos los usuarios activos que tengan alguno de los permisos (y acceso a la sucursal). */
export async function notifyPermission(dbx: DbOrTx, perms: PermissionKey[], branchId: string | null | undefined, n: NotifyInput) {
  const users = await usersWithPermission(dbx, perms, branchId);
  return notifyUsers(dbx, users, n);
}

export async function usersWithPermission(dbx: DbOrTx, perms: PermissionKey[], branchId?: string | null) {
  const users = await dbx.user.findMany({
    where: {
      status: "ACTIVE",
      roles: { some: { role: { permissions: { some: { permissionKey: { in: perms } } } } } },
      ...(branchId ? { OR: [{ allBranches: true }, { branches: { some: { branchId } } }] } : {}),
    },
    select: { id: true, permissionOverrides: { where: { permissionKey: { in: perms }, granted: false } } },
  });
  // Excluye quienes tienen el permiso revocado individualmente.
  return users.filter((u) => u.permissionOverrides.length < perms.length).map((u) => u.id);
}

export async function unreadCount(userId: string) {
  return db.notification.count({ where: { userId, readAt: null } });
}
