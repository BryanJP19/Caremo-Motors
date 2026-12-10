import { PERIOD_LABEL, type Period } from "@/server/modules/analytics/service";

/** Filtro de período (GET): enlazable y funciona sin JavaScript. */
export function PeriodFilter({ period, from, to, extra }: { period: Period; from?: string; to?: string; extra?: React.ReactNode }) {
  return (
    <form className="flex flex-wrap items-end gap-2" method="get">
      <div>
        <label htmlFor="period" className="label">Período</label>
        <select id="period" name="periodo" defaultValue={period} className="input w-44">
          {Object.entries(PERIOD_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </div>
      <div>
        <label htmlFor="desde" className="label">Desde</label>
        <input id="desde" name="desde" type="date" defaultValue={from} className="input w-38" />
      </div>
      <div>
        <label htmlFor="hasta" className="label">Hasta</label>
        <input id="hasta" name="hasta" type="date" defaultValue={to} className="input w-38" />
      </div>
      {extra}
      <button className="btn btn-secondary">Aplicar</button>
    </form>
  );
}

export function readPeriod(sp: Record<string, string | undefined>): { period: Period; from?: string; to?: string } {
  const p = (sp.periodo as Period) ?? "month";
  const valid = Object.keys(PERIOD_LABEL).includes(p) ? p : "month";
  // Si se dan fechas, el período pasa a personalizado.
  return { period: sp.desde || sp.hasta ? "custom" : valid, from: sp.desde, to: sp.hasta };
}
