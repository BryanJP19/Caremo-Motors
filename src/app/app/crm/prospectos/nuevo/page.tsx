import { erpPage } from "@/components/ui/page";
import { requirePage } from "@/server/auth/next";
import { can } from "@/server/rbac/guard";
import { sellers } from "@/server/modules/crm/service";
import { vehicleOptions } from "@/server/lookups";
import { PageHeader, Panel } from "@/components/ui/kit";
import { ActionForm, Field, Select, SubmitButton, TextArea } from "@/components/ui/form";
import { CONTACT_METHOD, LEAD_SOURCE, opts } from "@/lib/labels";
import { createLeadAction } from "../../actions";

export const metadata = { title: "Registrar prospecto" };

async function NewLeadPage() {
  const ctx = await requirePage("leads.manage");
  const [vehicles, team] = await Promise.all([
    vehicleOptions(ctx, ["AVAILABLE", "IN_NEGOTIATION", "READY_FOR_SALE", "RESERVED"]),
    can(ctx, "leads.assign") ? sellers(ctx) : Promise.resolve([]),
  ]);
  return (
    <>
      <PageHeader title="Registrar prospecto" back={{ href: "/app/crm/prospectos", label: "Prospectos" }}
        description="Si el teléfono, correo o documento ya pertenece a un cliente, se vincula a él en lugar de crear uno nuevo. Sin vendedor elegido, la regla de asignación automática lo reparte." />
      <Panel>
        <ActionForm action={createLeadAction} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field name="fullName" label="Nombre completo" required />
          <Field name="phone" label="Teléfono" type="tel" />
          <Field name="email" label="Correo" type="email" />
          <Select name="source" label="Origen" options={opts(LEAD_SOURCE)} defaultValue="WALK_IN" required />
          <Select name="preferredContact" label="Medio preferido" options={opts(CONTACT_METHOD)} placeholder="Sin indicar" />
          <Field name="budget" label="Presupuesto (RD$)" type="number" min={0} step="1000" />
          <Select name="vehicleId" label="Vehículo de interés (inventario)" options={vehicles} placeholder="Ninguno en particular" className="lg:col-span-2" />
          <Field name="vehicleInterest" label="O describe lo que busca" placeholder="Ej.: jeepeta 2020 o más reciente" />
          {team.length > 0 && <Select name="assignedToId" label="Asignar a" options={team.map((u) => ({ value: u.id, label: u.name }))} placeholder="Asignación automática" />}
          <Field name="campaignCode" label="Código de campaña" hint="Si llegó por una campaña." />
          <TextArea name="message" label="Mensaje o comentario" rows={3} className="sm:col-span-2 lg:col-span-3" />
          <div className="flex justify-end sm:col-span-2 lg:col-span-3"><SubmitButton>Registrar prospecto</SubmitButton></div>
        </ActionForm>
      </Panel>
    </>
  );
}
export default erpPage(NewLeadPage);
