import Link from "next/link";
import { AuthShell } from "../auth-shell";
import { ActionForm, Field, SubmitButton } from "@/components/ui/form";
import { forgotAction } from "../actions";

export const metadata = { title: "Recuperar contraseña", robots: { index: false } };

export default function ForgotPage() {
  return (
    <AuthShell title="Recuperar contraseña">
      <p className="mb-5 text-[13.5px] text-muted">Te enviaremos un enlace para crear una nueva contraseña.</p>
      <ActionForm action={forgotAction} className="space-y-4">
        <Field name="email" label="Correo" type="email" autoComplete="username" required />
        <SubmitButton className="w-full" pendingText="Enviando…">Enviar enlace</SubmitButton>
      </ActionForm>
      <p className="mt-6 text-[13px]"><Link href="/login" className="link">Volver a iniciar sesión</Link></p>
    </AuthShell>
  );
}
