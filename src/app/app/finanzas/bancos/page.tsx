import Link from "next/link";
import { erpPage } from "@/components/ui/page";
import { requirePage } from "@/server/auth/next";
import { can } from "@/server/rbac/guard";
import { listBankAccounts } from "@/server/modules/finance/service";
import { myBranches } from "@/server/lookups";
import { Empty, PageHeader, Panel } from "@/components/ui/kit";
import { ActionForm, Field, Select, SubmitButton } from "@/components/ui/form";
import { money } from "@/lib/format";
import { fromCents } from "@/lib/money";
import { createBankAction } from "../actions";

export const metadata = { title: "Bancos" };

async function BanksPage() {
  const ctx = await requirePage("finance.read");
  const [accs, branches] = await Promise.all([listBankAccounts(ctx), myBranches(ctx)]);
  return (
    <>
      <PageHeader title="Bancos" description="Saldo calculado a partir del balance de apertura y de los movimientos registrados en el sistema. Concilia cada movimiento con tu estado de cuenta." />
      <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
        <div className="space-y-3">
          {accs.length === 0 ? <Empty title="No hay cuentas bancarias">Registra las cuentas del dealer para recibir transferencias y pagar proveedores.</Empty> : accs.map((a) => (
            <section key={a.id} className="panel flex flex-wrap items-center justify-between gap-4 p-4">
              <div>
                <p className="text-[15px] font-semibold">{a.name}</p>
                <p className="text-[12.5px] text-muted">{a.bankName}, cuenta terminada en {a.accountNumber.slice(-4)}, {a.currency}</p>
                <Link className="link mt-1 inline-block text-[13px]" href={`/app/finanzas/movimientos?banco=${a.id}`}>Ver movimientos y conciliar{a.unreconciled ? ` (${a.unreconciled} sin conciliar)` : ""}</Link>
              </div>
              <p className="figure text-[20px] font-bold">{money(fromCents(a.balanceCents), a.currency === "USD" ? "US$" : "RD$")}</p>
            </section>
          ))}
        </div>
        {can(ctx, "finance.bank") && (
          <Panel title="Nueva cuenta bancaria">
            <ActionForm action={createBankAction} className="space-y-3" resetOnSuccess>
              <Field name="name" label="Nombre interno" placeholder="Operativa principal" required />
              <Field name="bankName" label="Banco" placeholder="Banco Popular" required />
              <Field name="accountNumber" label="Número de cuenta" required />
              <Select name="currency" label="Moneda" options={[{ value: "DOP", label: "Pesos (DOP)" }, { value: "USD", label: "Dólares (USD)" }]} />
              <Field name="openingBalance" label="Balance de apertura" type="number" step="0.01" defaultValue="0" hint="Saldo según el banco el día que empiezas a usar el sistema." />
              <Select name="branchId" label="Sucursal" options={branches.map((b) => ({ value: b.id, label: b.name }))} placeholder="Todas las sucursales" />
              <SubmitButton>Registrar cuenta</SubmitButton>
            </ActionForm>
          </Panel>
        )}
      </div>
    </>
  );
}
export default erpPage(BanksPage);
