import type { Table } from "@/lib/tabular";
import { date, money, num } from "@/lib/format";

/** Tabla de reporte con totales en las columnas numéricas que se pueden sumar. */
export function ReportTable({ table, limit }: { table: Table; limit?: number }) {
  const fmt = (v: unknown, type?: string) => {
    if (v === null || v === undefined || v === "") return "—";
    if (type === "money") return money(v as number);
    if (type === "int" || type === "num") return num(Number(v));
    if (type === "pct") return `${Number(v).toFixed(1)}%`;
    if (type === "date") return date(v as Date);
    return String(v);
  };
  const rows = limit ? table.rows.slice(0, limit) : table.rows;
  const summable = (t?: string) => t === "money" || t === "int";
  const totals = table.columns.map((c) => (summable(c.type) ? table.rows.reduce((a, r) => a + (Number(r[c.key]) || 0), 0) : null));
  const showTotals = table.rows.length > 1 && totals.some((t) => t !== null) && !table.columns.some((c) => c.key === "days" && c.type === "int" && table.columns.length < 3);
  return (
    <table className="table">
      <thead><tr>{table.columns.map((c) => <th key={c.key} className={c.type && c.type !== "text" && c.type !== "date" ? "num" : ""}>{c.label}</th>)}</tr></thead>
      <tbody>{rows.map((r, i) => <tr key={i}>{table.columns.map((c) => <td key={c.key} className={c.type && c.type !== "text" && c.type !== "date" ? "num" : ""}>{fmt(r[c.key], c.type)}</td>)}</tr>)}</tbody>
      {showTotals && (
        <tfoot><tr>{table.columns.map((c, i) => <td key={c.key} className={`font-semibold ${totals[i] !== null ? "num" : ""}`}>{i === 0 ? "Total" : totals[i] !== null && c.key !== "days" ? fmt(totals[i], c.type) : ""}</td>)}</tr></tfoot>
      )}
    </table>
  );
}
