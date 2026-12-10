import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { db } from "@/server/db";
import { PUBLIC_STATUSES } from "@/server/modules/inventory/vehicles";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection();
  const base = (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
  const [vehicles, posts] = await Promise.all([
    db.vehicle.findMany({ where: { published: true, status: { in: PUBLIC_STATUSES } }, select: { slug: true, updatedAt: true } }),
    db.blogPost.findMany({ where: { published: true, publishedAt: { lte: new Date() } }, select: { slug: true, updatedAt: true } }),
  ]);
  const pages = ["", "/vehiculos", "/financiamiento", "/servicios", "/nosotros", "/contacto", "/blog"].map((p) => ({ url: `${base}${p}` }));
  return [
    ...pages,
    ...vehicles.map((v) => ({ url: `${base}/vehiculos/${v.slug}`, lastModified: v.updatedAt })),
    ...posts.map((p) => ({ url: `${base}/blog/${p.slug}`, lastModified: p.updatedAt })),
  ];
}
