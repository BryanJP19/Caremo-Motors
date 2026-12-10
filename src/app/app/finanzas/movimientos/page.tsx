import { erpPage } from "@/components/ui/page";
import { requirePage } from "@/server/auth/next";
import { can } from "@/server/rbac/guard";
import { financeLookups, listTransactions } from "@/server/modules/finance/service";
import { INFLOW, sumByType } from "@/server/modules/finance/ledger";
import { periodRange } from "@/server/modules/analytics/service";
import { db } from "@/server/db";
import { Empty, PageHeader, Pagination, Panel, Stat } from "@/components/ui/kit";
import { ActionButton, ActionForm, SubmitButton } from "@/components/ui/form";
import { dateTime, money } from "@/lib/format";
import { fromCents } from "@/lib/money";
import { TX_TYPE } from "@/lib/labels";
import { PeriodFilter, readPeriod } from "../../period-filter";
import { MovementForm, TransferForm } from "../money-forms";
import { movementAction, reconcileAction, transferAction, voidTransactionAction } from "../actions";

export const metadata = { title: "Ingresos y egresos" };

type SP = { periodo?: string; desde?: string; hasta?: string; banco?: string; caja?: string; tipo?: string; p?: string };

async function MovementsPage(props: { searchParams: Promise<SP> }) {
  const ctx = await requirePage("finance.read");
  const sp = await props.searchParams;
  const per = readPeriod(sp);
  const range = periodRange(per.period, per.from, per.to);
  const type: "IN" | "OUT" | undefined = sp.tipo === "IN" || sp.tipo === "OUT" ? sp.tipo : undefined;
  const filter = { ...range, bankAccountId: sp.banco, cashRegisterId: sp.caja, type };
  const [list, lookups, totals] = await Promise.all([
    listTransactions(ctx, { ...filter, page: Math.max(1, Number(sp.p) || 1) }),
    financeLookups(ctx),
    db.transaction.findMany({
      where: { voidedAt: null, date: { gte: range.from, lte: range.to }, ...(ctx.allBranches ? {} : { branchId: { in: ctx.branchIds } }), ...(sp.banco ? { bankAccountId: sp.banco } : {}), ...(sp.caja ? { cashRegisterId: sp.caja } : {}), type: { notIn: ["TRANSFER_IN", "TRANSFER_OUT"] } },
      select: { type: true, amount: true },
    }),
  ]);
  const sum = sumByType(totals);
  const bank = sp.banco ? lookups.banks.find((b) => b.value === sp.banco) : null;
  const qs = (p: number) => `?${new URLSearchParams({ ...(sp as Record<string, string>), p: String(p) })}`;
  const canCash = can(ctx, "finance.cash"), canBank = can(ctx, "finance.bank");
  return (
    <>
      <PageHeader title={bank ? `Movimientos: ${bank.label}` : "Ingresos y egresos"} back={bank ? { href: "/app/finanzas/bancos", label: "Bancos" } : undefined}
        description="Todos los movimientos de dinero: cobros de ventas, gastos, pagos a proveedores, transferencias y ajustes. Los totales excluyen transferencias internas." />
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <PeriodFilter period={per.period} from={per.from} to={per.to} extra={<>
          {sp.banco && <input type="hidden" name="banco" value={sp.banco} />}
          <select name="tipo" defaultValue={sp.tipo ?? ""} className="input w-auto" aria-label="Tipo"><option value="">Entradas y salidas</option><option value="IN">Solo entradas</option><option value="OUT">Solo salidas</option></select>
          <select name="caja" defaultValue={sp.caja ?? ""} className="input w-auto" aria-label="Caja"><option value="">Todas las cajas y bancos</option>{lookups.registers.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}</select>
        </>} />
      </div>
      <section className="mb-5 grid grid-cols-3 gap-3">
        <Stat label="Ingresos" value={money(fromCents(sum.inflow))} />
        <Stat label="Egresos" value={money(fromCents(sum.outflow))} />
        <Stat label="Neto del período" value={money(fromCents(sum.net))} tone={sum.net < 0 ? "down" : undefined} />
      </section>
      <div className="grid gap-5 xl:grid-cols-[1fr_320px]">
        <div>
          {list.rows.length === 0 ? <Empty title="No hay movimientos en este período" /> : (
            <div className="panel overflow-x-auto"><table className="table">
              <thead><tr><th>Fecha</th><th>Tipo</th><th>Descripción</th><th>Caja o banco</th><th className="num">Monto</th><th>{bank ? "Conciliado" : ""}</th><th /></tr></thead>
              <tbody>{list.rows.map((t) => {
                const manual = !t.salePaymentId && !t.expenseId && !t.payablePaymentId;
                return (
                  <tr key={t.id} className={t.voidedAt ? "text-muted" : ""}>
                    <td className="whitespace-nowrap">{dateTime(t.date)}</td>
                    <td>{TX_TYPE[t.type]}</td>
                    <td className={t.voidedAt ? "line-through" : ""}>{t.description}{t.reference && <div className="text-[12px] text-muted">Ref. {t.reference}</div>}{t.voidedAt && <div className="text-[12px] no-underline">Anulado: {t.voidReason}</div>}</td>
                    <td>{t.cashRegister?.name ?? (t.bankAccount ? `${t.bankAccount.name}` : "—")}</td>
                    <td className={`num ${INFLOW.includes(t.type) ? "text-ok" : ""}`}>{INFLOW.includes(t.type) ? "+" : "−"}{money(t.amount)}</td>
                    <td>{t.bankAccountId && !t.voidedAt && canBank && (
                      <ActionButton action={reconcileAction} fields={{ id: t.id, reconciled: t.reconciled ? "false" : "true" }} size="sm" variant={t.reconciled ? "ghost" : "secondary"}>{t.reconciled ? "Conciliado ✓" : "Conciliar"}</ActionButton>
                    )}</td>
                    <td>{manual && !t.voidedAt && can(ctx, "finance.void") && (
                      <details><summary className="cursor-pointer text-[12.5px] text-signal">Anular</summary>
                        <ActionForm action={voidTransactionAction} className="mt-2 flex gap-2"><input type="hidden" name="id" value={t.id} /><input name="reason" className="input" placeholder="Motivo" aria-label="Motivo" required /><SubmitButton size="sm" variant="danger">Anular</SubmitButton></ActionForm>
                      </details>
                    )}</td>
                  </tr>
                );
              })}</tbody>
            </table></div>
          )}
          <Pagination page={list.page} pageSize={list.pageSize} total={list.total} hrefFor={qs} />
        </div>
        <aside className="space-y-5">
          {(canCash || canBank) && <Panel title="Registrar movimiento"><MovementForm action={movementAction} registers={canCash ? lookups.registers : []} banks={canBank ? lookups.banks : []} /></Panel>}
          {canCash && canBank && <Panel title="Transferencia entre cuentas"><TransferForm action={transferAction} registers={lookups.registers} banks={lookups.banks} /></Panel>}
          <p className="text-[12px] text-muted">Los cobros de ventas, gastos y pagos a proveedores se anulan desde su origen para mantener la trazabilidad.</p>
        </aside>
      </div>
    </>
  );
}
export default erpPage(MovementsPage);
