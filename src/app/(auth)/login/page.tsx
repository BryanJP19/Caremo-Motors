import { Suspense } from "react";
import Link from "next/link";
import { AuthShell } from "../auth-shell";
import { ActionForm, Field, SubmitButton } from "@/components/ui/form";
import { loginAction } from "../actions";

export const metadata = { title: "Iniciar sesión", robots: { index: false } };

async function LoginForm({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  return (
    <>
      {sp.reset && <p role="status" className="mb-4 rounded-[6px] bg-ok-50 px-3 py-2 text-[13px] text-ok">Contraseña actualizada. Ya puedes iniciar sesión.</p>}
      <ActionForm action={loginAction} className="space-y-4">
        <input type="hidden" name="next" value={sp.next ?? ""} />
        <Field name="email" label="Correo" type="email" autoComplete="username" required autoFocus />
        <Field name="password" label="Contraseña" type="password" autoComplete="current-password" required />
        <SubmitButton className="w-full" pendingText="Entrando…">Iniciar sesión</SubmitButton>
      </ActionForm>
    </>
  );
}

export default function LoginPage(props: { searchParams: Promise<Record<string, string | undefined>> }) {
  return (
    <AuthShell title="Iniciar sesión">
      <Suspense>
        <LoginForm searchParams={props.searchParams} />
      </Suspense>
      <p className="mt-6 text-[13px] text-muted">
        <Link href="/recuperar" className="link">¿Olvidaste tu contraseña?</Link>
      </p>
    </AuthShell>
  );
}
