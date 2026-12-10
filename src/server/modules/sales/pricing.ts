import { toCents } from "@/lib/money";

export type PriceBreakdown = {
  priceCents: number;
  discountCents: number;
  netCents: number;
  taxCents: number;
  totalCents: number;
  discountPct: number;
};

/**
 * Calcula el desglose de una operación.
 * taxRatePct proviene de la configuración (0 por defecto): la aplicación de ITBIS u otros
 * impuestos a vehículos debe definirse con el asesor fiscal antes de activarla.
 */
export function priceBreakdown(price: number | string, discount: number | string, taxRatePct: number | string): PriceBreakdown {
  const priceCents = toCents(price);
  const discountCents = toCents(discount);
  if (priceCents <= 0) throw new Error("El precio debe ser mayor que cero.");
  if (discountCents < 0 || discountCents >= priceCents) throw new Error("El descuento no es válido.");
  const netCents = priceCents - discountCents;
  const taxCents = Math.round((netCents * toCents(taxRatePct)) / 10000);
  return { priceCents, discountCents, netCents, taxCents, totalCents: netCents + taxCents, discountPct: (discountCents / priceCents) * 100 };
}

/** ¿Requiere autorización el descuento? (por % configurado o por quedar bajo el precio mínimo) */
export function discountNeedsApproval(b: PriceBreakdown, maxPctNoAuth: number | string, minPrice?: number | string | null) {
  if (b.discountPct > Number(maxPctNoAuth) + 1e-9) return true;
  if (minPrice !== null && minPrice !== undefined && toCents(minPrice) > 0 && b.netCents < toCents(minPrice)) return true;
  return false;
}

/** Comisión sobre el precio neto (sin impuestos). Tasa en %. */
export function commissionCents(netCents: number, ratePct: number | string) {
  return Math.round((netCents * toCents(ratePct)) / 10000);
}
