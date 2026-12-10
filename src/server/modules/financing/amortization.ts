/**
 * Simulación de amortización. Resultados ESTIMADOS: cada entidad financiera aplica
 * sus propias tasas, comisiones, seguros y redondeos.
 */
export type AmortRow = { n: number; payment: number; interest: number; principal: number; balance: number };
export type AmortResult = { monthlyPayment: number; totalInterest: number; totalPaid: number; rows: AmortRow[] };

const r2 = (n: number) => Math.round(n * 100) / 100;

export function amortize(principal: number, annualRatePct: number, months: number, method: "FRENCH" | "GERMAN" = "FRENCH"): AmortResult {
  if (!(principal > 0)) throw new Error("El monto a financiar debe ser mayor que cero.");
  if (!(months >= 1 && months <= 120)) throw new Error("El plazo debe estar entre 1 y 120 meses.");
  if (!(annualRatePct >= 0 && annualRatePct <= 100)) throw new Error("Tasa no válida.");
  const i = annualRatePct / 100 / 12;
  const rows: AmortRow[] = [];
  let balance = principal;
  const fixed = i === 0 ? principal / months : (principal * i) / (1 - Math.pow(1 + i, -months));
  const constPrincipal = principal / months;
  for (let n = 1; n <= months; n++) {
    const interest = balance * i;
    let principalPart = method === "FRENCH" ? fixed - interest : constPrincipal;
    if (n === months) principalPart = balance; // absorbe el redondeo en la última cuota
    const payment = principalPart + interest;
    balance = Math.max(0, balance - principalPart);
    rows.push({ n, payment: r2(payment), interest: r2(interest), principal: r2(principalPart), balance: r2(balance) });
  }
  const totalInterest = r2(rows.reduce((a, r) => a + r.interest, 0));
  return { monthlyPayment: rows[0].payment, totalInterest, totalPaid: r2(principal + totalInterest), rows };
}
