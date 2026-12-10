import { describe, expect, it } from "vitest";
import { fromCents, sumCents, toCents, toNumber } from "@/lib/money";

describe("dinero en centavos", () => {
  it("convierte sin errores de coma flotante", () => {
    expect(toCents("0.1")).toBe(10);
    expect(toCents(0.1 + 0.2)).toBe(30);
    expect(toCents("1234567.89")).toBe(123456789);
    expect(sumCents(["0.10", "0.20", 0.3])).toBe(60);
  });
  it("trata vacíos e inválidos como cero", () => {
    expect(toCents(null)).toBe(0);
    expect(toCents(undefined)).toBe(0);
    expect(toCents("")).toBe(0);
    expect(toCents("abc")).toBe(0);
  });
  it("formatea centavos como decimal exacto", () => {
    expect(fromCents(123456789)).toBe("1234567.89");
    expect(fromCents(5)).toBe("0.05");
    expect(fromCents(-150)).toBe("-1.50");
    expect(toNumber("99.999")).toBe(100);
  });
});
