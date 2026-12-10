import { erpPage } from "@/components/ui/page";
import { requirePage } from "@/server/auth/next";
import { PageHeader } from "@/components/ui/kit";
import { DealForm } from "../deal-form";
import { dealData } from "../deal-data";
import { createSaleAction } from "../actions";

export const metadata = { title: "Registrar venta" };

async function NewSalePage(props: { searchParams: Promise<Record<string, string | undefined>> }) {
  const ctx = await requirePage("sales.create");
  const data = await dealData(ctx, await props.searchParams, "sale");
  return (
    <>
      <PageHeader title="Registrar venta" back={{ href: "/app/ventas", label: "Ventas" }}
        description="El sistema bloquea el vehículo mientras se registra: no puede venderse dos veces. Si está reservado, solo se vende al cliente de la reserva." />
      <DealForm kind="sale" action={createSaleAction} {...data} />
    </>
  );
}
export default erpPage(NewSalePage);
