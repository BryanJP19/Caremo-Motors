import { Checkbox, Field } from "@/components/ui/form";
import { PASSWORD_RULES } from "@/server/auth/service";

type Opt = { id: string; name: string; description?: string | null };

export function UserFields({ roles, branches, v, isNew }: {
  roles: Opt[]; branches: Opt[]; isNew: boolean;
  v?: { name: string; email: string; roleIds: string[]; branchIds: string[]; allBranches: boolean };
}) {
  return (
    <>
      <Field name="name" label="Nombre completo" defaultValue={v?.name} required />
      <Field name="email" label="Correo" type="email" defaultValue={v?.email} autoComplete="off" required />
      <Field name="password" label={isNew ? "Contraseña inicial" : "Nueva contraseña (opcional)"} type="password" autoComplete="new-password" required={isNew} hint={`${PASSWORD_RULES}${isNew ? " Pide al usuario cambiarla al entrar." : " Al cambiarla se cierran sus sesiones."}`} className="sm:col-span-2" />
      <fieldset className="sm:col-span-2">
        <legend className="label">Roles</legend>
        <div className="grid gap-1 sm:grid-cols-2">{roles.map((r) => (
          <label key={r.id} className="flex items-start gap-2 text-[13.5px]"><input type="checkbox" name="roleIds[]" value={r.id} defaultChecked={v?.roleIds.includes(r.id)} className="mt-0.5 size-4 accent-brand" /><span>{r.name}{r.description && <span className="block text-[12px] text-muted">{r.description}</span>}</span></label>
        ))}</div>
      </fieldset>
      <fieldset className="sm:col-span-2">
        <legend className="label">Sucursales</legend>
        <Checkbox name="allBranches" label="Acceso a todas las sucursales" defaultChecked={v?.allBranches} />
        <div className="mt-1 grid gap-1 sm:grid-cols-3">{branches.map((b) => (
          <label key={b.id} className="flex items-center gap-2 text-[13.5px]"><input type="checkbox" name="branchIds[]" value={b.id} defaultChecked={v?.branchIds.includes(b.id)} className="size-4 accent-brand" />{b.name}</label>
        ))}</div>
      </fieldset>
    </>
  );
}
