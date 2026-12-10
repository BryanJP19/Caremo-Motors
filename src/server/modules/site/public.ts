import "server-only";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "../../db";
import { PUBLIC_STATUSES } from "../inventory/vehicles";
import { fileUrl } from "../../storage";

/**
 * Lecturas del sitio web público. Solo exponen vehículos publicados y en estado visible,
 * y nunca costos, precio mínimo, VIN completo ni datos internos.
 */

const publicWhere: Prisma.VehicleWhereInput = { published: true, status: { in: PUBLIC_STATUSES } };

const cardSelect = {
  id: true, slug: true, year: true, version: true, bodyType: true, mileage: true, fuel: true, transmission: true,
  condition: true, listPrice: true, status: true, featured: true,
  brand: { select: { name: true } }, model: { select: { name: true } }, branch: { select: { name: true } },
  images: { select: { storageKey: true }, orderBy: [{ isCover: "desc" }, { sortOrder: "asc" }], take: 1 },
} satisfies Prisma.VehicleSelect;

type CardRow = Prisma.VehicleGetPayload<{ select: typeof cardSelect }>;
export type PublicCard = ReturnType<typeof toCard>;

function toCard(v: CardRow) {
  return {
    id: v.id, slug: v.slug, brand: v.brand.name, title: `${v.brand.name} ${v.model.name}`, year: v.year, version: v.version, bodyType: v.bodyType,
    mileage: v.mileage, fuel: v.fuel, transmission: v.transmission, condition: v.condition, price: Number(v.listPrice),
    status: v.status, featured: v.featured, branch: v.branch.name, image: v.images[0] ? fileUrl(v.images[0].storageKey) : null,
  };
}

export const publicFilterSchema = z.object({
  q: z.string().max(60).optional().catch(undefined),
  marca: z.string().max(60).optional().catch(undefined),
  tipo: z.enum(["SEDAN", "SUV", "PICKUP", "HATCHBACK", "COUPE", "VAN", "MINIVAN", "CONVERTIBLE", "OTHER"]).optional().catch(undefined),
  combustible: z.enum(["GASOLINE", "DIESEL", "HYBRID", "ELECTRIC", "LPG"]).optional().catch(undefined),
  transmision: z.enum(["AUTOMATIC", "MANUAL", "CVT"]).optional().catch(undefined),
  min: z.coerce.number().int().min(0).max(999_999_999).optional().catch(undefined),
  max: z.coerce.number().int().min(0).max(999_999_999).optional().catch(undefined),
  desde: z.coerce.number().int().min(1950).max(2100).optional().catch(undefined),
  orden: z.enum(["recientes", "precio-asc", "precio-desc", "anio-desc", "km-asc"]).optional().catch(undefined),
  pagina: z.coerce.number().int().min(1).max(500).optional().catch(undefined),
});
export type PublicFilters = z.infer<typeof publicFilterSchema>;

const ORDER: Record<string, Prisma.VehicleOrderByWithRelationInput[]> = {
  recientes: [{ featured: "desc" }, { createdAt: "desc" }],
  "precio-asc": [{ listPrice: "asc" }],
  "precio-desc": [{ listPrice: "desc" }],
  "anio-desc": [{ year: "desc" }],
  "km-asc": [{ mileage: "asc" }],
};

export async function searchPublicVehicles(f: PublicFilters, pageSize = 12) {
  const where: Prisma.VehicleWhereInput = {
    ...publicWhere,
    ...(f.marca && { brand: { name: { equals: f.marca, mode: "insensitive" } } }),
    ...(f.tipo && { bodyType: f.tipo }),
    ...(f.combustible && { fuel: f.combustible }),
    ...(f.transmision && { transmission: f.transmision }),
    ...(f.desde && { year: { gte: f.desde } }),
    ...((f.min !== undefined || f.max !== undefined) && { listPrice: { ...(f.min !== undefined && { gte: f.min }), ...(f.max !== undefined && { lte: f.max }) } }),
    ...(f.q && {
      OR: [
        { brand: { name: { contains: f.q, mode: "insensitive" } } },
        { model: { name: { contains: f.q, mode: "insensitive" } } },
        { version: { contains: f.q, mode: "insensitive" } },
      ],
    }),
  };
  const page = f.pagina ?? 1;
  const [total, rows] = await Promise.all([
    db.vehicle.count({ where }),
    db.vehicle.findMany({ where, select: cardSelect, orderBy: ORDER[f.orden ?? "recientes"], skip: (page - 1) * pageSize, take: pageSize }),
  ]);
  return { total, page, pageSize, items: rows.map(toCard) };
}

export async function featuredVehicles(take = 6) {
  const rows = await db.vehicle.findMany({ where: publicWhere, select: cardSelect, orderBy: [{ featured: "desc" }, { createdAt: "desc" }], take });
  return rows.map(toCard);
}

/** Facetas reales del inventario publicado (para filtros y portada). */
export async function inventoryFacets() {
  const [brands, types, agg] = await Promise.all([
    db.vehicle.groupBy({ by: ["brandId"], where: publicWhere, _count: { _all: true } }),
    db.vehicle.groupBy({ by: ["bodyType"], where: publicWhere, _count: { _all: true } }),
    db.vehicle.aggregate({ where: publicWhere, _count: { _all: true }, _min: { listPrice: true, year: true } }),
  ]);
  const names = await db.vehicleBrand.findMany({ where: { id: { in: brands.map((b) => b.brandId) } }, select: { id: true, name: true } });
  const nameOf = new Map(names.map((n) => [n.id, n.name]));
  return {
    total: agg._count._all,
    minPrice: agg._min.listPrice ? Number(agg._min.listPrice) : null,
    brands: brands.map((b) => ({ name: nameOf.get(b.brandId) ?? "", count: b._count._all })).filter((b) => b.name).sort((a, b) => a.name.localeCompare(b.name)),
    types: types.map((t) => ({ key: t.bodyType, count: t._count._all })).sort((a, b) => b.count - a.count),
  };
}

export async function publicVehicle(slug: string) {
  const v = await db.vehicle.findFirst({
    where: { ...publicWhere, slug },
    select: {
      ...cardSelect,
      engineCc: true, colorExt: true, colorInt: true, drivetrain: true, doors: true, description: true, videoUrl: true,
      branch: { select: { name: true, address: true, phone: true } },
      images: { select: { storageKey: true }, orderBy: [{ isCover: "desc" }, { sortOrder: "asc" }] },
    },
  });
  if (!v) return null;
  return {
    ...toCard({ ...v, images: v.images.slice(0, 1) }),
    images: v.images.map((i) => fileUrl(i.storageKey)),
    engineCc: v.engineCc, colorExt: v.colorExt, colorInt: v.colorInt, drivetrain: v.drivetrain, doors: v.doors,
    description: v.description, videoUrl: safeVideo(v.videoUrl), branchAddress: v.branch.address, branchPhone: v.branch.phone,
  };
}

/** Similares: mismo tipo de carrocería o marca, excluyendo el actual. */
export async function similarVehicles(id: string, bodyType: string, brand: string, take = 3) {
  const rows = await db.vehicle.findMany({
    where: { ...publicWhere, id: { not: id }, OR: [{ bodyType }, { brand: { name: brand } }] },
    select: cardSelect, orderBy: { createdAt: "desc" }, take,
  });
  return rows.map(toCard);
}

/** Solo se incrustan videos de YouTube o Vimeo; cualquier otro enlace se ignora. */
function safeVideo(url: string | null) {
  if (!url) return null;
  try {
    const u = new URL(url);
    if (/(^|\.)youtube\.com$/.test(u.hostname) && u.searchParams.get("v")) return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(u.searchParams.get("v")!)}`;
    if (u.hostname === "youtu.be") return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(u.pathname.slice(1))}`;
    if (/(^|\.)vimeo\.com$/.test(u.hostname) && /^\/\d+$/.test(u.pathname)) return `https://player.vimeo.com/video${u.pathname}`;
  } catch { /* enlace inválido */ }
  return null;
}

/** Datos de contacto editables en Administración → Configuración y Sucursales. */
export async function siteInfo() {
  const [company, branches] = await Promise.all([
    db.companySettings.findUnique({ where: { id: 1 }, select: { tradeName: true, phone: true, email: true, address: true } }),
    db.branch.findMany({ where: { active: true }, select: { id: true, name: true, address: true, phone: true }, orderBy: { createdAt: "asc" } }),
  ]);
  return { name: company?.tradeName ?? "CAREMO MOTORS", phone: company?.phone ?? null, email: company?.email ?? null, address: company?.address ?? null, branches };
}

/** Número para enlaces wa.me: solo dígitos; los números locales de 10 dígitos reciben el prefijo 1 (RD). */
export function whatsappNumber(phone: string | null | undefined) {
  const d = (phone ?? "").replace(/\D/g, "");
  if (d.length === 10) return `1${d}`;
  return d.length >= 11 ? d : null;
}

export async function publishedPosts(take = 20) {
  return db.blogPost.findMany({
    where: { published: true, publishedAt: { lte: new Date() } },
    select: { slug: true, title: true, excerpt: true, coverUrl: true, publishedAt: true },
    orderBy: { publishedAt: "desc" }, take,
  });
}

export async function publishedPost(slug: string) {
  return db.blogPost.findFirst({
    where: { slug, published: true, publishedAt: { lte: new Date() } },
    select: { slug: true, title: true, excerpt: true, body: true, coverUrl: true, publishedAt: true, author: { select: { name: true } } },
  });
}

/** El vehículo elegido en un formulario público debe estar publicado. */
export async function assertPublicVehicle(id: string) {
  const v = await db.vehicle.findFirst({ where: { ...publicWhere, id }, select: { id: true } });
  return v?.id ?? null;
}

export async function activeCampaignCode(code: string | undefined) {
  if (!code) return undefined;
  const c = await db.campaign.findFirst({ where: { code, status: "ACTIVE" }, select: { code: true } });
  return c?.code;
}

/**
 * Tasa referencial para estimados: la mediana de las tasas configuradas en las entidades activas.
 * Sin entidades configuradas se usa 14 % y la interfaz lo indica como supuesto.
 */
export async function financingReference() {
  const inst = await db.financialInstitution.findMany({ where: { active: true }, select: { name: true, defaultRate: true }, orderBy: { name: "asc" } });
  const rates = inst.map((i) => (i.defaultRate === null ? null : Number(i.defaultRate))).filter((r): r is number => r !== null && r > 0).sort((a, b) => a - b);
  const median = rates.length ? rates[Math.floor((rates.length - 1) / 2)] : null;
  return { rate: median ?? 14, configured: median !== null, institutions: inst.map((i) => i.name) };
}
