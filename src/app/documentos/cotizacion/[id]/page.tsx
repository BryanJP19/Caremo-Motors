import { erpPage } from "@/components/ui/page";
import { requirePage } from "@/server/auth/next";
import { getQuotation } from "@/server/modules/sales/service";
import { db } from "@/server/db";
import { date, money, num } from "@/lib/format";
import { BODY_TYPE, FUEL, TRANSMISSION } from "@/lib/labels";
import { Rows, Sheet } from "../../doc-kit";

export const metadata = { title: "Cotización" };

async function QuotationDocument(props: { params: Promise<{ id: string }> }) {
  const ctx = await requirePage("sales.read.own", "sales.read.all");
  const { id } = await props.params;
  const [q, company] = await Promise.all([getQuotation(ctx, id), db.companySettings.findUniqueOrThrow({ where: { id: 1 } })]);
  const customer = q.customer.companyName || `${q.customer.firstName} ${q.customer.lastName ?? ""}`.trim();
  const v = q.vehicle;
  return (
    <Sheet company={company} title="Cotización" number={q.number} date={date(q.createdAt)}
      note={<>Válida hasta el {date(q.validUntil)}. Precios en pesos dominicanos (RD$). Sujeta a disponibilidad del vehículo. El financiamiento está sujeto a aprobación de la entidad financiera.</>}>
      <p className="mb-6">Estimado(a) <b>{customer}</b>: le presentamos la siguiente propuesta.</p>
      <section className="mb-6">
        <p className="text-[15px] font-bold">{v.brand.name} {v.model.name} {v.year} {v.version ?? ""}</p>
        <p className="text-text">{BODY_TYPE[v.bodyType] ?? v.bodyType}, {TRANSMISSION[v.transmission] ?? v.transmission}, {FUEL[v.fuel] ?? v.fuel}, {num(v.mileage)} km{v.colorExt ? `, color ${v.colorExt}` : ""}</p>
      </section>
      <Rows rows={[
        ["Precio", money(q.price)], ["Descuento", `−${money(q.discount)}`], ["Impuestos", money(q.taxAmount)], [<b key="t">Total</b>, <b key="tv">{money(q.total)}</b>],
        ...(q.downPayment ? [["Inicial propuesto", money(q.downPayment)] as [string, string], ["Monto a financiar", money(Number(q.total) - Number(q.downPayment))] as [string, string]] : []),
      ]} />
      {q.notes && <p className="mt-6 whitespace-pre-line">{q.notes}</p>}
      <p className="mt-8">Atentamente,<br /><b>{q.seller?.name}</b>{q.seller?.email && <>, {q.seller.email}</>}</p>
    </Sheet>
  );
}

export default erpPage(QuotationDocument);
