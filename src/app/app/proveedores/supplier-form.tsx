"use client";

import { ActionForm, Checkbox, Field, Select, SubmitButton, TextArea } from "@/components/ui/form";
import type { ActionState } from "@/server/action";
import { SUPPLIER_TYPE, opts } from "@/lib/labels";

type V = Partial<Record<string, string | number | boolean | null>>;

export function SupplierForm({ action, values = {}, submit }: { action: (s: ActionState, fd: FormData) => Promise<ActionState>; values?: V; submit: string }) {
  const v = (k: string) => (values[k] == null ? undefined : String(values[k]));
  return (
    <ActionForm action={action} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {values.id && <input type="hidden" name="id" value={String(values.id)} />}
      <Field name="name" label="Nombre o razón social" required defaultValue={v("name")} className="lg:col-span-2" />
      <Select name="type" label="Tipo" options={opts(SUPPLIER_TYPE)} defaultValue={v("type") ?? "DEALER"} />
      <Field name="taxId" label="RNC o cédula" defaultValue={v("taxId")} />
      <Field name="phone" label="Teléfono" defaultValue={v("phone")} />
      <Field name="email" label="Correo" type="email" defaultValue={v("email")} />
      <Field name="address" label="Dirección" defaultValue={v("address")} className="lg:col-span-2" />
      <Field name="country" label="País (código)" maxLength={2} defaultValue={v("country") ?? "DO"} />
      <Field name="services" label="Servicios que ofrece" defaultValue={v("services")} className="lg:col-span-2" />
      <Select name="rating" label="Calificación" options={[1, 2, 3, 4, 5].map((n) => ({ value: String(n), label: `${n} de 5` }))} placeholder="Sin calificar" defaultValue={v("rating") ?? ""} />
      <TextArea name="notes" label="Notas" rows={3} defaultValue={v("notes")} className="sm:col-span-2 lg:col-span-3" />
      {values.id && <Checkbox name="active" label="Proveedor activo" defaultChecked={values.active !== false} />}
      <div className="flex justify-end sm:col-span-2 lg:col-span-3"><SubmitButton>{submit}</SubmitButton></div>
    </ActionForm>
  );
}
