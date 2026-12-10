import { Field, Select, TextArea } from "@/components/ui/form";
import { CAMPAIGN_CHANNEL, CAMPAIGN_STATUS, opts } from "@/lib/labels";

export type CampaignValues = { code?: string; name?: string; channel?: string; kind?: string; budget?: string; spent?: string; startDate?: string; endDate?: string; status?: string; description?: string | null };

export function CampaignFields({ v = {} }: { v?: CampaignValues }) {
  return (
    <>
      <Field name="name" label="Nombre" defaultValue={v.name} required className="sm:col-span-2" />
      <Field name="code" label="Código para enlaces" defaultValue={v.code} required hint="Minúsculas y guiones, p. ej. suv-diciembre. Identifica de dónde vienen los prospectos." />
      <Select name="channel" label="Canal" options={opts(CAMPAIGN_CHANNEL)} defaultValue={v.channel} />
      <Select name="kind" label="Tipo" options={[{ value: "CAMPAIGN", label: "Campaña" }, { value: "PROMOTION", label: "Promoción" }]} defaultValue={v.kind} />
      <Select name="status" label="Estado" options={opts(CAMPAIGN_STATUS)} defaultValue={v.status} />
      <Field name="startDate" label="Inicio" type="date" defaultValue={v.startDate} required />
      <Field name="endDate" label="Fin" type="date" defaultValue={v.endDate} />
      <Field name="budget" label="Presupuesto (RD$)" type="number" min="0" step="100" defaultValue={v.budget ?? "0"} />
      <Field name="spent" label="Invertido a la fecha (RD$)" type="number" min="0" step="100" defaultValue={v.spent ?? "0"} hint="Actualízalo con lo facturado por la plataforma." />
      <TextArea name="description" label="Descripción u oferta" rows={3} defaultValue={v.description ?? ""} className="sm:col-span-2" />
    </>
  );
}
