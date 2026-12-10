import { z } from "zod";
import { db, type Tx } from "../../db";
import { homeBranchId } from "../../branch";
import { audit } from "../../audit";
import { assertCan, assertCanAny, branchScope, can, ownershipScope, requireScope, type Ctx } from "../../rbac/guard";
import { forbidden, invalid, notFound } from "../../errors";
import { emit } from "../../automation/engine";
import { STAGE_PROBABILITY } from "@/lib/labels";
import { fromCents, toCents } from "@/lib/money";
import type { OpportunityStage, Prisma } from "@/generated/prisma/client";

export const normalizePhone = (p?: string | null) => {
  const d = (p ?? "").replace(/\D/g, "");
  // RD: 10 dígitos (809/829/849). Quita el prefijo de país 1 si viene con 11.
  return d.length === 11 && d.startsWith("1") ? d.slice(1) : d;
};
const normEmail = (e?: string | null) => e?.trim().toLowerCase() || null;
const normDoc = (d?: string | null) => d?.replace(/[^\dA-Za-z]/g, "").toUpperCase() || null;

// ── Clientes ────────────────────────────────────────────────
export const customerSchema = z.object({
  type: z.enum(["PERSON", "COMPANY"]).default("PERSON"),
  firstName: z.string().min(1, "Indica el nombre.").max(80),
  lastName: z.string().max(80).optional(),
  companyName: z.string().max(150).optional(),
  documentType: z.enum(["CEDULA", "PASSPORT", "RNC"]).optional(),
  documentNumber: z.string().max(20).optional(),
  email: z.email("Correo no válido.").optional(),
  phone: z.string().max(25).optional(),
  phoneAlt: z.string().max(25).optional(),
  address: z.string().max(300).optional(),
  city: z.string().max(80).optional(),
  province: z.string().max(80).optional(),
  preferredContact: z.enum(["PHONE", "WHATSAPP", "EMAIL", "IN_PERSON"]).optional(),
  source: z.enum(["WEBSITE", "WHATSAPP", "SOCIAL", "CALL", "WALK_IN", "REFERRAL", "CAMPAIGN", "OTHER"]).optional(),
  ownerId: z.string().optional(),
  branchId: z.string().optional(),
  notes: z.string().max(4000).optional(),
  marketingConsent: z.preprocess((v) => v === "on" || v === "true" || v === true, z.boolean()).default(false),
}).refine((d) => !d.documentNumber || d.documentType, { message: "Indica el tipo de documento.", path: ["documentType"] })
  .refine((d) => d.documentType !== "CEDULA" || !d.documentNumber || normDoc(d.documentNumber)!.length === 11, { message: "La cédula debe tener 11 dígitos.", path: ["documentNumber"] })
  .refine((d) => d.documentType !== "RNC" || !d.documentNumber || [9, 11].includes(normDoc(d.documentNumber)!.length), { message: "El RNC debe tener 9 u 11 dígitos.", path: ["documentNumber"] });
export type CustomerInput = z.infer<typeof customerSchema>;

/** Busca clientes que coinciden por documento, teléfono o correo. */
export async function findDuplicateCustomers(dbx: Tx | typeof db, d: { documentNumber?: string | null; phone?: string | null; email?: string | null }, exceptId?: string) {
  const or: Prisma.CustomerWhereInput[] = [];
  const doc = normDoc(d.documentNumber);
  const phone = normalizePhone(d.phone);
  const email = normEmail(d.email);
  if (doc) or.push({ documentNumber: doc });
  if (phone.length >= 7) or.push({ phone }, { phoneAlt: phone });
  if (email) or.push({ email });
  if (!or.length) return [];
  return dbx.customer.findMany({ where: { OR: or, archivedAt: null, ...(exceptId ? { id: { not: exceptId } } : {}) }, select: { id: true, firstName: true, lastName: true, phone: true, email: true, documentNumber: true }, take: 5 });
}

function customerData(i: CustomerInput) {
  return {
    ...i,
    documentNumber: normDoc(i.documentNumber),
    email: normEmail(i.email),
    phone: normalizePhone(i.phone) || null,
    phoneAlt: normalizePhone(i.phoneAlt) || null,
  };
}

export async function createCustomer(ctx: Ctx, input: CustomerInput, opts: { allowDuplicate?: boolean } = {}) {
  assertCan(ctx, "customers.manage");
  const dups = await findDuplicateCustomers(db, input);
  if (dups.length && !opts.allowDuplicate) {
    const d = dups[0];
    throw invalid(`Posible cliente duplicado: ${d.firstName} ${d.lastName ?? ""} (${d.phone ?? d.email ?? d.documentNumber}). Revisa antes de crear uno nuevo o marca "crear de todas formas".`);
  }
  const ownerId = input.ownerId && can(ctx, "leads.assign") ? input.ownerId : ctx.userId;
  const c = await db.customer.create({ data: { ...customerData(input), ownerId, branchId: input.branchId ?? (await homeBranchId(db, ctx)) } });
  await audit(db, ctx, { action: "create", entity: "customer", entityId: c.id, summary: `${c.firstName} ${c.lastName ?? ""}` });
  return c;
}

export function customerScope(ctx: Ctx): Prisma.CustomerWhereInput {
  const own = requireScope(ownershipScope(ctx, "customers.read.all", "customers.read.own", "ownerId"));
  if (Object.keys(own).length) return own;
  return ctx.allBranches ? {} : { OR: [{ branchId: { in: ctx.branchIds } }, { branchId: null }] };
}

export async function assertCustomerAccess(ctx: Ctx, customerId: string) {
  const c = await db.customer.findFirst({ where: { id: customerId, ...customerScope(ctx) }, select: { id: true } });
  if (!c) throw notFound("Cliente");
}

export async function updateCustomer(ctx: Ctx, id: string, input: CustomerInput) {
  assertCan(ctx, "customers.manage");
  await assertCustomerAccess(ctx, id);
  const before = await db.customer.findUniqueOrThrow({ where: { id } });
  const { ownerId, ...data } = customerData(input);
  // Sin permiso de datos personales el documento llega enmascarado u omitido: se conserva el guardado.
  const { documentNumber, documentType, ...withoutDoc } = data;
  const pii = can(ctx, "customers.pii");
  const rest = pii ? { ...withoutDoc, documentNumber, documentType } : withoutDoc;
  if (pii && documentNumber && (await findDuplicateCustomers(db, { documentNumber }, id)).length) throw invalid("Ya existe otro cliente con ese documento.");
  const after = await db.customer.update({ where: { id }, data: { ...rest, ...(ownerId && can(ctx, "leads.assign") ? { ownerId } : {}) } });
  await audit(db, ctx, { action: "update", entity: "customer", entityId: id, before, after });
  return after;
}

export async function listCustomers(ctx: Ctx, q?: string, page = 1, pageSize = 25) {
  assertCanAny(ctx, "customers.read.all", "customers.read.own");
  const digits = q?.replace(/\D/g, "") ?? "";
  const where: Prisma.CustomerWhereInput = {
    archivedAt: null,
    ...customerScope(ctx),
    ...(q
      ? {
          AND: [{
            OR: [
              { firstName: { contains: q, mode: "insensitive" } },
              { lastName: { contains: q, mode: "insensitive" } },
              { companyName: { contains: q, mode: "insensitive" } },
              { email: { contains: q.toLowerCase() } },
              ...(digits.length >= 4 ? [{ phone: { contains: digits } }, { documentNumber: { contains: digits } }] : []),
            ],
          }],
        }
      : {}),
  };
  const [rows, total] = await Promise.all([
    db.customer.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * pageSize, take: pageSize, include: { owner: { select: { name: true } }, _count: { select: { sales: true, opportunities: true } } } }),
    db.customer.count({ where }),
  ]);
  return { rows, total, page, pageSize };
}

/** Perfil 360° del cliente. */
export async function getCustomer360(ctx: Ctx, id: string) {
  assertCanAny(ctx, "customers.read.all", "customers.read.own");
  await assertCustomerAccess(ctx, id);
  const c = await db.customer.findUniqueOrThrow({
    where: { id },
    include: {
      owner: { select: { id: true, name: true } },
      branch: { select: { name: true } },
      leads: { orderBy: { createdAt: "desc" }, include: { vehicle: { select: { id: true, code: true, year: true, brand: true, model: true } } } },
      opportunities: { orderBy: { createdAt: "desc" }, include: { vehicle: { select: { id: true, code: true, year: true, brand: true, model: true } }, owner: { select: { name: true } } } },
      quotations: { orderBy: { createdAt: "desc" }, include: { vehicle: { select: { code: true, year: true, brand: true, model: true } } } },
      sales: { orderBy: { soldAt: "desc" }, include: { vehicle: { select: { id: true, code: true, year: true, brand: true, model: true } }, payments: { where: { voidedAt: null }, orderBy: { receivedAt: "desc" } } } },
      financing: { orderBy: { createdAt: "desc" }, include: { institution: { select: { name: true } } } },
      appointments: { orderBy: { startAt: "desc" }, take: 20 },
      activities: { orderBy: { createdAt: "desc" }, take: 50, include: { owner: { select: { name: true } } } },
      communications: { orderBy: { createdAt: "desc" }, take: 50 },
      receivables: { where: { status: { in: ["OPEN", "PARTIAL"] } } },
    },
  });
  const showPii = can(ctx, "customers.pii");
  return { ...c, documentNumber: showPii ? c.documentNumber : c.documentNumber ? `•••••••${c.documentNumber.slice(-4)}` : null, showPii };
}

// ── Prospectos ──────────────────────────────────────────────
export const leadSchema = z.object({
  fullName: z.string().min(2, "Indica el nombre.").max(120),
  phone: z.string().max(25).optional(),
  email: z.email("Correo no válido.").optional(),
  vehicleId: z.string().optional(),
  vehicleInterest: z.string().max(200).optional(),
  budget: z.coerce.number().min(0).max(999_999_999).optional(),
  preferredContact: z.enum(["PHONE", "WHATSAPP", "EMAIL", "IN_PERSON"]).optional(),
  source: z.enum(["WEBSITE", "WHATSAPP", "SOCIAL", "CALL", "WALK_IN", "REFERRAL", "CAMPAIGN", "OTHER"]),
  campaignCode: z.string().max(60).optional(),
  message: z.string().max(2000).optional(),
  marketingConsent: z.boolean().optional(),
  assignedToId: z.string().optional(),
  branchId: z.string().optional(),
}).refine((d) => d.phone || d.email, { message: "Indica un teléfono o un correo.", path: ["phone"] });
export type LeadInput = z.infer<typeof leadSchema>;

/**
 * Registra un prospecto y, en la misma transacción, vincula o crea el cliente
 * y abre una oportunidad comercial. Luego dispara LEAD_CREATED (asignación, tareas).
 * ctx = null cuando proviene del sitio web público.
 */
export async function createLead(ctx: Ctx | null, input: LeadInput) {
  if (ctx) assertCan(ctx, "leads.manage");
  const result = await db.$transaction(async (tx) => {
    const vehicle = input.vehicleId ? await tx.vehicle.findUnique({ where: { id: input.vehicleId }, include: { brand: true, model: true } }) : null;
    const campaign = input.campaignCode ? await tx.campaign.findUnique({ where: { code: input.campaignCode } }) : null;
    const branchId = input.branchId ?? vehicle?.branchId ?? (ctx ? await homeBranchId(tx, ctx) : (await tx.branch.findFirst({ where: { active: true }, orderBy: { createdAt: "asc" } }))?.id) ?? null;
    const assignedToId = input.assignedToId && ctx && can(ctx, "leads.assign") ? input.assignedToId : ctx && can(ctx, "opportunities.read.own") && !can(ctx, "leads.assign") ? ctx.userId : null;

    const [first, ...rest] = input.fullName.trim().split(/\s+/);
    const dups = await findDuplicateCustomers(tx, input);
    // El consentimiento solo se otorga desde aquí, nunca se retira: retirarlo es una acción explícita del cliente.
    const customer = dups[0]
      ? input.marketingConsent
        ? await tx.customer.update({ where: { id: dups[0].id }, data: { marketingConsent: true } })
        : await tx.customer.findUniqueOrThrow({ where: { id: dups[0].id } })
      : await tx.customer.create({
          data: {
            firstName: first, lastName: rest.join(" ") || null, phone: normalizePhone(input.phone) || null, email: normEmail(input.email),
            preferredContact: input.preferredContact, source: input.source, branchId, ownerId: assignedToId,
            marketingConsent: input.marketingConsent ?? false,
          },
        });
    const interest = vehicle ? `${vehicle.brand.name} ${vehicle.model.name} ${vehicle.year} (${vehicle.code})` : input.vehicleInterest;
    const opp = await tx.opportunity.create({
      data: {
        title: `${input.fullName.trim()}, ${interest ?? "interés general"}`,
        customerId: customer.id, vehicleId: vehicle?.id, branchId, ownerId: assignedToId ?? customer.ownerId, source: input.source,
        amount: vehicle ? vehicle.listPrice : input.budget !== undefined ? fromCents(toCents(input.budget)) : null,
        probability: STAGE_PROBABILITY.NEW,
      },
    });
    await tx.opportunityStageHistory.create({ data: { opportunityId: opp.id, toStage: "NEW", userId: ctx?.userId, note: "Creada desde prospecto" } });
    const lead = await tx.lead.create({
      data: {
        fullName: input.fullName.trim(), phone: normalizePhone(input.phone) || null, email: normEmail(input.email), vehicleId: vehicle?.id,
        vehicleInterest: interest, budget: input.budget !== undefined ? fromCents(toCents(input.budget)) : null,
        preferredContact: input.preferredContact, source: campaign ? "CAMPAIGN" : input.source, campaignId: campaign?.id,
        message: input.message, assignedToId: assignedToId ?? customer.ownerId, branchId, customerId: customer.id, opportunityId: opp.id,
      },
    });
    if (input.message) {
      await tx.communication.create({ data: { channel: input.source === "WHATSAPP" ? "WHATSAPP" : "EMAIL", direction: "INBOUND", customerId: customer.id, leadId: lead.id, subject: "Mensaje inicial", body: input.message, userId: ctx?.userId } });
    }
    await audit(tx, ctx, { action: "create", entity: "lead", entityId: lead.id, branchId, summary: `${lead.fullName} · ${input.source}${dups[0] ? " (cliente existente)" : ""}` });
    return { lead, opp, customer, matchedExisting: !!dups[0] };
  });
  await emit("LEAD_CREATED", {
    entityType: "lead", entityId: result.lead.id, branchId: result.lead.branchId, ownerId: result.lead.assignedToId,
    title: result.lead.fullName, link: `/app/crm/prospectos/${result.lead.id}`, actorId: ctx?.userId,
  });
  return result;
}

function leadScope(ctx: Ctx): Prisma.LeadWhereInput {
  const own = requireScope(ownershipScope(ctx, "leads.read.all", "leads.read.own", "assignedToId"));
  return { ...own, ...(Object.keys(own).length ? {} : ctx.allBranches ? {} : { OR: [{ branchId: { in: ctx.branchIds } }, { branchId: null }] }) };
}

export async function listLeads(ctx: Ctx, f: { status?: string; source?: string; q?: string; page?: number }) {
  assertCanAny(ctx, "leads.read.all", "leads.read.own");
  const page = f.page ?? 1;
  const where: Prisma.LeadWhereInput = {
    ...leadScope(ctx),
    ...(f.status ? { status: f.status as never } : { status: { in: ["NEW", "CONTACTED", "QUALIFIED"] } }),
    ...(f.source ? { source: f.source as never } : {}),
    ...(f.q ? { AND: [{ OR: [{ fullName: { contains: f.q, mode: "insensitive" } }, { phone: { contains: f.q.replace(/\D/g, "") || f.q } }, { email: { contains: f.q.toLowerCase() } }] }] } : {}),
  };
  const [rows, total] = await Promise.all([
    db.lead.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * 25, take: 25, include: { assignedTo: { select: { name: true } }, campaign: { select: { name: true } } } }),
    db.lead.count({ where }),
  ]);
  return { rows, total, page, pageSize: 25 };
}

export async function getLead(ctx: Ctx, id: string) {
  assertCanAny(ctx, "leads.read.all", "leads.read.own");
  const lead = await db.lead.findFirst({
    where: { id, ...leadScope(ctx) },
    include: {
      assignedTo: { select: { id: true, name: true } }, vehicle: { include: { brand: true, model: true } }, campaign: true,
      customer: true, opportunity: true, activities: { orderBy: { createdAt: "desc" }, include: { owner: { select: { name: true } } } },
      communications: { orderBy: { createdAt: "desc" } },
    },
  });
  if (!lead) throw notFound("Prospecto");
  return lead;
}

export async function updateLeadStatus(ctx: Ctx, id: string, status: "CONTACTED" | "QUALIFIED" | "DISQUALIFIED" | "NEW", note?: string) {
  assertCan(ctx, "leads.manage");
  const lead = await getLead(ctx, id);
  await db.lead.update({ where: { id }, data: { status, lastContactAt: status === "CONTACTED" ? new Date() : lead.lastContactAt } });
  if (status === "DISQUALIFIED" && lead.opportunityId && lead.opportunity && !["WON", "LOST"].includes(lead.opportunity.stage)) {
    await moveOpportunity(ctx, lead.opportunityId, "LOST", note ?? "Prospecto descartado");
  }
  await audit(db, ctx, { action: "status_change", entity: "lead", entityId: id, summary: `${lead.status} → ${status}${note ? ` · ${note}` : ""}` });
}

export async function assignLead(ctx: Ctx, id: string, userId: string) {
  assertCan(ctx, "leads.assign");
  const lead = await db.lead.findUnique({ where: { id } });
  if (!lead) throw notFound("Prospecto");
  await db.$transaction(async (tx) => {
    await tx.lead.update({ where: { id }, data: { assignedToId: userId } });
    if (lead.opportunityId) await tx.opportunity.update({ where: { id: lead.opportunityId }, data: { ownerId: userId } });
    if (lead.customerId) await tx.customer.updateMany({ where: { id: lead.customerId, ownerId: null }, data: { ownerId: userId } });
    await audit(tx, ctx, { action: "assign", entity: "lead", entityId: id, before: { assignedToId: lead.assignedToId }, after: { assignedToId: userId } });
  });
  const { notifyUsers } = await import("../../notifications");
  await notifyUsers(db, [userId], { category: "CUSTOMERS", title: `Te asignaron el prospecto ${lead.fullName}`, link: `/app/crm/prospectos/${id}` });
}

// ── Oportunidades / pipeline ────────────────────────────────
function oppScope(ctx: Ctx): Prisma.OpportunityWhereInput {
  const own = requireScope(ownershipScope(ctx, "opportunities.read.all", "opportunities.read.own", "ownerId"));
  return { ...own, ...(Object.keys(own).length ? {} : ctx.allBranches ? {} : { OR: [{ branchId: { in: ctx.branchIds } }, { branchId: null }] }) };
}

export async function assertOpportunityAccess(ctx: Ctx, id: string) {
  const o = await db.opportunity.findFirst({ where: { id, ...oppScope(ctx) } });
  if (!o) throw notFound("Oportunidad");
  return o;
}

export async function pipeline(ctx: Ctx, ownerId?: string) {
  assertCanAny(ctx, "opportunities.read.all", "opportunities.read.own");
  const since = new Date(Date.now() - 60 * 86_400_000);
  return db.opportunity.findMany({
    where: {
      ...oppScope(ctx),
      ...(ownerId && can(ctx, "opportunities.read.all") ? { ownerId } : {}),
      OR: [{ stage: { notIn: ["WON", "LOST"] } }, { closedAt: { gte: since } }],
    },
    orderBy: { updatedAt: "desc" },
    include: { customer: { select: { firstName: true, lastName: true } }, owner: { select: { name: true } }, vehicle: { select: { code: true, year: true, brand: { select: { name: true } }, model: { select: { name: true } } } } },
    take: 500,
  });
}

export async function moveOpportunity(ctx: Ctx, id: string, to: OpportunityStage, note?: string) {
  assertCan(ctx, "opportunities.manage");
  const o = await assertOpportunityAccess(ctx, id);
  if (o.stage === to) return;
  if (o.stage === "WON") throw invalid("La oportunidad ya se ganó: para revertirla anula la venta.");
  if (to === "WON") {
    const sale = await db.sale.findFirst({ where: { opportunityId: id, status: { not: "CANCELLED" } } });
    if (!sale) throw invalid("Para marcarla como ganada registra la venta desde la oportunidad.");
  }
  if (to === "LOST" && !note?.trim()) throw invalid("Indica el motivo de la pérdida.");
  await db.$transaction(async (tx) => {
    const res = await tx.opportunity.updateMany({
      where: { id, stage: o.stage },
      data: { stage: to, probability: STAGE_PROBABILITY[to], lastActivityAt: new Date(), closedAt: ["WON", "LOST"].includes(to) ? new Date() : null, lostReason: to === "LOST" ? note : null },
    });
    if (!res.count) throw invalid("La oportunidad cambió mientras tanto. Recarga el tablero.");
    await tx.opportunityStageHistory.create({ data: { opportunityId: id, fromStage: o.stage, toStage: to, userId: ctx.userId, note } });
    if (to === "LOST") await tx.lead.updateMany({ where: { opportunityId: id, status: { not: "CONVERTED" } }, data: { status: "DISQUALIFIED" } });
    else if (["QUALIFIED", "INTERESTED", "VISIT_SCHEDULED", "TEST_DRIVE", "QUOTE_SENT", "NEGOTIATION"].includes(to)) {
      await tx.lead.updateMany({ where: { opportunityId: id, status: { in: ["NEW", "CONTACTED"] } }, data: { status: "QUALIFIED", lastContactAt: new Date() } });
    } else if (to === "CONTACTED") await tx.lead.updateMany({ where: { opportunityId: id, status: "NEW" }, data: { status: "CONTACTED", lastContactAt: new Date() } });
    // Vehículo "en negociación" mientras la oportunidad negocia, si estaba disponible.
    if (to === "NEGOTIATION" && o.vehicleId) {
      const v = await tx.vehicle.updateMany({ where: { id: o.vehicleId, status: "AVAILABLE" }, data: { status: "IN_NEGOTIATION" } });
      if (v.count) await tx.inventoryMovement.create({ data: { vehicleId: o.vehicleId, type: "STATUS_CHANGE", fromStatus: "AVAILABLE", toStatus: "IN_NEGOTIATION", userId: ctx.userId, note: "Oportunidad en negociación" } });
    }
    if (to === "LOST" && o.vehicleId) {
      const v = await tx.vehicle.updateMany({ where: { id: o.vehicleId, status: "IN_NEGOTIATION" }, data: { status: "AVAILABLE" } });
      if (v.count) await tx.inventoryMovement.create({ data: { vehicleId: o.vehicleId, type: "STATUS_CHANGE", fromStatus: "IN_NEGOTIATION", toStatus: "AVAILABLE", userId: ctx.userId, note: "Oportunidad perdida" } });
    }
    await audit(tx, ctx, { action: "stage_change", entity: "opportunity", entityId: id, summary: `${o.stage} → ${to}${note ? ` · ${note}` : ""}` });
  });
  await emit("OPPORTUNITY_STAGE_CHANGED", { entityType: "opportunity", entityId: id, branchId: o.branchId, ownerId: o.ownerId, title: o.title, link: `/app/crm/oportunidades/${id}`, actorId: ctx.userId });
}

export const opportunitySchema = z.object({
  customerId: z.string().min(1, "Selecciona el cliente."),
  vehicleId: z.string().optional(),
  title: z.string().max(150).optional(),
  amount: z.coerce.number().min(0).optional(),
  expectedCloseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  source: z.enum(["WEBSITE", "WHATSAPP", "SOCIAL", "CALL", "WALK_IN", "REFERRAL", "CAMPAIGN", "OTHER"]).optional(),
});

export async function createOpportunity(ctx: Ctx, input: z.infer<typeof opportunitySchema>) {
  assertCan(ctx, "opportunities.manage");
  await assertCustomerAccess(ctx, input.customerId);
  const customer = await db.customer.findUniqueOrThrow({ where: { id: input.customerId } });
  const vehicle = input.vehicleId ? await db.vehicle.findUnique({ where: { id: input.vehicleId }, include: { brand: true, model: true } }) : null;
  const o = await db.opportunity.create({
    data: {
      title: input.title || `${customer.firstName} ${customer.lastName ?? ""}, ${vehicle ? `${vehicle.brand.name} ${vehicle.model.name} ${vehicle.year}` : "interés general"}`.replace(/\s+/g, " "),
      customerId: customer.id, vehicleId: vehicle?.id, amount: vehicle?.listPrice ?? (input.amount !== undefined ? fromCents(toCents(input.amount)) : null),
      ownerId: customer.ownerId ?? ctx.userId, branchId: vehicle?.branchId ?? customer.branchId ?? (await homeBranchId(db, ctx)), source: input.source,
      expectedCloseDate: input.expectedCloseDate ? new Date(`${input.expectedCloseDate}T12:00:00-04:00`) : null, probability: STAGE_PROBABILITY.NEW,
      stageHistory: { create: { toStage: "NEW", userId: ctx.userId } },
    },
  });
  await audit(db, ctx, { action: "create", entity: "opportunity", entityId: o.id, summary: o.title });
  return o;
}

export async function getOpportunity(ctx: Ctx, id: string) {
  assertCanAny(ctx, "opportunities.read.all", "opportunities.read.own");
  await assertOpportunityAccess(ctx, id);
  return db.opportunity.findUniqueOrThrow({
    where: { id },
    include: {
      customer: true, owner: { select: { id: true, name: true } }, branch: { select: { name: true } },
      vehicle: { include: { brand: true, model: true } }, lead: true,
      stageHistory: { orderBy: { createdAt: "desc" } },
      activities: { orderBy: [{ completedAt: { sort: "asc", nulls: "first" } }, { createdAt: "desc" }], include: { owner: { select: { name: true } } } },
      quotations: { orderBy: { createdAt: "desc" } },
      sales: { orderBy: { createdAt: "desc" } },
      reservations: { orderBy: { createdAt: "desc" } },
      appointments: { orderBy: { startAt: "desc" } },
    },
  });
}

// ── Actividades / seguimientos ──────────────────────────────
export const activitySchema = z.object({
  type: z.enum(["CALL", "MEETING", "TASK", "NOTE", "EMAIL", "WHATSAPP", "VISIT", "TEST_DRIVE"]),
  subject: z.string().min(1, "Indica el asunto.").max(200),
  body: z.string().max(4000).optional(),
  dueAt: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/, "Fecha no válida.").optional(),
  done: z.preprocess((v) => v === "on" || v === "true" || v === true, z.boolean()).default(false),
  outcome: z.string().max(500).optional(),
  customerId: z.string().optional(),
  leadId: z.string().optional(),
  opportunityId: z.string().optional(),
});

export async function logActivity(ctx: Ctx, input: z.infer<typeof activitySchema>) {
  assertCan(ctx, "activities.manage");
  if (!input.customerId && !input.leadId && !input.opportunityId) throw invalid("La actividad debe estar vinculada a un cliente, prospecto u oportunidad.");
  if (!input.done && !input.dueAt) throw invalid("Indica la fecha del seguimiento o márcalo como realizado.");
  let customerId = input.customerId;
  if (input.opportunityId) {
    const o = await assertOpportunityAccess(ctx, input.opportunityId);
    customerId ??= o.customerId;
  }
  if (input.leadId) {
    const l = await getLead(ctx, input.leadId);
    customerId ??= l.customerId ?? undefined;
  }
  if (customerId && !input.opportunityId && !input.leadId) await assertCustomerAccess(ctx, customerId);
  const now = new Date();
  const a = await db.$transaction(async (tx) => {
    const act = await tx.activity.create({
      data: {
        type: input.type, subject: input.subject, body: input.body, outcome: input.outcome,
        dueAt: input.dueAt ? new Date(`${input.dueAt.slice(0, 16)}:00-04:00`) : null, completedAt: input.done ? now : null,
        ownerId: ctx.userId, createdById: ctx.userId, customerId, leadId: input.leadId, opportunityId: input.opportunityId,
      },
    });
    if (input.opportunityId) await tx.opportunity.update({ where: { id: input.opportunityId }, data: { lastActivityAt: now } });
    if (input.leadId && input.done && input.type !== "NOTE") {
      await tx.lead.update({ where: { id: input.leadId }, data: { lastContactAt: now } });
      await tx.lead.updateMany({ where: { id: input.leadId, status: "NEW" }, data: { status: "CONTACTED" } });
    }
    if (input.done && ["CALL", "EMAIL", "WHATSAPP"].includes(input.type) && customerId) {
      await tx.communication.create({ data: { channel: input.type as "CALL" | "EMAIL" | "WHATSAPP", direction: "OUTBOUND", customerId, leadId: input.leadId, subject: input.subject, body: input.body ?? input.outcome ?? input.subject, userId: ctx.userId } });
    }
    return act;
  });
  return a;
}

export async function completeActivity(ctx: Ctx, id: string, outcome?: string) {
  assertCan(ctx, "activities.manage");
  const a = await db.activity.findUnique({ where: { id } });
  if (!a) throw notFound("Actividad");
  if (a.ownerId !== ctx.userId && !can(ctx, "opportunities.read.all")) throw forbidden();
  const now = new Date();
  await db.activity.update({ where: { id }, data: { completedAt: now, outcome } });
  if (a.opportunityId) await db.opportunity.update({ where: { id: a.opportunityId }, data: { lastActivityAt: now } });
  if (a.leadId) await db.lead.update({ where: { id: a.leadId }, data: { lastContactAt: now } });
}

export async function myAgenda(ctx: Ctx) {
  const [activities, tasks] = await Promise.all([
    db.activity.findMany({ where: { ownerId: ctx.userId, completedAt: null }, orderBy: { dueAt: "asc" }, take: 50, include: { customer: { select: { id: true, firstName: true, lastName: true } }, opportunity: { select: { id: true, title: true } }, lead: { select: { id: true, fullName: true } } } }),
    db.task.findMany({ where: { assigneeId: ctx.userId, status: "OPEN" }, orderBy: [{ dueAt: "asc" }], take: 50 }),
  ]);
  return { activities, tasks };
}

export async function sellers(ctx: Ctx) {
  return db.user.findMany({
    where: { status: "ACTIVE", roles: { some: { role: { permissions: { some: { permissionKey: "opportunities.manage" } } } } }, ...(ctx.allBranches ? {} : { OR: [{ allBranches: true }, { branches: { some: { branchId: { in: ctx.branchIds } } } }] }) },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });
}

export { branchScope };
