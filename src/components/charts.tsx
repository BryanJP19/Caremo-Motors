"use client";

import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

// Paleta validada (scripts/validate_palette.js, modo claro): azul y rojo de marca.
const C = { primary: "#1266B1", secondary: "#E31B35", grid: "#E9EDF2", axis: "#5F6977" };

const fmtMoney = (v: number) => (Math.abs(v) >= 1_000_000 ? `${(v / 1_000_000).toFixed(1)}M` : Math.abs(v) >= 1000 ? `${Math.round(v / 1000)}K` : String(Math.round(v)));
const fullMoney = (v: number) => `RD$ ${new Intl.NumberFormat("es-DO", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v)}`;

type Row = Record<string, string | number | null>;
type Series = { key: string; label: string; color?: "primary" | "secondary" };

function ChartTooltip({ active, payload, label, money }: { active?: boolean; payload?: ReadonlyArray<{ dataKey?: unknown; name?: unknown; value?: unknown; color?: string }>; label?: unknown; money?: boolean }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-[6px] border border-steel-200 bg-white px-3 py-2 text-[12.5px] shadow-sm">
      <p className="mb-1 font-semibold text-ink">{String(label ?? "")}</p>
      {payload.map((p) => (
        <p key={String(p.dataKey)} className="flex items-center gap-2 text-text">
          <span className="inline-block size-2.5 rounded-[2px]" style={{ background: p.color }} aria-hidden />
          <span className="text-muted">{String(p.name ?? "")}</span>
          <span className="tnum ml-auto pl-3 font-semibold">{money ? fullMoney(Number(p.value)) : new Intl.NumberFormat("es-DO").format(Number(p.value))}</span>
        </p>
      ))}
    </div>
  );
}

/**
 * Barras verticales (una o dos series). Con dos series muestra leyenda.
 * Incluye siempre una tabla equivalente para lectores de pantalla y consulta exacta.
 */
export function BarsChart({ data, x, series, money = false, height = 240, title }: { data: Row[]; x: string; series: Series[]; money?: boolean; height?: number; title: string }) {
  const empty = data.every((r) => series.every((s) => !r[s.key]));
  return (
    <figure>
      {empty ? (
        <div className="grid place-items-center text-[13px] text-muted" style={{ height }}>Sin datos en este período.</div>
      ) : (
        <div style={{ height }} aria-hidden>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: 0 }} barGap={2} barCategoryGap="28%">
              <CartesianGrid vertical={false} stroke={C.grid} />
              <XAxis dataKey={x} tickLine={false} axisLine={{ stroke: C.grid }} tick={{ fontSize: 11.5, fill: C.axis }} interval="preserveStartEnd" />
              <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 11.5, fill: C.axis }} width={44} tickFormatter={money ? fmtMoney : undefined} allowDecimals={false} />
              <Tooltip cursor={{ fill: "rgba(18,102,177,0.06)" }} content={(p) => <ChartTooltip {...p} money={money} />} />
              {series.length > 1 && <Legend iconType="square" iconSize={10} wrapperStyle={{ fontSize: 12, color: C.axis, paddingTop: 6 }} />}
              {series.map((s) => (
                <Bar key={s.key} dataKey={s.key} name={s.label} fill={C[s.color ?? "primary"]} radius={[4, 4, 0, 0]} maxBarSize={36} />
              ))}
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
      <details className="mt-2 text-[12.5px]">
        <summary className="cursor-pointer text-muted hover:text-ink">Ver datos de “{title}”</summary>
        <table className="table mt-2">
          <thead>
            <tr>
              <th>{x === "label" ? "Período" : "Categoría"}</th>
              {series.map((s) => <th key={s.key} className="num">{s.label}</th>)}
            </tr>
          </thead>
          <tbody>
            {data.map((r, i) => (
              <tr key={i}>
                <td>{r[x]}</td>
                {series.map((s) => <td key={s.key} className="num">{r[s.key] === null ? "—" : money ? fullMoney(Number(r[s.key])) : r[s.key]}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}

/** Barras horizontales para categorías con nombres largos (marcas, vendedores, etapas). */
export function HBars({ data, label, value, money = false, title }: { data: Row[]; label: string; value: string; money?: boolean; title: string }) {
  const max = Math.max(1, ...data.map((d) => Number(d[value]) || 0));
  if (!data.length) return <p className="py-8 text-center text-[13px] text-muted">Sin datos en este período.</p>;
  return (
    <ul className="space-y-2.5" aria-label={title}>
      {data.map((d, i) => {
        const v = Number(d[value]) || 0;
        return (
          <li key={i} className="group" title={`${d[label]}: ${money ? fullMoney(v) : v}`}>
            <div className="mb-1 flex justify-between gap-3 text-[12.5px]">
              <span className="truncate text-text">{d[label]}</span>
              <span className="tnum font-semibold text-ink">{money ? fullMoney(v) : new Intl.NumberFormat("es-DO").format(v)}</span>
            </div>
            <div className="h-2 rounded-[4px] bg-steel-100">
              <div className="h-2 rounded-[4px] bg-brand transition-[width] group-hover:bg-brand-600" style={{ width: `${(v / max) * 100}%` }} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
