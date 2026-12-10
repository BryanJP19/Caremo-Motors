import { z } from "zod";
import { db } from "../../db";
import { audit } from "../../audit";
import { assertBranch, assertCan, branchScope, type Ctx } from "../../rbac/guard";
import { invalid, notFound } from "../../errors";
import { fromCents, toCents } from "@/lib/money";

/**
 * Recursos humanos administrativo. NO calcula nómina, TSS, ISR ni prestaciones laborales:
 * esos cálculos requieren definir primero los requisitos legales vigentes en RD.
 */
export const employeeSchema = z.object({
  firstName: z.string().min(1, "Indica el nombre.").max(80),
  lastName: z.string().min(1, "Indica el apellido.").max(80),
  documentId: z.string().regex(/^[\d-]{11,13}$/, "Cédula no válida.").optional(),
  email: z.email("Correo no válido.").optional(),
  phone: z.string().max(25).optional(),
  branchId: z.string().min(1, "Selecciona la sucursal."),
  departmentId: z.string().optional(),
  position: z.string().min(2, "Indica el puesto.").max(80),
  hireDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  contractType: z.string().max(40).optional(),
  commissionPct: z.coerce.number().min(0).max(50).optional(),
  userId: z.string().optional(),
  notes: z.string().max(2000).optional(),
});

export async function saveEmployee(ctx: Ctx, input: z.infer<typeof employeeSchema>, id?: string) {
  assertCan(ctx, "hr.manage");
  assertBranch(ctx, input.branchId);
  const data = {
    ...input,
    documentId: input.documentId?.replace(/\D/g, ""),
    hireDate: input.hireDate ? new Date(`${input.hireDate}T12:00:00-04:00`) : null,
    commissionPct: input.commissionPct !== undefined ? input.commissionPct.toFixed(2) : null,
    userId: input.userId || null,
  };
  const e = id ? await db.employee.update({ where: { id }, data }) : await db.employee.create({ data });
  await audit(db, ctx, { action: id ? "update" : "create", entity: "employee", entityId: e.id, branchId: e.branchId, summary: `${e.firstName} ${e.lastName}` });
  return e;
}

export async function setEmployeeStatus(ctx: Ctx, id: string, status: "ACTIVE" | "ON_LEAVE" | "TERMINATED") {
  assertCan(ctx, "hr.manage");
  const e = await db.employee.findUnique({ where: { id } });
  if (!e) throw notFound("Empleado");
  assertBranch(ctx, e.branchId);
  await db.employee.update({ where: { id }, data: { status } });
  await audit(db, ctx, { action: "status_change", entity: "employee", entityId: id, summary: `${e.status} → ${status}` });
}

export async function listEmployees(ctx: Ctx) {
  assertCan(ctx, "hr.read");
  return db.employee.findMany({ where: branchScope(ctx), orderBy: [{ status: "asc" }, { lastName: "asc" }], include: { branch: { select: { name: true } }, department: true, user: { select: { email: true } } } });
}

export async function getEmployee(ctx: Ctx, id: string) {
  assertCan(ctx, "hr.read");
  const e = await db.employee.findUnique({ where: { id }, include: { branch: true, department: true, user: { select: { id: true, email: true, name: true } }, leaves: { orderBy: { startDate: "desc" } }, goals: { orderBy: [{ year: "desc" }, { month: "desc" }] } } });
  if (!e) throw notFound("Empleado");
  assertBranch(ctx, e.branchId);
  // Desempeño real del mes para quien tiene usuario vendedor.
  let performance: { year: number; month: number; units: number; amount: string }[] = [];
  if (e.userId) {
    const rows = await db.$queryRaw<{ y: number; m: number; units: bigint; amount: string }[]>`
      SELECT EXTRACT(YEAR FROM "soldAt" AT TIME ZONE 'America/Santo_Domingo')::int AS y,
             EXTRACT(MONTH FROM "soldAt" AT TIME ZONE 'America/Santo_Domingo')::int AS m,
             COUNT(*) AS units, COALESCE(SUM("total" - "taxAmount"), 0)::text AS amount
      FROM sales WHERE "sellerId" = ${e.userId} AND status <> 'CANCELLED'
      GROUP BY 1, 2 ORDER BY 1 DESC, 2 DESC LIMIT 12`;
    performance = rows.map((r) => ({ year: r.y, month: r.m, units: Number(r.units), amount: r.amount }));
  }
  return { ...e, performance };
}

export const leaveSchema = z.object({
  employeeId: z.string().min(1),
  type: z.enum(["VACATION", "PERMISSION", "SICK", "OTHER"]),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  reason: z.string().max(500).optional(),
});

export async function requestLeave(ctx: Ctx, input: z.infer<typeof leaveSchema>) {
  assertCan(ctx, "hr.manage");
  if (input.endDate < input.startDate) throw invalid("La fecha final debe ser posterior a la inicial.");
  return db.leaveRequest.create({ data: { employeeId: input.employeeId, type: input.type, startDate: new Date(`${input.startDate}T00:00:00-04:00`), endDate: new Date(`${input.endDate}T23:59:59-04:00`), reason: input.reason } });
}

export async function decideLeave(ctx: Ctx, id: string, status: "APPROVED" | "REJECTED") {
  assertCan(ctx, "hr.manage");
  const l = await db.leaveRequest.findUnique({ where: { id } });
  if (!l || l.status !== "PENDING") throw invalid("La solicitud ya fue decidida.");
  await db.leaveRequest.update({ where: { id }, data: { status, decidedById: ctx.userId, decidedAt: new Date() } });
  await audit(db, ctx, { action: "leave_decision", entity: "employee", entityId: l.employeeId, summary: status });
}

export async function setGoal(ctx: Ctx, input: { employeeId: string; year: number; month: number; unitsTarget: number; amountTarget: number }) {
  assertCan(ctx, "hr.manage");
  const amountTarget = fromCents(toCents(input.amountTarget));
  return db.salesGoal.upsert({
    where: { employeeId_year_month: { employeeId: input.employeeId, year: input.year, month: input.month } },
    create: { ...input, amountTarget },
    update: { unitsTarget: input.unitsTarget, amountTarget },
  });
}
