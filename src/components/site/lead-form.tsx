"use client";

import { ActionForm, Field, Select, SubmitButton, TextArea } from "@/components/ui/form";
import { publicLeadAction } from "@/app/(public)/actions";
import { CampaignField, Honeypot } from "./campaign";

const INTERESTS = [
  { value: "INFO", label: "Quiero información" },
  { value: "TEST_DRIVE", label: "Quiero una prueba de manejo" },
  { value: "FINANCING", label: "Quiero financiarlo" },
  { value: "TRADE_IN", label: "Quiero entregar mi vehículo como parte de pago" },
  { value: "SERVICE", label: "Otra consulta" },
];

export function ConsentBox() {
  return (
    <label className="col-span-full flex items-start gap-2 text-[13px] text-muted">
      <input type="checkbox" name="consent" className="mt-0.5 size-4 accent-brand" />
      Acepto recibir ofertas y novedades. Puedes darte de baja cuando quieras.
    </label>
  );
}

/** Formulario de contacto que crea un prospecto en el CRM. */
export function LeadForm({ vehicleId, defaultInterest = "INFO", submitLabel = "Enviar solicitud", hideInterest = false }: {
  vehicleId?: string; defaultInterest?: string; submitLabel?: string; hideInterest?: boolean;
}) {
  return (
    <ActionForm action={publicLeadAction} resetOnSuccess className="relative grid gap-3 sm:grid-cols-2">
      <Honeypot />
      <CampaignField />
      {vehicleId && <input type="hidden" name="vehicleId" value={vehicleId} />}
      <Field name="fullName" label="Nombre y apellido" required autoComplete="name" className="sm:col-span-2" />
      <Field name="phone" label="Teléfono o WhatsApp" type="tel" autoComplete="tel" inputMode="tel" placeholder="809-000-0000" />
      <Field name="email" label="Correo" type="email" autoComplete="email" />
      {hideInterest ? <input type="hidden" name="interest" value={defaultInterest} /> : (
        <Select name="interest" label="¿Qué necesitas?" options={INTERESTS} defaultValue={defaultInterest} />
      )}
      <Select name="preferredContact" label="Prefiero que me contacten por" placeholder="Cualquier medio"
        options={[{ value: "WHATSAPP", label: "WhatsApp" }, { value: "PHONE", label: "Llamada" }, { value: "EMAIL", label: "Correo" }]} />
      <TextArea name="message" label="Mensaje (opcional)" rows={3} className="sm:col-span-2" />
      <ConsentBox />
      <div className="sm:col-span-2">
        <SubmitButton pendingText="Enviando…" className="w-full sm:w-auto">{submitLabel}</SubmitButton>
        <p className="mt-2 text-[12px] text-muted">Usamos tus datos solo para responder esta solicitud.</p>
      </div>
    </ActionForm>
  );
}
