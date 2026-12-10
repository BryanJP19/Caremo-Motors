import Link from "next/link";
import { erpPage } from "@/components/ui/page";
import { requirePage } from "@/server/auth/next";
import { can } from "@/server/rbac/guard";
import { getQuotation } from "@/server/modules/sales/service";
import { Badge, DL, PageHeader, Panel } from "@/components/ui/kit";
import { ActionButton } from "@/components/ui/form";
import { date, money } from "@/lib/format";
import { QUOTATION_STATUS, QUOTATION_STATUS_TONE } from "@/lib/labels";
import { markQuotationAction } from "../../actions";

export const metadata = { title: "Cotización" };

async function QuotationPage(props: { params: Promise<{ id: string }> }) {
  const ctx = await requirePage("sales.read.own", "sales.read.all");
  const { id } = await props.params;
  const q = await getQuotation(ctx, id);
  const open = ["DRAFT", "SENT", "ACCEPTED"].includes(q.status);
  const manage = can(ctx, "quotations.manage");
  const customer = q.customer.companyName || `${q.customer.firstName} ${q.customer.lastName ?? ""}`.trim();
  return (
    <>
      <PageHeader title={`Cotización ${q.number}`} back={{ href: "/app/ventas/cotizaciones", label: "Cotizaciones" }}
        description={<span className="flex items-center gap-2"><Badge tone={QUOTATION_STATUS_TONE[q.status]}>{QUOTATION_STATUS[q.status]}</Badge><span>Válida hasta el {date(q.validUntil)}</span></span>}
        actions={
          <>
            <Link href={`/documentos/cotizacion/${q.id}`} target="_blank" className="btn btn-secondary">Imprimir o guardar PDF</Link>
            {manage && q.status === "DRAFT" && <ActionButton action={markQuotationAction} fields={{ id: q.id, status: "SENT" }}>Marcar como enviada</ActionButton>}
            {manage && q.status === "SENT" && <ActionButton action={markQuotationAction} fields={{ id: q.id, status: "ACCEPTED" }}>Aceptada por el cliente</ActionButton>}
            {manage && ["DRAFT", "SENT"].includes(q.status) && <ActionButton action={markQuotationAction} fields={{ id: q.id, status: "REJECTED" }} variant="ghost" confirm="¿Marcar la cotización como rechazada?">Rechazada</ActionButton>}
            {can(ctx, "sales.create") && open && <Link href={`/app/ventas/nueva?cotizacion=${q.id}`} className="btn btn-primary">Convertir en venta</Link>}
            {q.sale && <Link href={`/app/ventas/${q.sale.id}`} className="btn btn-primary">Ver venta {q.sale.number}</Link>}
          </>
        } />
      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="Propuesta">
          <DL cols={2} items={[
            ["Cliente", <Link key="c" className="link" href={`/app/clientes/${q.customerId}`}>{customer}</Link>],
            ["Vehículo", <Link key="v" className="link" href={`/app/inventario/${q.vehicleId}`}>{q.vehicle.brand.name} {q.vehicle.model.name} {q.vehicle.year}</Link>],
            ["Precio", money(q.price)], ["Descuento", money(q.discount)], ["Impuestos", money(q.taxAmount)], ["Total", <b key="t">{money(q.total)}</b>],
            ["Inicial propuesto", q.downPayment ? money(q.downPayment) : "—"], ["Vendedor", q.seller?.name ?? "—"],
            ["Descuento autorizado", q.discountApprovedById ? "Sí, por usuario con autorización" : "No requerido"],
            ["Oportunidad", q.opportunity ? <Link key="o" className="link" href={`/app/crm/oportunidades/${q.opportunity.id}`}>Ver</Link> : "—"],
          ]} />
          {q.notes && <p className="mt-3 whitespace-pre-line text-[13.5px]">{q.notes}</p>}
        </Panel>
        <Panel title="Envío al cliente">
          <p className="text-[13.5px]">Genera el PDF con "Imprimir o guardar PDF" y compártelo por correo o WhatsApp. Al marcarla como enviada, la oportunidad avanza a "Cotización enviada".</p>
          {q.customer.phone && <a className="btn btn-secondary mt-3" target="_blank" rel="noreferrer" href={`https://wa.me/1${q.customer.phone}?text=${encodeURIComponent(`Hola ${q.customer.firstName}, le comparto la cotización ${q.number} del ${q.vehicle.brand.name} ${q.vehicle.model.name} ${q.vehicle.year}.`)}`}>Abrir conversación de WhatsApp</a>}
        </Panel>
      </div>
    </>
  );
}
export default erpPage(QuotationPage);
