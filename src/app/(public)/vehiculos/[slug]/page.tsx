import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { connection } from "next/server";
import { MessageCircle, Phone } from "lucide-react";
import { publicPage } from "@/components/site/public-page";
import { financingReference, publicVehicle, siteInfo, similarVehicles, whatsappNumber } from "@/server/modules/site/public";
import { Gallery } from "@/components/site/gallery";
import { LeadForm } from "@/components/site/lead-form";
import { VehicleCard } from "@/components/site/vehicle-card";
import { amortize } from "@/lib/amortization";
import { money, num, phone as fmtPhone } from "@/lib/format";
import { BODY_TYPE, CONDITION, DRIVETRAIN, FUEL, TRANSMISSION } from "@/lib/labels";

type Params = Promise<{ slug: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  await connection();
  const { slug } = await params;
  const v = await publicVehicle(slug);
  if (!v) return { title: "Vehículo no disponible" };
  return {
    title: `${v.title} ${v.year}`,
    description: `${v.title} ${v.year}${v.version ? ` ${v.version}` : ""}, ${num(v.mileage)} km, ${money(v.price)}.`,
    openGraph: v.image ? { images: [v.image] } : undefined,
  };
}

async function VehicleDetail({ params }: { params: Params }) {
  const { slug } = await params;
  const v = await publicVehicle(slug);
  if (!v) notFound();
  const [similar, info, ref] = await Promise.all([similarVehicles(v.id, v.bodyType, v.brand), siteInfo(), financingReference()]);
  const down = Math.round(v.price * 0.3);
  const estimate = v.price > 0 ? amortize(v.price - down, ref.rate, 60) : null;
  const contactPhone = v.branchPhone ?? info.phone;
  const wa = whatsappNumber(contactPhone);
  const waText = encodeURIComponent(`Hola, me interesa el ${v.title} ${v.year} (${money(v.price)}) que vi en la web.`);
  const specs: [string, string | null][] = [
    ["Año", String(v.year)], ["Kilometraje", `${num(v.mileage)} km`], ["Condición", CONDITION[v.condition] ?? v.condition],
    ["Carrocería", BODY_TYPE[v.bodyType] ?? v.bodyType], ["Transmisión", TRANSMISSION[v.transmission] ?? v.transmission],
    ["Combustible", FUEL[v.fuel] ?? v.fuel], ["Motor", v.engineCc ? `${num(v.engineCc)} cc` : null],
    ["Tracción", v.drivetrain ? DRIVETRAIN[v.drivetrain] ?? v.drivetrain : null], ["Puertas", v.doors ? String(v.doors) : null],
    ["Color exterior", v.colorExt], ["Color interior", v.colorInt], ["Sucursal", v.branch],
  ];

  return (
    <div className="mx-auto max-w-6xl px-5 py-8">
      <nav aria-label="Ruta" className="mb-4 text-[13px] text-muted"><Link href="/vehiculos" className="hover:text-brand">Vehículos</Link> / {v.title}</nav>
      <div className="grid gap-8 lg:grid-cols-[1.4fr_1fr]">
        <div>
          <Gallery images={v.images} alt={`${v.title} ${v.year}`} />
          {v.description && (
            <section className="mt-8">
              <h2 className="mb-2 text-[18px] font-bold text-ink">Descripción</h2>
              <p className="whitespace-pre-line text-text/90">{v.description}</p>
            </section>
          )}
          <section className="mt-8">
            <h2 className="mb-3 text-[18px] font-bold text-ink">Ficha técnica</h2>
            <dl className="grid grid-cols-2 gap-x-6 sm:grid-cols-3">
              {specs.filter(([, val]) => val).map(([k, val]) => (
                <div key={k} className="border-b border-steel-200 py-2.5"><dt className="text-[12.5px] text-muted">{k}</dt><dd className="font-semibold">{val}</dd></div>
              ))}
            </dl>
          </section>
          {v.videoUrl && (
            <section className="mt-8">
              <h2 className="mb-3 text-[18px] font-bold text-ink">Video</h2>
              <iframe src={v.videoUrl} title={`Video del ${v.title}`} className="aspect-video w-full rounded-[var(--radius-panel)]" allow="encrypted-media; picture-in-picture" allowFullScreen loading="lazy" sandbox="allow-scripts allow-same-origin allow-presentation" />
            </section>
          )}
        </div>

        <aside className="space-y-5 lg:sticky lg:top-24 lg:self-start">
          <div className="rounded-[var(--radius-panel)] border border-steel-200 p-5">
            <p className="text-[13px] text-muted">{v.year}{v.version ? ` · ${v.version}` : ""}</p>
            <h1 className="wide text-[28px] font-extrabold leading-tight text-ink">{v.title}</h1>
            {v.status !== "AVAILABLE" && <p className="mt-2 inline-block rounded-[4px] bg-warn-50 px-2 py-0.5 text-[12.5px] font-semibold text-warn">{v.status === "RESERVED" ? "Reservado: puedes dejar tus datos por si se libera" : "En negociación"}</p>}
            <p className="figure mt-3 text-[32px] font-bold text-ink">{v.price > 0 ? money(v.price) : "Precio a consultar"}</p>
            {estimate && (
              <p className="mt-1 text-[13.5px] text-muted">
                Cuota estimada <span className="figure font-semibold text-ink">{money(estimate.monthlyPayment)}</span>/mes con 30 % de inicial a 60 meses ({ref.rate} % anual{ref.configured ? "" : ", tasa supuesta"}).{" "}
                <Link href={`/financiamiento?vehiculo=${v.slug}`} className="font-semibold text-brand hover:underline">Ajustar</Link>
              </p>
            )}
            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              {wa && <a className="btn btn-primary h-11" href={`https://wa.me/${wa}?text=${waText}`} target="_blank" rel="noopener noreferrer"><MessageCircle className="size-4" aria-hidden /> WhatsApp</a>}
              {contactPhone && <a className="btn btn-secondary h-11" href={`tel:${contactPhone.replace(/[^\d+]/g, "")}`}><Phone className="size-4" aria-hidden /> {fmtPhone(contactPhone)}</a>}
            </div>
            {v.branchAddress && <p className="mt-3 text-[13px] text-muted">Disponible en {v.branch}: {v.branchAddress}</p>}
          </div>
          <div className="rounded-[var(--radius-panel)] border border-steel-200 p-5">
            <h2 className="mb-3 text-[17px] font-bold text-ink">Me interesa este vehículo</h2>
            <LeadForm vehicleId={v.id} submitLabel="Quiero que me contacten" />
          </div>
        </aside>
      </div>

      {similar.length > 0 && (
        <section className="mt-14">
          <h2 className="wide mb-5 text-[22px] font-bold text-ink">También te puede interesar</h2>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{similar.map((s) => <VehicleCard key={s.id} v={s} />)}</div>
        </section>
      )}
    </div>
  );
}

export default publicPage(VehicleDetail);
