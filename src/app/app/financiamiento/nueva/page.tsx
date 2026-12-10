import { erpPage } from "@/components/ui/page";
import { requirePage } from "@/server/auth/next";
import { customerOptions, vehicleOptions } from "@/server/lookups";
import { db } from "@/server/db";
import { PageHeader, Panel } from "@/components/ui/kit";
import { ActionForm, Select, SubmitButton, TextArea } from "@/components/ui/form";
import { FinancingSimulator } from "@/components/financing/simulator";
import { createFinancingAction } from "../actions";

export const metadata = { title: "Nueva solicitud de financiamiento" };

async function NewFinancingPage(props: { searchParams: Promise<{ cliente?: string; venta?: string }> }) {
  const ctx = await requirePage("financing.manage");
  const sp = await props.searchParams;
  const [customers, vehicles, institutions] = await Promise.all([
    customerOptions(ctx),
    vehicleOptions(ctx, ["READY_FOR_SALE", "AVAILABLE", "RESERVED", "IN_NEGOTIATION", "SOLD"]),
    db.financialInstitution.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
  ]);
  return (
    <>
      <PageHeader title="Nueva solicitud de financiamiento" back={{ href: "/app/financiamiento", label: "Financiamiento" }} />
      <Panel className="max-w-3xl">
        <ActionForm action={createFinancingAction} className="space-y-4">
          {sp.venta && <input type="hidden" name="saleId" value={sp.venta} />}
          <div className="grid gap-3 sm:grid-cols-2">
            <Select name="customerId" label="Cliente" options={customers} placeholder="Selecciona" defaultValue={sp.cliente ?? ""} required />
            <Select name="institutionId" label="Entidad" options={institutions.map((i) => ({ value: i.id, label: `${i.name}${i.defaultRate ? ` (${Number(i.defaultRate)}%)` : ""}` }))} placeholder="Por definir" />
          </div>
          {vehicles.length === 0 && <p className="rounded border border-warn/30 bg-warn-50 px-3 py-2 text-[13px]">No hay vehículos listos para la venta en tus sucursales. Un vehículo debe estar disponible, reservado, en negociación o vendido para financiarlo.</p>}
          <FinancingSimulator names vehicles={vehicles.map((v) => ({ value: v.value, label: v.label, price: v.price }))} />
          <TextArea name="notes" label="Notas del expediente" rows={3} placeholder="Ingresos declarados, documentos recibidos, garante…" />
          <SubmitButton>Crear solicitud</SubmitButton>
        </ActionForm>
      </Panel>
    </>
  );
}
export default erpPage(NewFinancingPage);
