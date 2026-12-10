import { erpPage } from "@/components/ui/page";
import { requirePage } from "@/server/auth/next";
import { PageHeader } from "@/components/ui/kit";
import { DealForm } from "../../deal-form";
import { dealData } from "../../deal-data";
import { createQuotationAction } from "../../actions";

export const metadata = { title: "Nueva cotización" };

async function NewQuotationPage(props: { searchParams: Promise<Record<string, string | undefined>> }) {
  const ctx = await requirePage("quotations.manage");
  const data = await dealData(ctx, await props.searchParams, "quotation");
  return (
    <>
      <PageHeader title="Nueva cotización" back={{ href: "/app/ventas/cotizaciones", label: "Cotizaciones" }} />
      <DealForm kind="quotation" action={createQuotationAction} {...data} />
    </>
  );
}
export default erpPage(NewQuotationPage);
