import { erpPage } from "@/components/ui/page";
import { requirePage } from "@/server/auth/next";
import { supplierOptions, userOptions, vehicleOptions } from "@/server/lookups";
import { PageHeader, Panel } from "@/components/ui/kit";
import { ActionForm, Field, Select, SubmitButton, TextArea } from "@/components/ui/form";
import { MAINTENANCE_TYPE, opts } from "@/lib/labels";
import { createOrderAction } from "../actions";

export const metadata = { title: "Nueva orden de mantenimiento" };

async function NewOrderPage(props: { searchParams: Promise<{ vehiculo?: string }> }) {
  const ctx = await requirePage("maintenance.manage");
  const { vehiculo } = await props.searchParams;
  const [vehicles, suppliers, users] = await Promise.all([
    vehicleOptions(ctx, ["ACQUIRED", "RECEIVED", "IN_INSPECTION", "IN_REPAIR", "READY_FOR_SALE", "AVAILABLE", "RESERVED", "IN_NEGOTIATION", "SOLD"]),
    supplierOptions(["WORKSHOP", "PARTS", "SERVICES"]),
    userOptions("maintenance.manage"),
  ]);
  return (
    <>
      <PageHeader title="Nueva orden de mantenimiento" back={{ href: "/app/mantenimiento", label: "Mantenimiento" }} />
      <Panel className="max-w-2xl">
        <ActionForm action={createOrderAction} className="grid gap-3 sm:grid-cols-2">
          <Select name="vehicleId" label="Vehículo" options={vehicles.map(({ value, label }) => ({ value, label }))} placeholder="Selecciona" defaultValue={vehiculo ?? ""} required className="sm:col-span-2" />
          <Select name="type" label="Tipo de trabajo" options={opts(MAINTENANCE_TYPE)} />
          <Field name="scheduledAt" label="Fecha programada" type="date" />
          <Select name="supplierId" label="Taller externo" options={suppliers} placeholder="Trabajo interno" />
          <Select name="responsibleId" label="Responsable" options={users} placeholder="Yo" />
          <TextArea name="description" label="Trabajo a realizar" rows={4} required className="sm:col-span-2" />
          <div className="sm:col-span-2"><SubmitButton>Crear orden</SubmitButton></div>
        </ActionForm>
      </Panel>
    </>
  );
}
export default erpPage(NewOrderPage);
