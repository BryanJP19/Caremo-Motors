import Link from "next/link";
import { publicPage } from "@/components/site/public-page";
import { siteInfo } from "@/server/modules/site/public";
import { phone as fmtPhone } from "@/lib/format";

export const metadata = { title: "Nosotros", description: "Quiénes somos y dónde encontrarnos." };

const PRINCIPLES = [
  ["Precio publicado", "El precio que ves en la web es el que conversamos en la sucursal."],
  ["Vehículos revisados", "Cada unidad pasa por inspección y preparación antes de publicarse."],
  ["Acompañamiento", "Te ayudamos con el financiamiento, el traspaso y la entrega."],
];

async function About() {
  const info = await siteInfo();
  return (
    <div className="mx-auto max-w-6xl px-5 py-10">
      <h1 className="wide text-[32px] font-extrabold text-ink">Nosotros</h1>
      <p className="mt-3 max-w-2xl text-[16px] text-text/90">
        {info.name} es un dealer de vehículos en República Dominicana. Vendemos vehículos nuevos y usados, gestionamos su financiamiento y recibimos tu vehículo actual como parte de pago.
      </p>
      <div className="mt-10 grid gap-6 md:grid-cols-3">
        {PRINCIPLES.map(([t, b]) => (
          <div key={t} className="border-t-2 border-ink pt-4">
            <h2 className="text-[17px] font-bold text-ink">{t}</h2>
            <p className="mt-1 text-text/90">{b}</p>
          </div>
        ))}
      </div>
      {info.branches.length > 0 && (
        <section className="mt-14">
          <h2 className="wide mb-4 text-[22px] font-bold text-ink">{info.branches.length === 1 ? "Dónde encontrarnos" : "Nuestras sucursales"}</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {info.branches.map((b) => (
              <div key={b.id} className="rounded-[var(--radius-panel)] border border-steel-200 p-4">
                <h3 className="font-bold text-ink">{b.name}</h3>
                {b.address && <p className="mt-1 text-text/90">{b.address}</p>}
                {b.phone && <a className="mt-1 block font-semibold text-brand" href={`tel:${b.phone.replace(/[^\d+]/g, "")}`}>{fmtPhone(b.phone)}</a>}
              </div>
            ))}
          </div>
        </section>
      )}
      <Link href="/contacto" className="btn btn-primary mt-10 h-11 px-5">Escríbenos</Link>
    </div>
  );
}

export default publicPage(About);
