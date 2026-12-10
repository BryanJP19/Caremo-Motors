import Link from "next/link";
import { erpPage } from "@/components/ui/page";
import { requirePage } from "@/server/auth/next";
import { can } from "@/server/rbac/guard";
import { listPosts } from "@/server/modules/site/blog";
import { Badge, Empty, PageHeader, Panel } from "@/components/ui/kit";
import { ActionForm, SubmitButton } from "@/components/ui/form";
import { date } from "@/lib/format";
import { PostFields } from "./post-fields";
import { createPostAction } from "./actions";

export const metadata = { title: "Blog" };

async function BlogAdmin() {
  const ctx = await requirePage("marketing.read");
  const posts = await listPosts(ctx);
  const manage = can(ctx, "marketing.manage");
  return (
    <>
      <PageHeader title="Blog del sitio web" back={{ href: "/app/marketing", label: "Marketing" }}
        description="Los artículos publicados aparecen en /blog. Un artículo retirado deja de mostrarse pero se conserva."
        actions={<Link href="/blog" target="_blank" className="btn btn-secondary">Ver el blog</Link>} />
      <div className="grid gap-5 xl:grid-cols-[1fr_440px]">
        <div>
          {posts.length === 0 ? <Empty title="Aún no hay artículos">Escribe guías útiles para tus clientes: cómo financiar, qué revisar antes de comprar, cuidados del vehículo.</Empty> : (
            <div className="panel overflow-x-auto"><table className="table">
              <thead><tr><th>Título</th><th>Estado</th><th>Publicado</th><th>Autor</th><th>Actualizado</th></tr></thead>
              <tbody>{posts.map((p) => (
                <tr key={p.id}>
                  <td><Link className="link font-semibold" href={`/app/marketing/blog/${p.id}`}>{p.title}</Link><div className="text-[12px] text-muted">/blog/{p.slug}</div></td>
                  <td><Badge tone={p.published ? "green" : "neutral"}>{p.published ? "Publicado" : "Borrador"}</Badge></td>
                  <td>{p.publishedAt ? date(p.publishedAt) : "—"}</td>
                  <td>{p.author?.name ?? "—"}</td>
                  <td>{date(p.updatedAt)}</td>
                </tr>
              ))}</tbody>
            </table></div>
          )}
        </div>
        {manage && (
          <Panel title="Nuevo artículo" className="self-start">
            <ActionForm action={createPostAction} className="grid gap-3">
              <PostFields />
              <SubmitButton>Crear borrador</SubmitButton>
            </ActionForm>
          </Panel>
        )}
      </div>
    </>
  );
}

export default erpPage(BlogAdmin);
