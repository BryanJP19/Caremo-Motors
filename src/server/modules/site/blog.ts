import "server-only";
import { z } from "zod";
import { db } from "../../db";
import { audit } from "../../audit";
import { assertCan, type Ctx } from "../../rbac/guard";
import { conflict, notFound } from "../../errors";

export const blogSchema = z.object({
  title: z.string().min(4, "Mínimo 4 caracteres.").max(160),
  slug: z.string().max(120).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Solo minúsculas, números y guiones.").optional(),
  excerpt: z.string().max(300).optional(),
  body: z.string().min(20, "Escribe al menos un párrafo.").max(40_000),
  // Solo imágenes por https: evita contenido mixto y esquemas como javascript:.
  coverUrl: z.url({ protocol: /^https$/, error: "Usa un enlace https a una imagen." }).max(500).optional(),
});

export function slugify(s: string) {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 100);
}

export async function listPosts(ctx: Ctx) {
  assertCan(ctx, "marketing.read");
  return db.blogPost.findMany({
    select: { id: true, slug: true, title: true, published: true, publishedAt: true, updatedAt: true, author: { select: { name: true } } },
    orderBy: { updatedAt: "desc" },
  });
}

export async function getPost(ctx: Ctx, id: string) {
  assertCan(ctx, "marketing.read");
  const p = await db.blogPost.findUnique({ where: { id } });
  if (!p) throw notFound("Artículo");
  return p;
}

export async function savePost(ctx: Ctx, input: z.infer<typeof blogSchema>, id?: string) {
  assertCan(ctx, "marketing.manage");
  const slug = input.slug || slugify(input.title);
  if (!slug) throw conflict("El título necesita letras o números para generar el enlace.");
  const taken = await db.blogPost.findFirst({ where: { slug, ...(id && { id: { not: id } }) }, select: { id: true } });
  if (taken) throw conflict("Ya existe un artículo con ese enlace. Cambia el enlace o el título.");
  const data = { title: input.title, slug, excerpt: input.excerpt ?? null, body: input.body, coverUrl: input.coverUrl ?? null };
  const p = await db.$transaction(async (tx) => {
    const before = id ? await tx.blogPost.findUnique({ where: { id } }) : null;
    if (id && !before) throw notFound("Artículo");
    const saved = id ? await tx.blogPost.update({ where: { id }, data }) : await tx.blogPost.create({ data: { ...data, authorId: ctx.userId } });
    await audit(tx, ctx, { action: id ? "update" : "create", entity: "blog_post", entityId: saved.id, summary: saved.title, before: before ?? undefined, after: saved });
    return saved;
  });
  return p;
}

/** Publicar o retirar. No hay borrado físico: un artículo retirado deja de mostrarse. */
export async function setPostPublished(ctx: Ctx, id: string, published: boolean) {
  assertCan(ctx, "marketing.manage");
  return db.$transaction(async (tx) => {
    const p = await tx.blogPost.findUnique({ where: { id } });
    if (!p) throw notFound("Artículo");
    const saved = await tx.blogPost.update({ where: { id }, data: { published, publishedAt: published ? p.publishedAt ?? new Date() : p.publishedAt } });
    await audit(tx, ctx, { action: published ? "publish" : "unpublish", entity: "blog_post", entityId: id, summary: p.title });
    return saved;
  });
}
