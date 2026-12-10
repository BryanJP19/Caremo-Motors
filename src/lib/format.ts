import { toNumber, type DecimalLike } from "./money";

export const TIMEZONE = "America/Santo_Domingo";
export const LOCALE = "es-DO";

const moneyFmt = new Intl.NumberFormat(LOCALE, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const intFmt = new Intl.NumberFormat(LOCALE);

/** RD$ 1,250,000.00 */
export function money(v: DecimalLike, symbol = "RD$") {
  return `${symbol} ${moneyFmt.format(toNumber(v))}`;
}

export function compactMoney(v: DecimalLike) {
  const n = toNumber(v);
  if (Math.abs(n) >= 1_000_000) return `RD$ ${(n / 1_000_000).toFixed(1)}M`;
  if (Math.abs(n) >= 1_000) return `RD$ ${(n / 1_000).toFixed(0)}K`;
  return money(n);
}

export function num(v: number | null | undefined) {
  return intFmt.format(v ?? 0);
}

export function pct(v: number | null | undefined, digits = 1) {
  if (v === null || v === undefined || !Number.isFinite(v)) return "—";
  return `${v.toFixed(digits)}%`;
}

function parts(d: Date) {
  const p = new Intl.DateTimeFormat("en-GB", {
    timeZone: TIMEZONE, day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false,
  }).formatToParts(d);
  const get = (t: string) => p.find((x) => x.type === t)?.value ?? "";
  return { d: get("day"), m: get("month"), y: get("year"), h: get("hour"), min: get("minute") };
}

/** DD/MM/YYYY en hora de Santo Domingo */
export function date(v: Date | string | null | undefined) {
  if (!v) return "—";
  const p = parts(new Date(v));
  return `${p.d}/${p.m}/${p.y}`;
}

export function dateTime(v: Date | string | null | undefined) {
  if (!v) return "—";
  const p = parts(new Date(v));
  return `${p.d}/${p.m}/${p.y} ${p.h}:${p.min}`;
}

/** Valor para <input type="date"> (YYYY-MM-DD) en hora local de RD */
export function inputDate(v: Date | string | null | undefined) {
  if (!v) return "";
  const p = parts(new Date(v));
  return `${p.y}-${p.m}-${p.d}`;
}

export function inputDateTime(v: Date | string | null | undefined) {
  if (!v) return "";
  const p = parts(new Date(v));
  return `${p.y}-${p.m}-${p.d}T${p.h}:${p.min}`;
}

/** RD no tiene horario de verano: UTC-4 fijo. */
export const RD_OFFSET = "-04:00";

export function parseLocalDate(s: string, endOfDay = false): Date {
  return new Date(`${s}T${endOfDay ? "23:59:59.999" : "00:00:00"}${RD_OFFSET}`);
}

export function parseLocalDateTime(s: string): Date {
  return new Date(`${s.length === 16 ? s + ":00" : s}${RD_OFFSET}`);
}

export function daysBetween(a: Date, b: Date) {
  return Math.floor((b.getTime() - a.getTime()) / 86_400_000);
}

export function maskDocument(v: string | null | undefined) {
  if (!v) return "—";
  const clean = v.replace(/\s/g, "");
  if (clean.length <= 4) return "••••";
  return `${"•".repeat(Math.max(0, clean.length - 4))}${clean.slice(-4)}`;
}

/** Teléfono dominicano de 10 dígitos como (809) 555-0101; otros formatos se muestran tal cual. */
export function phone(v: string | null | undefined) {
  if (!v) return "—";
  const d = v.replace(/\D/g, "");
  return d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : v;
}

/** Fecha de hoy (o de `d`) en la zona del dealer, en formato YYYY-MM-DD para inputs de fecha. */
export function isoDay(d: Date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TIMEZONE, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}
