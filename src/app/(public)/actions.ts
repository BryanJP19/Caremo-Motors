"use server";

import { z } from "zod";
import { publicAction } from "@/server/action";
import { createLead } from "@/server/modules/crm/service";
import { activeCampaignCode, assertPublicVehicle } from "@/server/modules/site/public";
import { money } from "@/lib/format";

const INTEREST = {
  INFO: "Quiere información",
  TEST_DRIVE: "Solicita prueba de manejo",
  FINANCING: "Solicita financiamiento",
  TRADE_IN: "Quiere entregar su vehículo como parte de pago",
  SERVICE: "Consulta de servicio",
} as const;

const base = {
  fullName: z.string({ error: "Escribe tu nombre." }).min(3, "Escribe tu nombre y apellido.").max(120),
  phone: z.string().regex(/^[+\d\s()-]{7,20}$/, "Teléfono no válido.").optional(),
  email: z.email("Correo no válido.").max(200).optional(),
  preferredContact: z.enum(["PHONE", "WHATSAPP", "EMAIL"]).optional(),
  message: z.string().max(1500, "Máximo 1500 caracteres.").optional(),
  vehicleId: z.string().max(40).optional(),
  campaignCode: z.string().max(60).optional(),
  consent: z.preprocess((v) => v === "on" || v === "true", z.boolean()),
};
const needsContact = (d: { phone?: string; email?: string }) => !!(d.phone || d.email);
const contactIssue = { message: "Déjanos un teléfono o un correo para responderte.", path: ["phone"] };

const leadForm = z.object({ ...base, interest: z.enum(["INFO", "TEST_DRIVE", "FINANCING", "TRADE_IN", "SERVICE"]).default("INFO") }).refine(needsContact, contactIssue);

async function register(d: z.infer<typeof leadForm>, extra?: string) {
  const vehicleId = d.vehicleId ? await assertPublicVehicle(d.vehicleId) : null;
  const message = [INTEREST[d.interest], extra, d.message].filter(Boolean).join("\n\n");
  await createLead(null, {
    fullName: d.fullName, phone: d.phone, email: d.email, preferredContact: d.preferredContact,
    vehicleId: vehicleId ?? undefined, source: "WEBSITE", campaignCode: await activeCampaignCode(d.campaignCode),
    message, marketingConsent: d.consent,
  });
}

/** Contacto general, interés en un vehículo, prueba de manejo o parte de pago. */
export const publicLeadAction = publicAction("lead", { max: 5, windowSeconds: 600 }, leadForm, async (d) => {
  await register(d);
  return { message: "Recibimos tu solicitud. Un asesor te contactará en horario laboral." };
});

/** Precalificación: guarda la simulación que vio la persona para que el asesor parta de ahí. */
const financingForm = z.object({
  ...base,
  price: z.coerce.number().positive().max(999_999_999),
  downPayment: z.coerce.number().min(0).max(999_999_999),
  termMonths: z.coerce.number().int().min(6).max(120),
  annualRate: z.coerce.number().min(0).max(100),
  monthlyIncome: z.coerce.number().min(0).max(999_999_999).optional(),
  employment: z.enum(["EMPLOYED", "SELF_EMPLOYED", "BUSINESS", "OTHER"]).optional(),
}).refine(needsContact, contactIssue).refine((d) => d.downPayment < d.price, { message: "El inicial debe ser menor que el precio.", path: ["downPayment"] });

const EMPLOYMENT = { EMPLOYED: "Empleado", SELF_EMPLOYED: "Independiente", BUSINESS: "Dueño de negocio", OTHER: "Otro" };

export const publicFinancingAction = publicAction("financing", { max: 5, windowSeconds: 600 }, financingForm, async (d) => {
  const sim = [
    `Simulación en la web: precio ${money(d.price)}, inicial ${money(d.downPayment)}, ${d.termMonths} meses, tasa referencial ${d.annualRate}%.`,
    d.monthlyIncome ? `Ingreso mensual declarado: ${money(d.monthlyIncome)}.` : null,
    d.employment ? `Situación laboral: ${EMPLOYMENT[d.employment]}.` : null,
  ].filter(Boolean).join(" ");
  await register({ ...d, interest: "FINANCING" }, sim);
  return { message: "Recibimos tu solicitud de precalificación. Un asesor revisará las opciones con las entidades financieras y te contactará." };
});
