import { erpPage } from "@/components/ui/page";
import { requireCtx, getSessionToken } from "@/server/auth/next";
import { PASSWORD_RULES, sha256 } from "@/server/auth/service";
import { db } from "@/server/db";
import { DL, PageHeader, Panel } from "@/components/ui/kit";
import { ActionButton, ActionForm, Field, SubmitButton } from "@/components/ui/form";
import { dateTime } from "@/lib/format";
import { changePasswordAction, revokeOthersAction } from "./actions";

export const metadata = { title: "Mi perfil" };

function device(ua: string | null) {
  if (!ua) return "Dispositivo desconocido";
  const os = /Windows/.test(ua) ? "Windows" : /iPhone|iPad/.test(ua) ? "iOS" : /Android/.test(ua) ? "Android" : /Mac OS/.test(ua) ? "macOS" : /Linux/.test(ua) ? "Linux" : "Otro";
  const br = /Edg\//.test(ua) ? "Edge" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "Navegador";
  return `${br} en ${os}`;
}

async function ProfilePage() {
  const ctx = await requireCtx();
  const token = await getSessionToken();
  const [user, sessions] = await Promise.all([
    db.user.findUniqueOrThrow({ where: { id: ctx.userId }, select: { name: true, email: true, lastLoginAt: true, passwordChangedAt: true, roles: { select: { role: { select: { name: true } } } } } }),
    db.session.findMany({ where: { userId: ctx.userId, revokedAt: null, expiresAt: { gt: new Date() } }, orderBy: { lastSeenAt: "desc" } }),
  ]);
  const current = token ? sha256(token) : null;
  return (
    <>
      <PageHeader title="Mi perfil" />
      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="Datos de la cuenta">
          <DL cols={2} items={[["Nombre", user.name], ["Correo", user.email], ["Roles", user.roles.map((r) => r.role.name).join(", ")], ["Último acceso", dateTime(user.lastLoginAt)], ["Contraseña cambiada", dateTime(user.passwordChangedAt)]]} />
          <p className="mt-3 text-[12.5px] text-muted">Para cambiar tu nombre, correo o roles, pide a un administrador que actualice tu usuario.</p>
        </Panel>
        <Panel title="Cambiar contraseña">
          <ActionForm action={changePasswordAction} className="space-y-3" resetOnSuccess>
            <Field name="current" label="Contraseña actual" type="password" autoComplete="current-password" required />
            <Field name="next" label="Nueva contraseña" type="password" autoComplete="new-password" required hint={PASSWORD_RULES} />
            <Field name="confirm" label="Repite la nueva contraseña" type="password" autoComplete="new-password" required />
            <SubmitButton>Cambiar contraseña</SubmitButton>
          </ActionForm>
        </Panel>
        <Panel title="Sesiones abiertas" className="lg:col-span-2" actions={sessions.length > 1 && <ActionButton action={revokeOthersAction} size="sm" confirm="¿Cerrar todas tus sesiones excepto esta?">Cerrar las demás</ActionButton>}>
          <ul className="divide-y divide-steel-100 text-[13.5px]">{sessions.map((s) => (
            <li key={s.id} className="flex justify-between gap-3 py-2"><span>{device(s.userAgent)}{s.tokenHash === current && <b className="ml-2 text-ok">Esta sesión</b>}<span className="block text-[12px] text-muted">IP {s.ip ?? "desconocida"}</span></span><span className="text-[12.5px] text-muted">Activa {dateTime(s.lastSeenAt)}</span></li>
          ))}</ul>
        </Panel>
      </div>
    </>
  );
}
export default erpPage(ProfilePage);
