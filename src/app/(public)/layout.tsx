import { Suspense, type ReactNode } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { Menu, Phone } from "lucide-react";
import { siteInfo, whatsappNumber } from "@/server/modules/site/public";
import { phone as fmtPhone } from "@/lib/format";
import { CampaignCapture } from "@/components/site/campaign";
import { Wordmark } from "@/components/site/wordmark";

const NAV = [
  { href: "/vehiculos", label: "Vehículos" },
  { href: "/financiamiento", label: "Financiamiento" },
  { href: "/servicios", label: "Servicios" },
  { href: "/nosotros", label: "Nosotros" },
  { href: "/blog", label: "Blog" },
  { href: "/contacto", label: "Contacto" },
];

async function HeaderContact() {
  await connection();
  const info = await siteInfo();
  if (!info.phone) return null;
  return (
    <a href={`tel:${info.phone.replace(/[^\d+]/g, "")}`} className="hidden items-center gap-1.5 text-[13px] font-semibold text-white/85 hover:text-white lg:inline-flex">
      <Phone className="size-3.5" aria-hidden /> {fmtPhone(info.phone)}
    </a>
  );
}

async function Footer() {
  await connection();
  const info = await siteInfo();
  const wa = whatsappNumber(info.phone);
  return (
    <footer className="bg-ink text-white/75">
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-12 md:grid-cols-[1.2fr_2fr]">
        <div className="space-y-3">
          <Wordmark />
          <p className="max-w-xs text-[13.5px]">Vehículos revisados, financiamiento con entidades locales y acompañamiento después de la compra.</p>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-[13.5px]">
            {info.phone && <a className="hover:text-white" href={`tel:${info.phone.replace(/[^\d+]/g, "")}`}>{fmtPhone(info.phone)}</a>}
            {wa && <a className="hover:text-white" href={`https://wa.me/${wa}`} target="_blank" rel="noopener noreferrer">WhatsApp</a>}
            {info.email && <a className="hover:text-white" href={`mailto:${info.email}`}>{info.email}</a>}
          </div>
        </div>
        <div className="grid gap-8 sm:grid-cols-2">
          <div>
            <h2 className="mb-3 text-[13px] font-semibold text-white">Sucursales</h2>
            <ul className="space-y-3 text-[13.5px]">
              {info.branches.map((b) => (
                <li key={b.id}>
                  <span className="font-semibold text-white">{b.name}</span>
                  {b.address && <span className="block">{b.address}</span>}
                  {b.phone && <span className="block">{fmtPhone(b.phone)}</span>}
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h2 className="mb-3 text-[13px] font-semibold text-white">Explorar</h2>
            <ul className="grid grid-cols-2 gap-y-1.5 text-[13.5px]">
              {NAV.map((n) => <li key={n.href}><Link className="hover:text-white" href={n.href}>{n.label}</Link></li>)}
              <li><Link className="hover:text-white" href="/login">Acceso de empleados</Link></li>
            </ul>
          </div>
        </div>
      </div>
      <div className="border-t border-white/10">
        <p className="mx-auto max-w-6xl px-5 py-4 text-[12px] text-white/50">
          © {info.name}. Precios en pesos dominicanos (RD$), sujetos a cambio sin previo aviso. Las cuotas mostradas son estimadas.
        </p>
      </div>
    </footer>
  );
}

export default function PublicLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-white text-[15px]">
      <a href="#contenido" className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded focus:bg-white focus:px-3 focus:py-2">Saltar al contenido</a>
      <header className="sticky top-0 z-40 bg-ink">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-5">
          <Link href="/" aria-label="CAREMO MOTORS, inicio"><Wordmark /></Link>
          <nav aria-label="Principal" className="ml-auto hidden items-center gap-5 md:flex">
            {NAV.map((n) => <Link key={n.href} href={n.href} className="text-[14px] font-medium text-white/80 hover:text-white">{n.label}</Link>)}
          </nav>
          <Suspense fallback={null}><HeaderContact /></Suspense>
          <details className="relative ml-auto md:hidden">
            <summary className="flex size-10 cursor-pointer list-none items-center justify-center rounded text-white [&::-webkit-details-marker]:hidden" aria-label="Abrir menú">
              <Menu className="size-5" aria-hidden />
            </summary>
            <nav aria-label="Principal (móvil)" className="absolute right-0 top-12 w-56 rounded-[var(--radius-panel)] bg-white p-2 shadow-lg ring-1 ring-steel-200">
              {NAV.map((n) => <Link key={n.href} href={n.href} className="block rounded px-3 py-2 font-medium hover:bg-steel-50">{n.label}</Link>)}
            </nav>
          </details>
        </div>
        {/* Franja de carrocería: el único acento rojo fijo del sitio. */}
        <div className="h-[3px] bg-signal" aria-hidden />
      </header>
      <CampaignCapture />
      <main id="contenido" className="flex-1">{children}</main>
      <Suspense fallback={<footer className="h-64 bg-ink" />}><Footer /></Suspense>
    </div>
  );
}
