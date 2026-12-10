import Link from "next/link";
import { erpPage } from "@/components/ui/page";
import { requirePage } from "@/server/auth/next";
import { can } from "@/server/rbac/guard";
import { financeLookups, listExpenses } from "@/server/modules/finance/service";
import { periodRange } from "@/server/modules/analytics/service";
import { vehicleOptions } from "@/server/lookups";
import { Badge, Empty, PageHeader, Panel, Stat } from "@/components/ui/kit";
import { ActionForm, SubmitButton } from "@/components/ui/form";
import { date, isoDay, money } from "@/lib/format";
import { fromCents, sumCents } from "@/lib/money";
import { EXPENSE_STATUS } from "@/lib/labels";
import { PeriodFilter, readPeriod } from "../../period-filter";
import { ExpenseForm } from "../money-forms";
import { expenseAction, voidExpenseAction } from "../actions";

export const metadata = { title: "Gastos" };

async function ExpensesPage(props: { searchParams: Promise<{ periodo?: string; desde?: string; hasta?: string; categoria?: string }> }) {
  const ctx = await requirePage("finance.read");
  const sp = await props.searchParams;
  const per = readPeriod(sp);
  const range = periodRange(per.period, per.from, per.to);
  const [rows, lk, vehicles] = await Promise.all([
    listExpenses(ctx, { ...range, categoryId: sp.categoria }),
    financeLookups(ctx),
    vehicleOptions(ctx, ["ACQUIRED", "IN_TRANSIT", "RECEIVED", "IN_INSPECTION", "IN_REPAIR", "READY_FOR_SALE", "AVAILABLE", "RESERVED", "IN_NEGOTIATION"]),
  ]);
  const live = rows.filter((e) => e.status !== "VOID");
  const byCat = new Map<string, number>();
  for (const e of live) byCat.set(e.category.name, (byCat.get(e.category.name) ?? 0) + sumCents([e.amount]));
  const top = [...byCat.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3);
  return (
    <>
      <PageHeader title="Gastos" description="Gastos operativos por categoría y centro de costo. Si el gasto corresponde a un vehículo, se suma a su costo real." />
      <div className="mb-4"><PeriodFilter period={per.period} from={per.from} to={per.to} extra={
        <select name="categoria" defaultValue={sp.categoria ?? ""} className="input w-auto" aria-label="Categoría"><option value="">Todas las categorías</option>{lk.categories.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}</select>
      } /></div>
      <section className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Total del período" value={money(fromCents(sumCents(live.map((e) => e.amount))))} sub={`${live.length} gasto(s)`} />
        {top.map(([name, cents]) => <Stat key={name} label={name} value={money(fromCents(cents))} />)}
      </section>
      <div className="grid gap-5 xl:grid-cols-[1fr_420px]">
        {rows.length === 0 ? <Empty title="No hay gastos en este período" /> : (
          <div className="panel overflow-x-auto self-start"><table className="table">
            <thead><tr><th>Fecha</th><th>Descripción</th><th>Categoría</th><th>Proveedor</th><th className="num">Monto</th><th>Estado</th><th /></tr></thead>
            <tbody>{rows.map((e) => (
              <tr key={e.id} className={e.status === "VOID" ? "text-muted" : ""}>
                <td>{date(e.date)}</td>
                <td>{e.description}{e.vehicle && <div className="text-[12px]"><Link className="link" href={`/app/inventario/${e.vehicle.id}`}>Vehículo {e.vehicle.code}</Link></div>}{e.voidReason && <div className="text-[12px]">Anulado: {e.voidReason}</div>}</td>
                <td>{e.category.name}{e.costCenter && <div className="text-[12px] text-muted">{e.costCenter.name}</div>}</td>
                <td>{e.supplier?.name ?? "—"}</td>
                <td className="num">{money(e.amount)}</td>
                <td><Badge tone={e.status === "PAID" ? "green" : e.status === "PENDING" ? "amber" : "neutral"}>{EXPENSE_STATUS[e.status]}</Badge></td>
                <td>{e.status !== "VOID" && can(ctx, "finance.void") && (
                  <details><summary className="cursor-pointer text-[12.5px] text-signal">Anular</summary>
                    <ActionForm action={voidExpenseAction} className="mt-2 flex gap-2"><input type="hidden" name="id" value={e.id} /><input name="reason" className="input" placeholder="Motivo" aria-label="Motivo" required /><SubmitButton size="sm" variant="danger">Anular</SubmitButton></ActionForm>
                  </details>
                )}</td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
        {can(ctx, "expenses.manage") && (
          <Panel title="Registrar gasto" className="self-start">
            {lk.categories.length === 0 ? <p className="text-[13px] text-muted">No hay categorías de gasto. Créalas en Configuración.</p> : (
              <ExpenseForm action={expenseAction} registers={lk.registers} banks={lk.banks} categories={lk.categories} costCenters={lk.costCenters} suppliers={lk.suppliers} branches={lk.branches} vehicles={vehicles.map(({ value, label }) => ({ value, label }))} today={isoDay()} />
            )}
          </Panel>
        )}
      </div>
    </>
  );
}
export default erpPage(ExpensesPage);
