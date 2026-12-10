import type { DbOrTx } from "./db";
import type { Ctx } from "./rbac/guard";

type AuditInput = {
  action: string;
  entity: string;
  entityId?: string | null;
  branchId?: string | null;
  summary?: string;
  before?: unknown;
  after?: unknown;
};

function toJson(v: unknown) {
  if (v === undefined) return undefined;
  // Decimal/Date → string; elimina campos sensibles.
  return JSON.parse(
    JSON.stringify(v, (k, val) => (k === "passwordHash" || k === "tokenHash" ? undefined : val)),
  );
}

export async function audit(db: DbOrTx, ctx: Pick<Ctx, "userId" | "ip"> | null, input: AuditInput) {
  await db.auditLog.create({
    data: {
      userId: ctx?.userId ?? null,
      ip: ctx?.ip ?? null,
      action: input.action,
      entity: input.entity,
      entityId: input.entityId ?? null,
      branchId: input.branchId ?? null,
      summary: input.summary,
      before: toJson(input.before),
      after: toJson(input.after),
    },
  });
}
