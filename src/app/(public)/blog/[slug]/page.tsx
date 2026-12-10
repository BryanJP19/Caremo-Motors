import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { connection } from "next/server";
import { publicPage } from "@/components/site/public-page";
import { publishedPost } from "@/server/modules/site/public";
import { date } from "@/lib/format";

type Params = Promise<{ slug: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  await connection();
  const p = await publishedPost((await params).slug);
  return p ? { title: p.title, description: p.excerpt ?? undefined } : { title: "Artículo no disponible" };
}

/**
 * El cuerpo se guarda como texto plano: párrafos separados por una línea en blanco
 * y subtítulos con "## ". Se renderiza como texto, nunca como HTML.
 */
function Body({ text }: { text: string }) {
  return (
    <div className="space-y-4 text-[16px] leading-relaxed text-text/90">
      {text.split(/\n\s*\n/).map((block, i) =>
        block.startsWith("## ")
          ? <h2 key={i} className="pt-2 text-[21px] font-bold text-ink">{block.slice(3).trim()}</h2>
          : <p key={i} className="whitespace-pre-line">{block.trim()}</p>,
      )}
    </div>
  );
}

async function Post({ params }: { params: Params }) {
  const p = await publishedPost((await params).slug);
  if (!p) notFound();
  return (
    <article className="mx-auto max-w-2xl px-5 py-10">
      <Link href="/blog" className="text-[13px] text-muted hover:text-brand">Blog</Link>
      <h1 className="wide mt-2 text-[34px] font-extrabold leading-tight text-ink">{p.title}</h1>
      <p className="mt-2 text-[13.5px] text-muted">{date(p.publishedAt)}{p.author ? ` · ${p.author.name}` : ""}</p>
      {p.coverUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={p.coverUrl} alt="" className="mt-6 aspect-[16/9] w-full rounded-[var(--radius-panel)] object-cover" referrerPolicy="no-referrer" />
      )}
      <div className="mt-8"><Body text={p.body} /></div>
      <div className="mt-12 border-t border-steel-200 pt-6">
        <Link href="/vehiculos" className="btn btn-primary">Ver vehículos disponibles</Link>
      </div>
    </article>
  );
}

export default publicPage(Post);
