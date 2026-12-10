import Link from "next/link";
import { erpPage } from "@/components/ui/page";
import { requirePage } from "@/server/auth/next";
import { can } from "@/server/rbac/guard";
import { getPost } from "@/server/modules/site/blog";
import { Badge, PageHeader, Panel } from "@/components/ui/kit";
import { ActionButton, ActionForm, SubmitButton } from "@/components/ui/form";
import { dateTime } from "@/lib/format";
import { PostFields } from "../post-fields";
import { publishPostAction, updatePostAction } from "../actions";

export const metadata = { title: "Artículo" };

async function PostAdmin({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requirePage("marketing.read");
  const p = await getPost(ctx, (await params).id);
  const manage = can(ctx, "marketing.manage");
  return (
    <>
      <PageHeader title={p.title} back={{ href: "/app/marketing/blog", label: "Blog" }}
        description={<span className="inline-flex items-center gap-2"><Badge tone={p.published ? "green" : "neutral"}>{p.published ? "Publicado" : "Borrador"}</Badge>Actualizado {dateTime(p.updatedAt)}</span>}
        actions={<>
          {p.published && <Link href={`/blog/${p.slug}`} target="_blank" className="btn btn-secondary">Ver en la web</Link>}
          {manage && (p.published
            ? <ActionButton action={publishPostAction} fields={{ id: p.id, published: "0" }} confirm="¿Retirar el artículo de la web?">Retirar de la web</ActionButton>
            : <ActionButton action={publishPostAction} fields={{ id: p.id, published: "1" }} variant="primary">Publicar</ActionButton>)}
        </>} />
      <Panel title="Contenido" className="max-w-3xl">
        {manage ? (
          <ActionForm action={updatePostAction} className="grid gap-3">
            <input type="hidden" name="id" value={p.id} />
            <PostFields v={p} />
            <SubmitButton>Guardar cambios</SubmitButton>
          </ActionForm>
        ) : <p className="whitespace-pre-line">{p.body}</p>}
      </Panel>
    </>
  );
}

export default erpPage(PostAdmin);
