import { z } from "zod";
import { db } from "../../db";
import { audit } from "../../audit";
import { assertBranch, assertCan, branchScope, type Ctx } from "../../rbac/guard";
import { invalid, notFound } from "../../errors";
import { assertCustomerAccess } from "../crm/service";
import { amortize } from "./amortization";
import { fromCents, toCents } from "@/lib/money";
import type { FinancingStatus } from "@/generated/prisma/client";

export const financingSchema = z.object({
  customerId: z.string().min(1, "Selecciona el cliente."),
  vehicleId: z.string().min(1, "Selecciona el vehículo."),
  saleId: z.string().optional(),
  institutionId: z.string().optional(),
  price: z.coerce.number().positive("Indica el precio."),
  downPayment: z.coerce.number().min(0),
  annualRate: z.coerce.number().min(0).max(100),
  termMonths: z.coerce.number().int().min(1).max(120),
  method: z.enum(["FRENCH", "GERMAN"]).default("FRENCH"),
  notes: z.string().max(2000).optional(),
});

export async function createFinancingRequest(ctx: Ctx, input: z.infer<typeof financingSchema>) {
  assertCan(ctx, "financing.manage");
  await assertCustomerAccess(ctx, input.customerId);
  const v = await db.vehicle.findUnique({ where: { id: input.vehicleId } });
  if (!v) throw notFound("Vehículo");
  assertBranch(ctx, v.branchId);
  const amountCents = toCents(input.price) - toCents(input.downPayment);
  if (amountCents <= 0) throw invalid("La inicial no puede cubrir todo el precio.");
  const sim = amortize(amountCents / 100, input.annualRate, input.termMonths, input.method);
  const f = await db.financingRequest.create({
    data: {
      customerId: input.customerId, vehicleId: v.id, saleId: input.saleId, institutionId: input.institutionId, branchId: v.branchId,
      price: fromCents(toCents(input.price)), downPayment: fromCents(toCents(input.downPayment)), amount: fromCents(amountCents),
      annualRate: input.annualRate.toFixed(3), termMonths: input.termMonths, monthlyPayment: sim.monthlyPayment.toFixed(2), method: input.method,
      notes: input.notes, createdById: ctx.userId,
    },
  });
  await audit(db, ctx, { action: "create", entity: "financing_request", entityId: f.id, branchId: v.branchId, after: f });
  return f;
}

const NEXT: Record<FinancingStatus, FinancingStatus[]> = {
  DRAFT: ["SUBMITTED", "CANCELLED"],
  SUBMITTED: ["IN_REVIEW", "APPROVED", "REJECTED", "CANCELLED"],
  IN_REVIEW: ["APPROVED", "REJECTED", "CANCELLED"],
  APPROVED: ["DISBURSED", "CANCELLED"],
  REJECTED: [],
  DISBURSED: [],
  CANCELLED: [],
};

export async function setFinancingStatus(ctx: Ctx, id: string, to: FinancingStatus, note?: string, nextActionAt?: Date) {
  assertCan(ctx, "financing.manage");
  const f = await db.financingRequest.findUnique({ where: { id } });
  if (!f) throw notFound("Solicitud");
  if (f.branchId) assertBranch(ctx, f.branchId);
  if (!NEXT[f.status].includes(to)) throw invalid("Cambio de estado no permitido.");
  await db.financingRequest.update({
    where: { id },
    data: {
      status: to,
      submittedAt: to === "SUBMITTED" ? new Date() : f.submittedAt,
      decisionAt: ["APPROVED", "REJECTED"].includes(to) ? new Date() : f.decisionAt,
      nextActionAt: nextActionAt ?? f.nextActionAt,
      notes: note ? `${f.notes ? f.notes + "\n" : ""}[${new Date().toISOString().slice(0, 10)}] ${note}` : f.notes,
    },
  });
  await audit(db, ctx, { action: "status_change", entity: "financing_request", entityId: id, branchId: f.branchId, summary: `${f.status} → ${to}${note ? ` · ${note}` : ""}` });
}

export async function listFinancing(ctx: Ctx) {
  assertCan(ctx, "financing.read");
  return db.financingRequest.findMany({
    where: branchScope(ctx),
    orderBy: { createdAt: "desc" },
    take: 200,
    include: { customer: { select: { id: true, firstName: true, lastName: true } }, vehicle: { select: { id: true, code: true, year: true, brand: { select: { name: true } }, model: { select: { name: true } } } }, institution: { select: { name: true } } },
  });
}

export async function getFinancing(ctx: Ctx, id: string) {
  assertCan(ctx, "financing.read");
  const f = await db.financingRequest.findUnique({ where: { id }, include: { customer: true, vehicle: { include: { brand: true, model: true } }, institution: true, sale: { select: { id: true, number: true } } } });
  if (!f) throw notFound("Solicitud");
  if (f.branchId) assertBranch(ctx, f.branchId);
  return { ...f, schedule: amortize(Number(f.amount), Number(f.annualRate), f.termMonths, f.method as "FRENCH" | "GERMAN") };
}

export async function createInstitution(ctx: Ctx, input: { name: string; type: string; contactName?: string; phone?: string; email?: string; defaultRate?: number }) {
  assertCan(ctx, "financing.manage");
  const i = await db.financialInstitution.create({ data: { ...input, defaultRate: input.defaultRate !== undefined ? input.defaultRate.toFixed(3) : null } });
  await audit(db, ctx, { action: "create", entity: "financial_institution", entityId: i.id });
  return i;
}
