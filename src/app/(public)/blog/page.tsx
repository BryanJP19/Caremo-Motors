import Link from "next/link";
import { publicPage } from "@/components/site/public-page";
import { publishedPosts } from "@/server/modules/site/public";
import { date } from "@/lib/format";

export const metadata = { title: "Blog", description: "Guías para comprar, financiar y cuidar tu vehículo." };

async function Blog() {
  const posts = await publishedPosts();
  return (
    <div className="mx-auto max-w-4xl px-5 py-10">
      <h1 className="wide text-[32px] font-extrabold text-ink">Blog</h1>
      <p className="mt-2 text-muted">Guías para comprar, financiar y cuidar tu vehículo.</p>
      {posts.length === 0 ? (
        <div className="mt-8 rounded-[var(--radius-panel)] border border-dashed border-steel-300 p-10 text-center">
          <h2 className="text-[17px] font-semibold text-ink">Pronto publicaremos los primeros artículos</h2>
          <p className="mt-1 text-muted">Mientras tanto, mira el inventario o escríbenos con tu pregunta.</p>
          <div className="mt-4 flex justify-center gap-2">
            <Link href="/vehiculos" className="btn btn-secondary">Ver vehículos</Link>
            <Link href="/contacto" className="btn btn-primary">Hacer una pregunta</Link>
          </div>
        </div>
      ) : (
        <ul className="mt-8 divide-y divide-steel-200 border-y border-steel-200">
          {posts.map((p) => (
            <li key={p.slug}>
              <Link href={`/blog/${p.slug}`} className="group grid gap-4 py-6 sm:grid-cols-[200px_1fr]">
                {p.coverUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element -- portada externa configurada en el ERP
                  <img src={p.coverUrl} alt="" className="aspect-[16/10] w-full rounded-[var(--radius-ctl)] object-cover" loading="lazy" referrerPolicy="no-referrer" />
                ) : <div className="hidden sm:block" />}
                <div>
                  <p className="text-[13px] text-muted">{date(p.publishedAt)}</p>
                  <h2 className="text-[20px] font-bold text-ink group-hover:text-brand">{p.title}</h2>
                  {p.excerpt && <p className="mt-1 text-text/90">{p.excerpt}</p>}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default publicPage(Blog);
