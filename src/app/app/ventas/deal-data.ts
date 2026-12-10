import "server-only";
import { db } from "@/server/db";
import { can, type Ctx } from "@/server/rbac/guard";
import { customerOptions, vehicleOptions } from "@/server/lookups";
import { sellers } from "@/server/modules/crm/service";
import { getQuotation } from "@/server/modules/sales/service";

/** Datos comunes para los formularios de cotización y venta. */
export async function dealData(ctx: Ctx, sp: Record<string, string | undefined>, kind: "quotation" | "sale") {
  const [vehicles, customers, team, settings, quote] = await Promise.all([
    vehicleOptions(ctx, kind === "sale" ? ["AVAILABLE", "IN_NEGOTIATION", "READY_FOR_SALE", "RESERVED"] : ["AVAILABLE", "IN_NEGOTIATION", "READY_FOR_SALE", "RESERVED"]),
    customerOptions(ctx),
    kind === "sale" && can(ctx, "sales.read.all") ? sellers(ctx) : Promise.resolve([]),
    db.companySettings.findUniqueOrThrow({ where: { id: 1 } }),
    sp.cotizacion ? getQuotation(ctx, sp.cotizacion) : Promise.resolve(null),
  ]);
  return {
    vehicles, customers,
    sellers: team.map((u) => ({ value: u.id, label: u.name })),
    taxRate: Number(settings.defaultTaxRate),
    maxDiscountPct: Number(settings.maxDiscountPctNoAuth),
    initial: quote
      ? { vehicleId: quote.vehicleId, customerId: quote.customerId, opportunityId: quote.opportunityId ?? undefined, quotationId: quote.id, price: Number(quote.price), discount: Number(quote.discount) }
      : { vehicleId: sp.vehiculo, customerId: sp.cliente, opportunityId: sp.oportunidad },
  };
}
