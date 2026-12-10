import Link from "next/link";
import { erpPage } from "@/components/ui/page";
import { requirePage } from "@/server/auth/next";
import { can } from "@/server/rbac/guard";
import { getSale } from "@/server/modules/sales/service";
import { financeLookups } from "@/server/modules/finance/service";
import { Badge, DL, PageHeader, Panel, Stat } from "@/components/ui/kit";
import { ActionForm, Checkbox, Field, SubmitButton } from "@/components/ui/form";
import { date, dateTime, money, phone } from "@/lib/format";
import { COMMISSION_STATUS, COMMISSION_STATUS_TONE, FINANCING_STATUS, PAYMENT_METHOD, SALE_STATUS, SALE_STATUS_TONE } from "@/lib/labels";
import { PaymentForm } from "../payment-form";
import { cancelSaleAction, deliverSaleAction, recordPaymentAction, voidPaymentAction } from "../actions";

export const metadata = { title: "Venta" };

async function SalePage(props: { params: Promise<{ id: string }> }) {
  const ctx = await requirePage("sales.read.own", "sales.read.all");
  const { id } = await props.params;
  const s = await getSale(ctx, id);
  const canPay = can(ctx, "payments.record") && ["OPEN"].includes(s.status) && Number(s.balance) > 0;
  const lookups = canPay ? await financeLookups(ctx) : null;
  const customer = s.customer.companyName || `${s.customer.firstName} ${s.customer.lastName ?? ""}`.trim();
  const live = s.status !== "CANCELLED";
  const activePayments = s.payments.filter((p) => !p.voidedAt);

  return (
    <>
      <PageHeader title={`Venta ${s.number}`} back={{ href: "/app/ventas", label: "Ventas" }}
        description={<span className="flex flex-wrap items-center gap-2"><Badge tone={SALE_STATUS_TONE[s.status]}>{SALE_STATUS[s.status]}</Badge><span>{dateTime(s.soldAt)}</span><span>{s.branch.name}</span></span>}
        actions={live && <Link href={`/documentos/venta/${s.id}`} className="btn btn-secondary" target="_blank">Imprimir documento</Link>} />

      {s.status === "CANCELLED" && <p className="mb-5 rounded-[8px] border border-signal/30 bg-signal-50 px-3 py-2 text-[13px] text-signal">Venta anulada el {dateTime(s.cancelledAt)}: {s.cancelReason}</p>}

      <section className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-3 2xl:grid-cols-5">
        <Stat label="Total" value={money(s.total)} sub={Number(s.discount) ? `Descuento ${money(s.discount)}` : undefined} />
        <Stat label="Pagado" value={money(s.paidAmount)} />
        <Stat label="Saldo" value={money(s.balance)} tone={Number(s.balance) > 0 && live ? "down" : undefined} />
        {s.showProfit && <Stat label="Costo del vehículo" value={money(s.costAtSale)} />}
        {s.showProfit && <Stat label="Ganancia bruta" value={money(s.grossProfit)} tone={Number(s.grossProfit) < 0 ? "down" : undefined} />}
      </section>

      <div className="grid gap-5 xl:grid-cols-[1fr_380px]">
        <div className="space-y-5">
          <Panel title="Operación">
            <DL cols={3} items={[
              ["Cliente", <Link key="c" className="link" href={`/app/clientes/${s.customerId}`}>{customer}</Link>], ["Teléfono", phone(s.customer.phone)],
              ["Vehículo", <Link key="v" className="link" href={`/app/inventario/${s.vehicleId}`}>{s.vehicle.brand.name} {s.vehicle.model.name} {s.vehicle.year}</Link>],
              ["VIN", <span key="vin" className="tnum">{s.vehicle.vin}</span>], ["Vendedor", s.seller?.name ?? "—"],
              ["Precio", money(s.price)], ["Descuento", money(s.discount)], ["Impuestos", money(s.taxAmount)],
              ["Cotización", s.quotation ? <Link key="q" className="link" href={`/app/ventas/cotizaciones/${s.quotation.id}`}>{s.quotation.number}</Link> : "—"],
              ["Oportunidad", s.opportunity ? <Link key="o" className="link" href={`/app/crm/oportunidades/${s.opportunity.id}`}>Ver</Link> : "—"],
              ["Vence el cobro", s.receivable ? date(s.receivable.dueDate) : "—"], ["Entregado", s.deliveredAt ? dateTime(s.deliveredAt) : "Pendiente"],
            ]} />
            {s.notes && <p className="mt-3 whitespace-pre-line text-[13.5px]">{s.notes}</p>}
          </Panel>

          <Panel title="Pagos" bodyClassName="p-0">
            {s.payments.length === 0 ? <p className="p-4 text-[13px] text-muted">Aún no hay pagos.</p> : (
              <table className="table">
                <thead><tr><th>Recibo</th><th>Fecha</th><th>Método</th><th>Referencia</th><th className="num">Monto</th><th /></tr></thead>
                <tbody>{s.payments.map((p) => (
                  <tr key={p.id} className={p.voidedAt ? "text-muted line-through" : ""}>
                    <td>{p.receiptNumber}{p.isDownPayment && <span className="ml-1 text-[11.5px] text-muted no-underline">(inicial)</span>}</td>
                    <td>{dateTime(p.receivedAt)}</td><td>{PAYMENT_METHOD[p.method]}</td><td>{p.reference ?? "—"}{p.voidedAt && <div className="text-[12px] no-underline">Anulado: {p.voidReason}</div>}</td>
                    <td className="num">{money(p.amount)}</td>
                    <td className="text-right">
                      {!p.voidedAt && live && (
                        <div className="flex justify-end gap-2">
                          <Link className="link text-[12.5px]" href={`/documentos/venta/${s.id}?recibo=${p.id}`} target="_blank">Recibo</Link>
                          {can(ctx, "payments.void") && s.status !== "DELIVERED" && (
                            <details className="text-left"><summary className="cursor-pointer text-[12.5px] text-muted">Anular</summary>
                              <ActionForm action={voidPaymentAction} className="mt-2 flex gap-2"><input type="hidden" name="id" value={p.id} /><input name="reason" className="input" placeholder="Motivo" aria-label="Motivo" required /><SubmitButton size="sm" variant="danger">Anular</SubmitButton></ActionForm>
                            </details>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}</tbody>
              </table>
            )}
          </Panel>

          {s.commissions.length > 0 && (
            <Panel title="Comisión del vendedor" bodyClassName="p-0">
              <table className="table"><tbody>{s.commissions.map((c) => (
                <tr key={c.id}><td>{c.user.name}</td><td className="num">{Number(c.rate)}% de {money(c.base)}</td><td className="num">{money(c.amount)}</td><td><Badge tone={COMMISSION_STATUS_TONE[c.status]}>{COMMISSION_STATUS[c.status]}</Badge></td></tr>
              ))}</tbody></table>
            </Panel>
          )}
          {s.financing.length > 0 && (
            <Panel title="Financiamiento">
              {s.financing.map((f) => <p key={f.id} className="text-[13.5px]"><Link className="link" href={`/app/financiamiento/${f.id}`}>{f.institution?.name ?? "Solicitud"}</Link>: {money(f.amount)} a {f.termMonths} meses, {FINANCING_STATUS[f.status].toLowerCase()}</p>)}
            </Panel>
          )}
        </div>

        <aside className="space-y-5">
          {canPay && lookups && (
            <Panel title="Registrar pago">
              <PaymentForm action={recordPaymentAction} saleId={s.id} balance={Number(s.balance)} registers={lookups.registers} banks={lookups.banks} />
            </Panel>
          )}
          {can(ctx, "sales.deliver") && ["OPEN", "PAID"].includes(s.status) && (
            <Panel title="Entrega del vehículo">
              <ActionForm action={deliverSaleAction} className="space-y-3">
                <input type="hidden" name="id" value={s.id} />
                <Field name="note" label="Nota de entrega" />
                {Number(s.balance) > 0 && (can(ctx, "sales.discount.approve")
                  ? <Checkbox name="allowWithBalance" label={`Autorizo entregar con saldo de ${money(s.balance)}`} />
                  : <p className="text-[12.5px] text-muted">Con saldo pendiente solo un gerente puede autorizar la entrega.</p>)}
                <SubmitButton>Registrar entrega</SubmitButton>
              </ActionForm>
            </Panel>
          )}
          <Panel title="Documentos">
            {s.invoices.length === 0 ? <p className="text-[13px] text-muted">Sin documentos.</p> : (
              <ul className="space-y-1 text-[13.5px]">{s.invoices.map((i) => (
                <li key={i.id} className={i.voidedAt ? "text-muted line-through" : ""}>{i.kind === "INTERNAL" ? "Documento interno de venta" : "Comprobante fiscal"} {i.number}{i.ncf && `, NCF ${i.ncf}`}</li>
              ))}</ul>
            )}
            <p className="mt-2 text-[12px] text-muted">El documento interno no es un comprobante fiscal. La emisión de NCF y e-CF requiere la integración con la DGII (pendiente de configurar).</p>
          </Panel>
          {can(ctx, "sales.cancel") && ["OPEN", "PAID"].includes(s.status) && (
            <Panel title="Anular venta">
              {activePayments.length > 0 ? <p className="text-[13px] text-muted">Para anularla, primero anula los {activePayments.length} pago(s) registrados.</p> : (
                <ActionForm action={cancelSaleAction} className="space-y-3">
                  <input type="hidden" name="id" value={s.id} />
                  <Field name="reason" label="Motivo" required />
                  <SubmitButton variant="danger">Anular venta</SubmitButton>
                </ActionForm>
              )}
            </Panel>
          )}
        </aside>
      </div>
    </>
  );
}
export default erpPage(SalePage);
