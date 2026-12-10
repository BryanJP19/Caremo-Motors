"use client";

import { useMemo, useState } from "react";
import { amortize } from "@/lib/amortization";
import { money } from "@/lib/format";

type Vehicle = { value: string; label: string; price?: number };

/**
 * Simulador de cuotas. Si recibe `names`, sus campos se envían con el formulario que lo contiene.
 * Los resultados son estimados: cada entidad aplica sus propias tasas, seguros y comisiones.
 */
export function FinancingSimulator({ defaultPrice = 1_500_000, defaultRate = 14, defaultTerm = 60, vehicles, names = false, compact = false }: {
  defaultPrice?: number; defaultRate?: number; defaultTerm?: number; vehicles?: Vehicle[]; names?: boolean; compact?: boolean;
}) {
  const [price, setPrice] = useState(defaultPrice);
  const [down, setDown] = useState(Math.round(defaultPrice * 0.3));
  const [rate, setRate] = useState(defaultRate);
  const [term, setTerm] = useState(defaultTerm);
  const [method, setMethod] = useState<"FRENCH" | "GERMAN">("FRENCH");
  const [showTable, setShowTable] = useState(false);
  const principal = Math.max(0, price - down);
  const sim = useMemo(() => {
    try { return principal > 0 ? amortize(principal, rate, term, method) : null; } catch { return null; }
  }, [principal, rate, term, method]);
  const n = (k: string) => (names ? k : undefined);
  const downPct = price > 0 ? Math.round((down / price) * 100) : 0;

  return (
    <div className="space-y-4">
      <div className={`grid gap-3 ${compact ? "sm:grid-cols-2" : "sm:grid-cols-3"}`}>
        {vehicles && (
          <label className="sm:col-span-full">
            <span className="label">Vehículo</span>
            <select name={n("vehicleId")} className="input" required={names} defaultValue="" onChange={(e) => { const v = vehicles.find((x) => x.value === e.target.value); if (v?.price) { setPrice(v.price); setDown(Math.round(v.price * 0.3)); } }}>
              <option value="">Selecciona</option>
              {vehicles.map((v) => <option key={v.value} value={v.value}>{v.label}</option>)}
            </select>
          </label>
        )}
        <label><span className="label">Precio (RD$)</span><input name={n("price")} type="number" min="1" step="1000" className="input" value={price} onChange={(e) => setPrice(Number(e.target.value))} /></label>
        <label><span className="label">Inicial (RD$), {downPct}%</span><input name={n("downPayment")} type="number" min="0" step="1000" className="input" value={down} onChange={(e) => setDown(Number(e.target.value))} /></label>
        <label><span className="label">Tasa anual (%)</span><input name={n("annualRate")} type="number" min="0" max="100" step="0.01" className="input" value={rate} onChange={(e) => setRate(Number(e.target.value))} /></label>
        <label><span className="label">Plazo</span>
          <select name={n("termMonths")} className="input" value={term} onChange={(e) => setTerm(Number(e.target.value))}>
            {[12, 24, 36, 48, 60, 72, 84].map((m) => <option key={m} value={m}>{m} meses</option>)}
          </select>
        </label>
        <label><span className="label">Tipo de cuota</span>
          <select name={n("method")} className="input" value={method} onChange={(e) => setMethod(e.target.value as "FRENCH" | "GERMAN")}>
            <option value="FRENCH">Cuota fija</option><option value="GERMAN">Capital constante (cuota decreciente)</option>
          </select>
        </label>
      </div>

      {sim ? (
        <div className="rounded-[var(--radius-card)] border border-steel-200 bg-steel-50 p-4">
          <p className="text-[12.5px] text-muted">{method === "FRENCH" ? "Cuota mensual estimada" : "Primera cuota estimada"}</p>
          <p className="figure text-[30px] font-bold text-ink">{money(sim.monthlyPayment)}</p>
          <dl className="mt-2 grid grid-cols-3 gap-3 text-[13px]">
            <div><dt className="text-muted">A financiar</dt><dd className="figure font-semibold">{money(principal)}</dd></div>
            <div><dt className="text-muted">Intereses</dt><dd className="figure font-semibold">{money(sim.totalInterest)}</dd></div>
            <div><dt className="text-muted">Total a pagar</dt><dd className="figure font-semibold">{money(sim.totalPaid + down)}</dd></div>
          </dl>
          <button type="button" className="link mt-3 text-[13px]" onClick={() => setShowTable((s) => !s)}>{showTable ? "Ocultar" : "Ver"} tabla de amortización</button>
          {showTable && (
            <div className="mt-2 max-h-72 overflow-auto rounded border border-steel-200 bg-white">
              <table className="table text-[12.5px]"><thead><tr><th>#</th><th className="num">Cuota</th><th className="num">Interés</th><th className="num">Capital</th><th className="num">Saldo</th></tr></thead>
                <tbody>{sim.rows.map((r) => <tr key={r.n}><td>{r.n}</td><td className="num">{money(r.payment)}</td><td className="num">{money(r.interest)}</td><td className="num">{money(r.principal)}</td><td className="num">{money(r.balance)}</td></tr>)}</tbody></table>
            </div>
          )}
        </div>
      ) : <p className="text-[13px] text-signal">La inicial debe ser menor que el precio.</p>}
      <p className="text-[12px] text-muted">Cálculo estimado con fines informativos. La entidad financiera define la tasa, los seguros, las comisiones y la aprobación final.</p>
    </div>
  );
}
