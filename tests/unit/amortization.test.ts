import { describe, expect, it } from "vitest";
import { amortize } from "@/lib/amortization";

describe("amortización", () => {
  it("cuota fija (francés) coincide con la fórmula estándar", () => {
    const r = amortize(1_050_000, 14, 60);
    expect(r.monthlyPayment).toBeCloseTo(24_431.66, 2);
    expect(r.rows).toHaveLength(60);
    expect(r.rows.at(-1)!.balance).toBe(0);
  });
  it("el capital amortizado suma el principal", () => {
    for (const method of ["FRENCH", "GERMAN"] as const) {
      const r = amortize(500_000, 12, 36, method);
      const principal = r.rows.reduce((a, x) => a + x.principal, 0);
      expect(principal).toBeCloseTo(500_000, 0);
      expect(r.totalPaid).toBeCloseTo(500_000 + r.totalInterest, 2);
    }
  });
  it("capital constante (alemán) tiene cuotas decrecientes", () => {
    const r = amortize(600_000, 15, 24, "GERMAN");
    expect(r.rows[0].payment).toBeGreaterThan(r.rows[23].payment);
    expect(r.rows[0].principal).toBeCloseTo(25_000, 2);
  });
  it("tasa cero reparte el principal en partes iguales", () => {
    const r = amortize(120_000, 0, 12);
    expect(r.monthlyPayment).toBe(10_000);
    expect(r.totalInterest).toBe(0);
  });
  it("rechaza entradas inválidas", () => {
    expect(() => amortize(0, 10, 12)).toThrow();
    expect(() => amortize(1000, 10, 0)).toThrow();
    expect(() => amortize(1000, 10, 121)).toThrow();
    expect(() => amortize(1000, -1, 12)).toThrow();
  });
});
