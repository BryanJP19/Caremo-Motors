"use client";

import { useState } from "react";
import { ActionForm, Checkbox, Field, Select, SubmitButton, TextArea } from "@/components/ui/form";
import type { ActionState } from "@/server/action";
import { CONTACT_METHOD, LEAD_SOURCE, opts } from "@/lib/labels";

type V = Partial<Record<string, string | number | boolean | null>>;
type O = { value: string; label: string };

export function CustomerForm({ action, values = {}, owners, branches, mode, showDocument }: {
  action: (s: ActionState, fd: FormData) => Promise<ActionState>; values?: V; owners: O[]; branches: O[]; mode: "create" | "edit"; showDocument: boolean;
}) {
  const v = (k: string) => (values[k] == null ? undefined : String(values[k]));
  const [type, setType] = useState(v("type") ?? "PERSON");
  return (
    <ActionForm action={action} className="space-y-5">
      {mode === "edit" && <input type="hidden" name="id" value={v("id")} />}
      <section className="panel grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4">
        <h2 className="panel-title sm:col-span-2 lg:col-span-4">Identificación</h2>
        <Select name="type" label="Tipo de cliente" options={[{ value: "PERSON", label: "Persona" }, { value: "COMPANY", label: "Empresa" }]} value={type} onChange={(e) => setType(e.target.value)} />
        {type === "COMPANY" && <Field name="companyName" label="Razón social" defaultValue={v("companyName")} className="lg:col-span-3" />}
        <Field name="firstName" label={type === "COMPANY" ? "Nombre del contacto" : "Nombre"} required defaultValue={v("firstName")} />
        <Field name="lastName" label="Apellidos" defaultValue={v("lastName")} />
        {showDocument ? (
          <>
            <Select name="documentType" label="Documento" options={[{ value: "CEDULA", label: "Cédula" }, { value: "PASSPORT", label: "Pasaporte" }, { value: "RNC", label: "RNC" }]} placeholder="Sin documento" defaultValue={v("documentType") ?? ""} />
            <Field name="documentNumber" label="Número de documento" defaultValue={v("documentNumber")} hint="Se valida el formato y se buscan duplicados." />
          </>
        ) : (
          <p className="text-[12.5px] text-muted sm:col-span-2">El documento de identidad solo lo editan usuarios con permiso de datos personales.</p>
        )}
      </section>
      <section className="panel grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4">
        <h2 className="panel-title sm:col-span-2 lg:col-span-4">Contacto</h2>
        <Field name="phone" label="Teléfono" type="tel" defaultValue={v("phone")} />
        <Field name="phoneAlt" label="Teléfono alterno" type="tel" defaultValue={v("phoneAlt")} />
        <Field name="email" label="Correo" type="email" defaultValue={v("email")} />
        <Select name="preferredContact" label="Medio preferido" options={opts(CONTACT_METHOD)} placeholder="Sin indicar" defaultValue={v("preferredContact") ?? ""} />
        <Field name="address" label="Dirección" defaultValue={v("address")} className="lg:col-span-2" />
        <Field name="city" label="Ciudad" defaultValue={v("city")} />
        <Field name="province" label="Provincia" defaultValue={v("province")} />
      </section>
      <section className="panel grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4">
        <h2 className="panel-title sm:col-span-2 lg:col-span-4">Gestión</h2>
        <Select name="source" label="Origen" options={opts(LEAD_SOURCE)} placeholder="Sin indicar" defaultValue={v("source") ?? ""} />
        {owners.length > 0 && <Select name="ownerId" label="Vendedor responsable" options={owners} placeholder="Yo" defaultValue={v("ownerId") ?? ""} />}
        {mode === "create" && branches.length > 1 && <Select name="branchId" label="Sucursal" options={branches} defaultValue={branches[0]?.value} />}
        <TextArea name="notes" label="Notas" rows={3} defaultValue={v("notes")} className="sm:col-span-2 lg:col-span-4" />
        <div className="sm:col-span-2 lg:col-span-4"><Checkbox name="marketingConsent" label="Acepta recibir comunicaciones comerciales" defaultChecked={Boolean(values.marketingConsent)} /></div>
      </section>
      <div className="flex flex-wrap items-center justify-end gap-4">
        {mode === "create" && <Checkbox name="allowDuplicate" label="Crear aunque parezca duplicado" />}
        <SubmitButton>{mode === "create" ? "Crear cliente" : "Guardar cambios"}</SubmitButton>
      </div>
    </ActionForm>
  );
}
