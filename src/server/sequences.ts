import type { Tx } from "./db";

export const SEQUENCES = {
  QUOTATION: { prefix: "COT-" },
  SALE: { prefix: "VTA-" },
  RECEIPT: { prefix: "REC-" },
  PURCHASE: { prefix: "ADQ-" },
  PURCHASE_ORDER: { prefix: "OC-" },
  MAINTENANCE: { prefix: "MNT-" },
  INTERNAL_INVOICE: { prefix: "FI-" },
  VEHICLE: { prefix: "CM-" },
} as const;

export type SequenceKey = keyof typeof SEQUENCES;

/**
 * Reserva el siguiente número de documento de forma atómica dentro de la transacción.
 * El UPDATE bloquea la fila, por lo que dos operaciones concurrentes nunca obtienen el mismo número.
 */
export async function nextNumber(tx: Tx, key: SequenceKey): Promise<string> {
  const seq = await tx.documentSequence.upsert({
    where: { key },
    create: { key, prefix: SEQUENCES[key].prefix, nextNumber: 2 },
    update: { nextNumber: { increment: 1 } },
  });
  const n = seq.nextNumber - 1;
  return `${seq.prefix}${String(n).padStart(seq.padding, "0")}`;
}
