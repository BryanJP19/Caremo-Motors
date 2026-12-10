import { describe, expect, it } from "vitest";
import { commissionCents, discountNeedsApproval, priceBreakdown } from "@/server/modules/sales/pricing";

describe("precios de venta", () => {
  it("calcula neto, impuesto y total en centavos", () => {
    const b = priceBreakdown(1_000_000, 50_000, 18);
    expect(b.netCents).toBe(95_000_000);
    expect(b.taxCents).toBe(17_100_000);
    expect(b.totalCents).toBe(112_100_000);
    expect(b.discountPct).toBeCloseTo(5, 6);
  });
  it("sin impuesto configurado el total es el neto", () => {
    const b = priceBreakdown("850000.50", 0, 0);
    expect(b.totalCents).toBe(85_000_050);
  });
  it("rechaza precio cero y descuentos fuera de rango", () => {
    expect(() => priceBreakdown(0, 0, 0)).toThrow();
    expect(() => priceBreakdown(1000, 1000, 0)).toThrow();
    expect(() => priceBreakdown(1000, -1, 0)).toThrow();
  });
  it("pide autorización por porcentaje o por quedar bajo el precio mínimo", () => {
    expect(discountNeedsApproval(priceBreakdown(1_000_000, 50_000, 0), 5)).toBe(false);
    expect(discountNeedsApproval(priceBreakdown(1_000_000, 50_001, 0), 5)).toBe(true);
    expect(discountNeedsApproval(priceBreakdown(1_000_000, 20_000, 0), 5, 990_000)).toBe(true);
    expect(discountNeedsApproval(priceBreakdown(1_000_000, 20_000, 0), 5, 900_000)).toBe(false);
  });
  it("comisión sobre el neto", () => {
    expect(commissionCents(95_000_000, 2)).toBe(1_900_000);
    expect(commissionCents(95_000_000, "1.5")).toBe(1_425_000);
  });
});
