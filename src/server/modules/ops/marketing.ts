import { z } from "zod";
import { db } from "../../db";
import { audit } from "../../audit";
import { assertCan, type Ctx } from "../../rbac/guard";
import { notFound } from "../../errors";
import { fromCents, toCents } from "@/lib/money";

export const campaignSchema = z.object({
  code: z.string().min(2).max(40).regex(/^[a-z0-9-]+$/, "Solo minúsculas, números y guiones (se usa en los enlaces)."),
  name: z.string().min(2).max(120),
  channel: z.enum(["FACEBOOK", "INSTAGRAM", "GOOGLE", "WHATSAPP", "EMAIL", "RADIO", "EVENT", "OTHER"]),
  kind: z.enum(["CAMPAIGN", "PROMOTION"]).default("CAMPAIGN"),
  budget: z.coerce.number().min(0).default(0),
  spent: z.coerce.number().min(0).default(0),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  status: z.enum(["DRAFT", "ACTIVE", "PAUSED", "FINISHED"]).default("DRAFT"),
  description: z.string().max(2000).optional(),
});

export async function saveCampaign(ctx: Ctx, input: z.infer<typeof campaignSchema>, id?: string) {
  assertCan(ctx, "marketing.manage");
  const data = {
    ...input,
    budget: fromCents(toCents(input.budget)),
    spent: fromCents(toCents(input.spent)),
    startDate: new Date(`${input.startDate}T00:00:00-04:00`),
    endDate: input.endDate ? new Date(`${input.endDate}T23:59:59-04:00`) : null,
  };
  const c = id ? await db.campaign.update({ where: { id }, data }) : await db.campaign.create({ data });
  await audit(db, ctx, { action: id ? "update" : "create", entity: "campaign", entityId: c.id, summary: c.name });
  return c;
}

/** Rendimiento real de cada campaña: prospectos, oportunidades ganadas, ventas y costo por prospecto. */
export async function campaignPerformance(ctx: Ctx) {
  assertCan(ctx, "marketing.read");
  const campaigns = await db.campaign.findMany({ orderBy: { startDate: "desc" }, include: { leads: { select: { id: true, status: true, opportunityId: true } } } });
  const oppIds = campaigns.flatMap((c) => c.leads.map((l) => l.opportunityId).filter(Boolean) as string[]);
  const sales = oppIds.length ? await db.sale.findMany({ where: { opportunityId: { in: oppIds }, status: { not: "CANCELLED" } }, select: { opportunityId: true, total: true } }) : [];
  const saleByOpp = new Map(sales.map((s) => [s.opportunityId, s]));
  return campaigns.map((c) => {
    const leads = c.leads.length;
    const won = c.leads.filter((l) => l.opportunityId && saleByOpp.has(l.opportunityId));
    const revenue = won.reduce((a, l) => a + toCents(saleByOpp.get(l.opportunityId!)!.total), 0);
    return {
      ...c,
      leadsCount: leads,
      salesCount: won.length,
      conversion: leads ? (won.length / leads) * 100 : 0,
      revenueCents: revenue,
      costPerLeadCents: leads ? Math.round(toCents(c.spent) / leads) : null,
    };
  });
}

/** Segmento de clientes con consentimiento de marketing, para exportar a la herramienta de envío. */
export async function segment(ctx: Ctx, f: { source?: string; hasPurchased?: "yes" | "no" }) {
  assertCan(ctx, "marketing.read");
  return db.customer.findMany({
    where: {
      marketingConsent: true,
      archivedAt: null,
      ...(f.source ? { source: f.source as never } : {}),
      ...(f.hasPurchased === "yes" ? { sales: { some: { status: { not: "CANCELLED" } } } } : f.hasPurchased === "no" ? { sales: { none: {} } } : {}),
    },
    select: { id: true, firstName: true, lastName: true, email: true, phone: true, source: true, createdAt: true },
    take: 5000,
  });
}

export async function getCampaign(ctx: Ctx, id: string) {
  assertCan(ctx, "marketing.read");
  const c = await db.campaign.findUnique({ where: { id } });
  if (!c) throw notFound("Campaña");
  return c;
}
