import Link from "next/link";
import { erpPage } from "@/components/ui/page";
import { requirePage } from "@/server/auth/next";
import { can } from "@/server/rbac/guard";
import { listCashRegisters } from "@/server/modules/finance/service";
import { myBranches } from "@/server/lookups";
import { Badge, Empty, PageHeader, Panel } from "@/components/ui/kit";
import { ActionForm, Field, Select, SubmitButton } from "@/components/ui/form";
import { dateTime, money } from "@/lib/format";
import { fromCents } from "@/lib/money";
import { createRegisterAction, openSessionAction } from "../actions";

export const metadata = { title: "Caja" };

async function CashPage() {
  const ctx = await requirePage("finance.read");
  const [regs, branches] = await Promise.all([listCashRegisters(ctx), myBranches(ctx)]);
  const operate = can(ctx, "finance.cash");
  return (
    <>
      <PageHeader title="Caja" description="Cada caja se abre con un fondo inicial y se cierra con arqueo: el sistema compara el efectivo contado con el esperado." />
      <div className="grid gap-5 lg:grid-cols-[1fr_300px]">
        <div className="space-y-3">
          {regs.length === 0 ? <Empty title="No hay cajas registradas">Crea la caja de cada sucursal para registrar cobros y pagos en efectivo.</Empty> : regs.map((r) => (
            <section key={r.id} className="panel flex flex-wrap items-center justify-between gap-4 p-4">
              <div>
                <Link href={`/app/finanzas/caja/${r.id}`} className="link text-[15px] font-semibold">{r.name}</Link>
                <p className="text-[12.5px] text-muted">{r.branch.name}</p>
              </div>
              {r.openSession ? (
                <div className="text-right">
                  <Badge tone="green">Abierta</Badge>
                  <p className="figure mt-1 text-[18px] font-bold">{money(fromCents(r.balanceCents ?? 0))}</p>
                  <p className="text-[12px] text-muted">Desde {dateTime(r.openSession.openedAt)}</p>
                </div>
              ) : operate ? (
                <ActionForm action={openSessionAction} className="flex items-end gap-2">
                  <input type="hidden" name="cashRegisterId" value={r.id} />
                  <Field name="openingAmount" label="Fondo inicial (RD$)" type="number" step="0.01" min="0" defaultValue="0" className="w-40" />
                  <SubmitButton variant="secondary">Abrir caja</SubmitButton>
                </ActionForm>
              ) : <Badge tone="neutral">Cerrada</Badge>}
            </section>
          ))}
        </div>
        {operate && (
          <Panel title="Nueva caja">
            <ActionForm action={createRegisterAction} className="space-y-3" resetOnSuccess>
              <Field name="name" label="Nombre" placeholder="Caja principal" required />
              <Select name="branchId" label="Sucursal" options={branches.map((b) => ({ value: b.id, label: b.name }))} required />
              <SubmitButton>Crear caja</SubmitButton>
            </ActionForm>
          </Panel>
        )}
      </div>
    </>
  );
}
export default erpPage(CashPage);
