import { Suspense } from "react";
import { AuthShell } from "../auth-shell";
import { ActionForm, Field, SubmitButton } from "@/components/ui/form";
import { resetAction } from "../actions";
import { PASSWORD_RULES } from "@/server/auth/service";

export const metadata = { title: "Nueva contraseña", robots: { index: false } };

async function ResetForm({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  if (!token) return <p className="text-[13.5px] text-signal">El enlace no es válido. Solicita uno nuevo.</p>;
  return (
    <ActionForm action={resetAction} className="space-y-4">
      <input type="hidden" name="token" value={token} />
      <Field name="password" label="Nueva contraseña" type="password" autoComplete="new-password" hint={PASSWORD_RULES} required />
      <Field name="confirm" label="Repite la contraseña" type="password" autoComplete="new-password" required />
      <SubmitButton className="w-full">Guardar contraseña</SubmitButton>
    </ActionForm>
  );
}

export default function ResetPage(props: { searchParams: Promise<{ token?: string }> }) {
  return (
    <AuthShell title="Nueva contraseña">
      <Suspense>
        <ResetForm searchParams={props.searchParams} />
      </Suspense>
    </AuthShell>
  );
}
