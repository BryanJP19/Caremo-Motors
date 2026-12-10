/**
 * Utilidades monetarias. Los importes se guardan como Decimal(14,2) en la base de datos;
 * en lógica de negocio se trabaja en centavos enteros para evitar errores de coma flotante.
 */
export type DecimalLike = { toString(): string } | number | string | null | undefined;

export function toCents(v: DecimalLike): number {
  if (v === null || v === undefined || v === "") return 0;
  const n = typeof v === "number" ? v : Number(v.toString());
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100);
}

export function fromCents(c: number): string {
  const sign = c < 0 ? "-" : "";
  const abs = Math.abs(Math.round(c));
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

export function toNumber(v: DecimalLike): number {
  return toCents(v) / 100;
}

export function sumCents(values: DecimalLike[]): number {
  return values.reduce<number>((acc, v) => acc + toCents(v), 0);
}
