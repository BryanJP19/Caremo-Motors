import { erpPage } from "@/components/ui/page";
import { requirePage } from "@/server/auth/next";
import { can } from "@/server/rbac/guard";
import { getCashRegister } from "@/server/modules/finance/service";
import { INFLOW } from "@/server/modules/finance/ledger";
import { Badge, Empty, PageHeader, Panel, Stat } from "@/components/ui/kit";
import { ActionForm, Field, SubmitButton } from "@/components/ui/form";
import { dateTime, money } from "@/lib/format";
import { fromCents, sumCents } from "@/lib/money";
import { TX_TYPE } from "@/lib/labels";
import { closeSessionAction, openSessionAction } from "../../actions";

export const metadata = { title: "Caja" };

async function RegisterPage(props: { params: Promise<{ id: string }> }) {
  const ctx = await requirePage("finance.read");
  const { id } = await props.params;
  const r = await getCashRegister(ctx, id);
  const operate = can(ctx, "finance.cash");
  const last = r.sessions.find((s) => s.closedAt) ?? null;
  const live = r.txs.filter((t) => !t.voidedAt);
  const inflow = sumCents(
    live.filter((t) => INFLOW.includes(t.type)).map((t) => t.amount),
  );
  const outflow = sumCents(
    live.filter((t) => !INFLOW.includes(t.type)).map((t) => t.amount),
  );
  return (
    <>
      <PageHeader
        title={r.name}
        back={{ href: "/app/finanzas/caja", label: "Caja" }}
        description={
          <span className="flex items-center gap-2">
            {r.open ? (
              <Badge tone="green">Abierta</Badge>
            ) : (
              <Badge tone="neutral">Cerrada</Badge>
            )}
            {r.branch.name}
          </span>
        }
      />
      {r.open ? (
        <>
          <section className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="Fondo inicial" value={money(r.open.openingAmount)} />
            <Stat label="Entradas" value={money(fromCents(inflow))} />
            <Stat label="Salidas" value={money(fromCents(outflow))} />
            <Stat
              label="Efectivo esperado"
              value={money(fromCents(r.balanceCents ?? 0))}
            />
          </section>
          <div className="grid gap-5 lg:grid-cols-[1fr_300px]">
            <Panel title="Movimientos de la sesión" bodyClassName="p-0">
              {r.txs.length === 0 ? (
                <p className="p-4 text-[13px] text-muted">
                  Sin movimientos desde la apertura.
                </p>
              ) : (
                <table className="table">
                  <thead>
                    <tr>
                      <th>Hora</th>
                      <th>Tipo</th>
                      <th>Descripción</th>
                      <th className="num">Monto</th>
                    </tr>
                  </thead>
                  <tbody>
                    {r.txs.map((t) => (
                      <tr
                        key={t.id}
                        className={t.voidedAt ? "text-muted line-through" : ""}
                      >
                        <td>{dateTime(t.date)}</td>
                        <td>{TX_TYPE[t.type]}</td>
                        <td>{t.description}</td>
                        <td className="num">
                          {INFLOW.includes(t.type) ? "" : "−"}
                          {money(t.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Panel>
            {operate && (
              <Panel title="Cerrar caja (arqueo)">
                <ActionForm action={closeSessionAction} className="space-y-3">
                  <input type="hidden" name="sessionId" value={r.open.id} />
                  <Field
                    name="countedAmount"
                    label="Efectivo contado (RD$)"
                    type="number"
                    step="0.01"
                    min="0"
                    required
                  />
                  <Field name="notes" label="Observaciones" />
                  <SubmitButton>Cerrar caja</SubmitButton>
                </ActionForm>
                <p className="mt-2 text-[12px] text-muted">
                  Al cerrar se guarda la diferencia entre lo contado y lo
                  esperado. Después del cierre los movimientos de esta sesión ya
                  no pueden anularse.
                </p>
              </Panel>
            )}
          </div>
        </>
      ) : (
        <div className="mb-5 grid gap-5 lg:grid-cols-2">
          {last && (
            <Panel title="Último cierre">
              <p className="text-[13px] text-muted">
                {dateTime(last.closedAt)}
              </p>
              <dl className="mt-2 grid grid-cols-3 gap-3 text-[13.5px]">
                <div>
                  <dt className="text-muted">Esperado</dt>
                  <dd className="figure font-semibold">
                    {money(last.expectedAmount)}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted">Contado</dt>
                  <dd className="figure font-semibold">
                    {money(last.countedAmount)}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted">Diferencia</dt>
                  <dd
                    className={`figure font-semibold ${Number(last.difference) < 0 ? "text-signal" : Number(last.difference) > 0 ? "text-ok" : ""}`}
                  >
                    {Number(last.difference) === 0
                      ? "Sin diferencia"
                      : money(last.difference)}
                  </dd>
                </div>
              </dl>
            </Panel>
          )}
          {operate && (
            <Panel title="Abrir caja">
              <ActionForm
                action={openSessionAction}
                className="flex items-end gap-2"
              >
                <input type="hidden" name="cashRegisterId" value={r.id} />
                <Field
                  name="openingAmount"
                  label="Fondo inicial (RD$)"
                  type="number"
                  step="0.01"
                  min="0"
                  defaultValue="0"
                />
                <SubmitButton>Abrir caja</SubmitButton>
              </ActionForm>
            </Panel>
          )}
        </div>
      )}
      <h2 className="mb-2 mt-6 text-[15px] font-semibold">
        Historial de cierres
      </h2>
      {r.sessions.filter((s) => s.closedAt).length === 0 ? (
        <Empty title="Esta caja aún no tiene cierres" />
      ) : (
        <div className="panel overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>Apertura</th>
                <th>Cierre</th>
                <th className="num">Fondo</th>
                <th className="num">Esperado</th>
                <th className="num">Contado</th>
                <th className="num">Diferencia</th>
                <th>Notas</th>
              </tr>
            </thead>
            <tbody>
              {r.sessions
                .filter((s) => s.closedAt)
                .map((s) => (
                  <tr key={s.id}>
                    <td>{dateTime(s.openedAt)}</td>
                    <td>{dateTime(s.closedAt)}</td>
                    <td className="num">{money(s.openingAmount)}</td>
                    <td className="num">{money(s.expectedAmount)}</td>
                    <td className="num">{money(s.countedAmount)}</td>
                    <td
                      className={`num ${Number(s.difference) < 0 ? "text-signal" : Number(s.difference) > 0 ? "text-ok" : ""}`}
                    >
                      {money(s.difference)}
                    </td>
                    <td>{s.notes ?? ""}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
export default erpPage(RegisterPage);
