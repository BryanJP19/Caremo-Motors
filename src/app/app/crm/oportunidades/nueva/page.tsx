import Link from "next/link";
import { erpPage } from "@/components/ui/page";
import { requirePage } from "@/server/auth/next";
import { customerOptions, vehicleOptions } from "@/server/lookups";
import { Empty, PageHeader, Panel } from "@/components/ui/kit";
import { ActionForm, Field, Select, SubmitButton } from "@/components/ui/form";
import { LEAD_SOURCE, opts } from "@/lib/labels";
import { createOpportunityAction } from "../../actions";

export const metadata = { title: "Nueva oportunidad" };

async function NewOpportunityPage(props: { searchParams: Promise<{ cliente?: string; vehiculo?: string }> }) {
  const ctx = await requirePage("opportunities.manage");
  const sp = await props.searchParams;
  const [customers, vehicles] = await Promise.all([customerOptions(ctx), vehicleOptions(ctx, ["AVAILABLE", "IN_NEGOTIATION", "READY_FOR_SALE", "RESERVED"])]);
  return (
    <>
      <PageHeader title="Nueva oportunidad" back={{ href: "/app/crm", label: "Pipeline" }} />
      {customers.length === 0 ? (
        <Empty title="Primero registra el cliente" action={<Link className="btn btn-primary" href="/app/clientes/nuevo">Nuevo cliente</Link>} />
      ) : (
        <Panel>
          <ActionForm action={createOpportunityAction} className="grid gap-4 sm:grid-cols-2">
            <Select name="customerId" label="Cliente" required options={customers} placeholder="Selecciona…" defaultValue={sp.cliente ?? ""} />
            <Select name="vehicleId" label="Vehículo" options={vehicles} placeholder="Sin vehículo definido" defaultValue={sp.vehiculo ?? ""} />
            <Field name="title" label="Título" hint="Opcional; se genera con el cliente y el vehículo." />
            <Field name="amount" label="Monto estimado (RD$)" type="number" min={0} hint="Si eliges vehículo se usa su precio." />
            <Field name="expectedCloseDate" label="Cierre esperado" type="date" />
            <Select name="source" label="Origen" options={opts(LEAD_SOURCE)} placeholder="Sin indicar" />
            <div className="flex justify-end sm:col-span-2"><SubmitButton>Crear oportunidad</SubmitButton></div>
          </ActionForm>
        </Panel>
      )}
    </>
  );
}
export default erpPage(NewOpportunityPage);
