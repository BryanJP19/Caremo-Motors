/* eslint-disable react-hooks/purity -- Server Component: se renderiza una vez por petición, la hora actual es intencional. */
import Link from "next/link";
import { erpPage } from "@/components/ui/page";
import { requirePage } from "@/server/auth/next";
import { can } from "@/server/rbac/guard";
import { financeLookups, listPayables } from "@/server/modules/finance/service";
import { Badge, Empty, PageHeader, Panel, Stat, Tabs } from "@/components/ui/kit";
import { ActionForm, Field, Select, SubmitButton } from "@/components/ui/form";
import { date, money } from "@/lib/format";
import { fromCents, sumCents } from "@/lib/money";
import { DEBT_STATUS, DEBT_STATUS_TONE, PAYMENT_METHOD } from "@/lib/labels";
import { PayPayableForm } from "../money-forms";
import { createPayableAction, payPayableAction } from "../actions";

export const metadata = { title: "Cuentas por pagar" };

async function PayablesPage(props: { searchParams: Promise<{ ver?: string }> }) {
  const ctx = await requirePage("finance.read");
  const { ver = "abiertas" } = await props.searchParams;
  const [rows, lk] = await Promise.all([listPayables(ctx, ver !== "todas"), financeLookups(ctx)]);
  const manage = can(ctx, "payables.manage");
  const now = Date.now();
  const open = rows.filter((r) => ["OPEN", "PARTIAL"].includes(r.status));
  const overdue = open.filter((r) => r.dueDate && r.dueDate.getTime() < now);
  const week = open.filter((r) => r.dueDate && r.dueDate.getTime() >= now && r.dueDate.getTime() < now + 7 * 86_400_000);
  return (
    <>
      <PageHeader title="Cuentas por pagar" description="Deudas con proveedores por adquisiciones, gastos a crédito y otras obligaciones." />
      <section className="mb-5 grid grid-cols-3 gap-3">
        <Stat label="Saldo pendiente" value={money(fromCents(sumCents(open.map((r) => r.balance))))} sub={`${open.length} cuenta(s)`} />
        <Stat label="Vencido" value={money(fromCents(sumCents(overdue.map((r) => r.balance))))} tone={overdue.length ? "down" : undefined} />
        <Stat label="Vence en 7 días" value={money(fromCents(sumCents(week.map((r) => r.balance))))} />
      </section>
      <Tabs active={ver} tabs={[{ key: "abiertas", label: "Pendientes", href: "?ver=abiertas" }, { key: "todas", label: "Todas", href: "?ver=todas" }]} />
      <div className="grid gap-5 xl:grid-cols-[1fr_300px]">
        <div className="space-y-3">
          {rows.length === 0 ? <Empty title="No hay cuentas por pagar" /> : rows.map((r) => {
            const late = r.dueDate && r.dueDate.getTime() < now && ["OPEN", "PARTIAL"].includes(r.status);
            return (
              <section key={r.id} className="panel p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <Link className="link font-semibold" href={`/app/proveedores/${r.supplier.id}`}>{r.supplier.name}</Link>
                    <p className="text-[13.5px]">{r.description}{r.purchase && <> (<Link className="link" href={`/app/adquisiciones/${r.purchase.id}`}>{r.purchase.number}</Link>)</>}</p>
                    <p className={`text-[12.5px] ${late ? "font-semibold text-signal" : "text-muted"}`}>{r.dueDate ? `Vence el ${date(r.dueDate)}` : "Sin fecha de vencimiento"}</p>
                  </div>
                  <div className="text-right">
                    <Badge tone={DEBT_STATUS_TONE[r.status]}>{DEBT_STATUS[r.status]}</Badge>
                    <p className="figure mt-1 text-[18px] font-bold">{money(r.balance)}</p>
                    <p className="text-[12px] text-muted">de {money(r.amount)}</p>
                  </div>
                </div>
                {r.payments.length > 0 && (
                  <ul className="mt-2 border-t border-steel-100 pt-2 text-[12.5px] text-muted">{r.payments.map((p) => <li key={p.id}>{date(p.paidAt)}: {money(p.amount)} por {PAYMENT_METHOD[p.method]}{p.reference ? `, ref. ${p.reference}` : ""}</li>)}</ul>
                )}
                {manage && ["OPEN", "PARTIAL"].includes(r.status) && (
                  <details className="mt-3"><summary className="cursor-pointer text-[13px] font-semibold text-brand">Registrar pago</summary>
                    <div className="mt-2"><PayPayableForm action={payPayableAction} payableId={r.id} balance={Number(r.balance)} registers={lk.registers} banks={lk.banks} /></div>
                  </details>
                )}
              </section>
            );
          })}
        </div>
        {manage && (
          <Panel title="Nueva cuenta por pagar" className="self-start">
            <ActionForm action={createPayableAction} className="space-y-3" resetOnSuccess>
              <Select name="supplierId" label="Proveedor" options={lk.suppliers} placeholder="Selecciona" required />
              <Field name="description" label="Concepto" required />
              <Field name="amount" label="Monto (RD$)" type="number" step="0.01" min="0.01" required />
              <Field name="dueDate" label="Vence" type="date" />
              <SubmitButton>Registrar</SubmitButton>
            </ActionForm>
            <p className="mt-2 text-[12px] text-muted">Las adquisiciones recibidas y los gastos a crédito generan su cuenta por pagar automáticamente.</p>
          </Panel>
        )}
      </div>
    </>
  );
}
export default erpPage(PayablesPage);
