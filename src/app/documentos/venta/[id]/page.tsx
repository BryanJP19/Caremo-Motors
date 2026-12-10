import { erpPage } from "@/components/ui/page";
import { requirePage } from "@/server/auth/next";
import { getSale } from "@/server/modules/sales/service";
import { db } from "@/server/db";
import { date, dateTime, money, phone } from "@/lib/format";
import { PAYMENT_METHOD } from "@/lib/labels";
import { Rows, Sheet } from "../../doc-kit";

export const metadata = { title: "Documento de venta" };

async function SaleDocument(props: { params: Promise<{ id: string }>; searchParams: Promise<{ recibo?: string }> }) {
  const ctx = await requirePage("sales.read.own", "sales.read.all");
  const [{ id }, { recibo }] = await Promise.all([props.params, props.searchParams]);
  const [s, company] = await Promise.all([getSale(ctx, id), db.companySettings.findUniqueOrThrow({ where: { id: 1 } })]);
  const customer = s.customer.companyName || `${s.customer.firstName} ${s.customer.lastName ?? ""}`.trim();
  const invoice = s.invoices.find((i) => i.kind === "INTERNAL" && !i.voidedAt);
  const payment = recibo ? s.payments.find((p) => p.id === recibo && !p.voidedAt) : null;

  if (payment) {
    return (
      <Sheet company={company} title="Recibo de pago" number={payment.receiptNumber} date={dateTime(payment.receivedAt)}
        note="Recibo interno de ingreso. No sustituye un comprobante fiscal.">
        <p className="mb-6 text-[14px]">Recibimos de <b>{customer}</b> la suma de <b>{money(payment.amount)}</b> por concepto de pago {payment.isDownPayment ? "inicial " : ""}de la venta {s.number}: {s.vehicle.brand.name} {s.vehicle.model.name} {s.vehicle.year}, VIN {s.vehicle.vin}.</p>
        <Rows rows={[["Método", PAYMENT_METHOD[payment.method]], ["Referencia", payment.reference ?? "—"], ["Total de la venta", money(s.total)], ["Saldo actual", money(s.balance)]]} />
        <div className="mt-16 grid grid-cols-2 gap-12 text-center text-[12px]"><p className="border-t border-ink pt-2">Recibido por</p><p className="border-t border-ink pt-2">Cliente</p></div>
      </Sheet>
    );
  }

  return (
    <Sheet company={company} title="Documento interno de venta" number={invoice?.number ?? s.number} date={date(s.soldAt)}
      note={<>Documento interno, sin valor fiscal. Venta {s.number}. La factura con NCF o e-CF se emite por el canal fiscal autorizado.</>}>
      <section className="mb-6 grid grid-cols-2 gap-6">
        <div><p className="text-[11px] text-muted">Cliente</p><p className="font-semibold">{customer}</p><p>{s.customer.documentNumber ? `Documento ${s.customer.documentNumber}` : ""}</p><p>{phone(s.customer.phone)}</p><p>{s.customer.address}</p></div>
        <div><p className="text-[11px] text-muted">Vehículo</p><p className="font-semibold">{s.vehicle.brand.name} {s.vehicle.model.name} {s.vehicle.year}</p><p>VIN {s.vehicle.vin}</p><p>{[s.vehicle.colorExt && `Color ${s.vehicle.colorExt}`, `${s.vehicle.mileage.toLocaleString("es-DO")} km`].filter(Boolean).join(", ")}</p></div>
      </section>
      <Rows rows={[["Precio", money(s.price)], ["Descuento", `−${money(s.discount)}`], ["Subtotal", money(Number(s.price) - Number(s.discount))], ["Impuestos", money(s.taxAmount)], [<b key="t">Total</b>, <b key="tv">{money(s.total)}</b>], ["Pagado", money(s.paidAmount)], ["Saldo pendiente", money(s.balance)]]} />
      <p className="mt-6">Vendedor: {s.seller?.name ?? "—"}</p>
      <div className="mt-16 grid grid-cols-2 gap-12 text-center text-[12px]"><p className="border-t border-ink pt-2">{company.tradeName}</p><p className="border-t border-ink pt-2">Cliente</p></div>
    </Sheet>
  );
}

export default erpPage(SaleDocument);
