"use client";

import { ActionForm, Field, Select, SubmitButton } from "@/components/ui/form";
import { FinancingSimulator } from "@/components/financing/simulator";
import { publicFinancingAction } from "@/app/(public)/actions";
import { CampaignField, Honeypot } from "./campaign";
import { ConsentBox } from "./lead-form";

/** Simulador + precalificación: los valores simulados viajan con la solicitud. */
export function FinancingForm({ price, rate, vehicle }: { price: number; rate: number; vehicle?: { id: string; label: string } }) {
  return (
    <ActionForm action={publicFinancingAction} className="relative space-y-6">
      <Honeypot />
      <CampaignField />
      {vehicle && (
        <p className="rounded-[var(--radius-ctl)] bg-steel-50 px-3 py-2 text-[14px]">Simulando para <b>{vehicle.label}</b><input type="hidden" name="vehicleId" value={vehicle.id} /></p>
      )}
      <FinancingSimulator names defaultPrice={price} defaultRate={rate} />
      <div className="rounded-[var(--radius-panel)] border border-steel-200 p-5">
        <h2 className="text-[18px] font-bold text-ink">Solicitar precalificación</h2>
        <p className="mb-4 mt-1 text-[13.5px] text-muted">Un asesor revisa tu caso con las entidades financieras. No consultamos tu historial de crédito sin tu autorización.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field name="fullName" label="Nombre y apellido" required autoComplete="name" className="sm:col-span-2" />
          <Field name="phone" label="Teléfono o WhatsApp" type="tel" autoComplete="tel" inputMode="tel" />
          <Field name="email" label="Correo" type="email" autoComplete="email" />
          <Field name="monthlyIncome" label="Ingreso mensual aproximado (RD$)" type="number" min="0" step="1000" inputMode="numeric" />
          <Select name="employment" label="Situación laboral" placeholder="Prefiero no decir"
            options={[{ value: "EMPLOYED", label: "Empleado" }, { value: "SELF_EMPLOYED", label: "Independiente" }, { value: "BUSINESS", label: "Dueño de negocio" }, { value: "OTHER", label: "Otro" }]} />
          <Select name="preferredContact" label="Prefiero que me contacten por" placeholder="Cualquier medio" className="sm:col-span-2"
            options={[{ value: "WHATSAPP", label: "WhatsApp" }, { value: "PHONE", label: "Llamada" }, { value: "EMAIL", label: "Correo" }]} />
          <ConsentBox />
          <div className="sm:col-span-2"><SubmitButton pendingText="Enviando…">Enviar precalificación</SubmitButton></div>
        </div>
      </div>
    </ActionForm>
  );
}
