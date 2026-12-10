"use client";

import Link from "next/link";
import { useOptimistic, useRef, useState, useTransition } from "react";
import type { ActionState } from "@/server/action";

type Card = { id: string; title: string; stage: string; customer: string; owner: string | null; vehicle: string | null; amount: number | null; idleDays: number };
type Move = (s: ActionState, fd: FormData) => Promise<ActionState>;

const fmt = new Intl.NumberFormat("es-DO", { maximumFractionDigits: 0 });

export function PipelineBoard({ cards, stages, labels, move, canMove, alertDays }: {
  cards: Card[]; stages: readonly string[]; labels: Record<string, string>; move: Move; canMove: boolean; alertDays: number;
}) {
  const [optimistic, setOptimistic] = useOptimistic(cards, (state, m: { id: string; to: string }) => state.map((c) => (c.id === m.id ? { ...c, stage: m.to } : c)));
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [lost, setLost] = useState<{ id: string } | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const dragId = useRef<string | null>(null);

  function doMove(id: string, to: string, note?: string) {
    const card = optimistic.find((c) => c.id === id);
    if (!card || card.stage === to) return;
    if (to === "LOST" && !note) {
      setLost({ id });
      dialog.current?.showModal();
      return;
    }
    setError(null);
    start(async () => {
      setOptimistic({ id, to });
      const fd = new FormData();
      fd.set("id", id);
      fd.set("to", to);
      if (note) fd.set("note", note);
      const res = await move(null, fd);
      if (res?.error) setError(res.error);
    });
  }

  return (
    <div>
      {error && <div role="alert" className="mb-3 rounded-[6px] border border-signal/30 bg-signal-50 px-3 py-2 text-[13px] text-signal">{error}</div>}
      <div className="flex gap-3 overflow-x-auto pb-3" aria-busy={pending}>
        {stages.map((s) => {
          const col = optimistic.filter((c) => c.stage === s);
          const total = col.reduce((a, c) => a + (c.amount ?? 0), 0);
          return (
            <section
              key={s}
              aria-label={labels[s]}
              className={`flex w-64 shrink-0 flex-col rounded-[10px] border border-steel-200 ${s === "WON" ? "bg-ok-50/60" : s === "LOST" ? "bg-steel-100" : "bg-white"}`}
              onDragOver={(e) => canMove && e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                if (dragId.current) doMove(dragId.current, s);
                dragId.current = null;
              }}
            >
              <header className="border-b border-steel-200 px-3 py-2.5">
                <div className="flex items-baseline justify-between">
                  <h2 className="text-[13px] font-semibold text-ink">{labels[s]}</h2>
                  <span className="tnum text-[12px] text-muted">{col.length}</span>
                </div>
                <p className="tnum text-[12px] text-muted">RD$ {fmt.format(total)}</p>
              </header>
              <ul className="flex min-h-24 flex-1 flex-col gap-2 p-2">
                {col.map((c) => (
                  <li
                    key={c.id}
                    draggable={canMove && s !== "WON"}
                    onDragStart={() => (dragId.current = c.id)}
                    className="rounded-[8px] border border-steel-200 bg-white p-2.5 text-[12.5px] shadow-[0_1px_0_rgba(8,11,16,0.04)] hover:border-brand/40"
                  >
                    <Link href={`/app/crm/oportunidades/${c.id}`} className="block font-semibold text-ink hover:text-brand">{c.customer}</Link>
                    {c.vehicle && <p className="mt-0.5 text-text">{c.vehicle}</p>}
                    <div className="mt-1.5 flex items-center justify-between text-muted">
                      <span className="tnum">{c.amount ? `RD$ ${fmt.format(c.amount)}` : "Sin monto"}</span>
                      {!["WON", "LOST"].includes(c.stage) && c.idleDays >= alertDays && <span className="font-semibold text-signal" title="Días sin actividad">{c.idleDays} d sin actividad</span>}
                    </div>
                    {c.owner && <p className="mt-0.5 text-muted">{c.owner}</p>}
                    {canMove && s !== "WON" && (
                      <label className="mt-2 block">
                        <span className="sr-only">Mover a etapa</span>
                        <select className="input h-7 py-0 text-[12px]" value={c.stage} onChange={(e) => doMove(c.id, e.target.value)}>
                          {stages.filter((x) => x !== "WON" || c.stage === "WON").map((x) => <option key={x} value={x}>{labels[x]}</option>)}
                        </select>
                      </label>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
      <p className="text-[12px] text-muted">Arrastra las tarjetas o usa el selector de cada una. Una oportunidad pasa a "Venta ganada" al registrar su venta.</p>

      <dialog ref={dialog} className="m-auto w-full max-w-md rounded-[10px] border border-steel-200 p-0 backdrop:bg-ink/40" onClose={() => setLost(null)}>
        <form
          method="dialog"
          className="space-y-3 p-5"
          onSubmit={(e) => {
            const note = String(new FormData(e.currentTarget).get("note") ?? "").trim();
            if (!note) { e.preventDefault(); return; }
            if (lost) doMove(lost.id, "LOST", note);
          }}
        >
          <h2 className="text-[15px] font-semibold">Marcar como venta perdida</h2>
          <label htmlFor="lost-note" className="label">Motivo de la pérdida</label>
          <input id="lost-note" name="note" className="input" required autoFocus placeholder="Ej.: compró en otro dealer, precio, financiamiento rechazado" />
          <div className="flex justify-end gap-2">
            <button type="button" className="btn btn-ghost" onClick={() => dialog.current?.close()}>Cancelar</button>
            <button className="btn btn-danger">Marcar como perdida</button>
          </div>
        </form>
      </dialog>
    </div>
  );
}
