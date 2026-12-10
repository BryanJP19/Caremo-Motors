"use client";

import { createContext, useActionState, useContext, useEffect, useRef, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { useRouter } from "next/navigation";
import type { ActionState } from "@/server/action";

type FormAction = (prev: ActionState, fd: FormData) => Promise<ActionState>;

const FormStateCtx = createContext<ActionState>(null);

/**
 * Formulario conectado a una Server Action. Muestra errores generales y por campo,
 * y un mensaje de confirmación. Opcionalmente reinicia los campos o redirige tras éxito.
 */
export function ActionForm({
  action,
  children,
  className,
  resetOnSuccess = false,
  onSuccessHref,
  successMessage,
  id,
}: {
  action: FormAction;
  children: ReactNode;
  className?: string;
  resetOnSuccess?: boolean;
  onSuccessHref?: string;
  successMessage?: string;
  id?: string;
}) {
  const [state, formAction] = useActionState(action, null);
  const ref = useRef<HTMLFormElement>(null);
  const router = useRouter();

  useEffect(() => {
    if (state?.ok) {
      if (resetOnSuccess) ref.current?.reset();
      if (onSuccessHref) router.push(onSuccessHref);
    }
  }, [state, resetOnSuccess, onSuccessHref, router]);

  return (
    <FormStateCtx.Provider value={state}>
      <form ref={ref} action={formAction} id={id} noValidate>
        <div className={className}>
          {state?.error && (
            <div role="alert" className="col-span-full mb-4 rounded-[var(--radius-ctl)] border border-signal/30 bg-signal-50 px-3 py-2 text-[13px] text-signal">
              {state.error}
            </div>
          )}
          {state?.ok && (state.message || successMessage) && (
            <div role="status" className="col-span-full mb-4 rounded-[var(--radius-ctl)] border border-ok/25 bg-ok-50 px-3 py-2 text-[13px] text-ok">
              {state.message || successMessage}
            </div>
          )}
          {children}
        </div>
      </form>
    </FormStateCtx.Provider>
  );
}

export function useFieldError(name: string) {
  const state = useContext(FormStateCtx);
  return state?.fieldErrors?.[name]?.[0];
}

export function SubmitButton({ children, variant = "primary", className = "", pendingText, size, ...rest }: {
  children: ReactNode;
  variant?: "primary" | "secondary" | "danger" | "ghost";
  className?: string;
  pendingText?: string;
  size?: "sm";
  name?: string;
  value?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={`btn btn-${variant} ${size === "sm" ? "btn-sm" : ""} ${className}`} {...rest}>
      {pending ? pendingText ?? "Guardando…" : children}
    </button>
  );
}

type BaseProps = { name: string; label?: string; hint?: string; className?: string; required?: boolean };

function FieldShell({ name, label, hint, className, required, children }: BaseProps & { children: ReactNode }) {
  const err = useFieldError(name);
  return (
    <div className={className}>
      {label && (
        <label htmlFor={`f-${name}`} className="label">
          {label}
          {required && <span className="text-signal"> *</span>}
        </label>
      )}
      {children}
      {err ? (
        <p id={`f-${name}-err`} className="mt-1 text-[12px] text-signal">{err}</p>
      ) : hint ? (
        <p className="mt-1 text-[12px] text-muted">{hint}</p>
      ) : null}
    </div>
  );
}

export function Field({ name, label, hint, className, required, ...input }: BaseProps & Omit<React.InputHTMLAttributes<HTMLInputElement>, "name">) {
  const err = useFieldError(name);
  return (
    <FieldShell name={name} label={label} hint={hint} className={className} required={required}>
      <input id={`f-${name}`} name={name} className="input" aria-invalid={err ? true : undefined} aria-describedby={err ? `f-${name}-err` : undefined} required={required} {...input} />
    </FieldShell>
  );
}

export function TextArea({ name, label, hint, className, required, ...input }: BaseProps & Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, "name">) {
  const err = useFieldError(name);
  return (
    <FieldShell name={name} label={label} hint={hint} className={className} required={required}>
      <textarea id={`f-${name}`} name={name} className="input" aria-invalid={err ? true : undefined} required={required} {...input} />
    </FieldShell>
  );
}

export function Select({ name, label, hint, className, required, options, placeholder, ...input }: BaseProps & {
  options: { value: string; label: string }[];
  placeholder?: string;
} & Omit<React.SelectHTMLAttributes<HTMLSelectElement>, "name">) {
  const err = useFieldError(name);
  return (
    <FieldShell name={name} label={label} hint={hint} className={className} required={required}>
      <select id={`f-${name}`} name={name} className="input" aria-invalid={err ? true : undefined} required={required} {...input}>
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
    </FieldShell>
  );
}

export function Checkbox({ name, label, defaultChecked }: { name: string; label: string; defaultChecked?: boolean }) {
  return (
    <label className="inline-flex items-center gap-2 text-[13.5px]">
      <input type="checkbox" name={name} defaultChecked={defaultChecked} className="size-4 accent-brand" />
      {label}
    </label>
  );
}

/** Formulario de una sola acción (botón) con confirmación opcional. */
export function ActionButton({ action, fields, children, variant = "secondary", confirm, size }: {
  action: FormAction;
  fields?: Record<string, string>;
  children: ReactNode;
  variant?: "primary" | "secondary" | "danger" | "ghost";
  confirm?: string;
  size?: "sm";
}) {
  const [state, formAction] = useActionState(action, null);
  return (
    <form
      action={formAction}
      onSubmit={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault();
      }}
      className="inline-flex flex-col items-start gap-1"
    >
      {fields && Object.entries(fields).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <SubmitButton variant={variant} size={size} pendingText="Procesando…">{children}</SubmitButton>
      {state?.error && <span role="alert" className="text-[12px] text-signal">{state.error}</span>}
    </form>
  );
}
