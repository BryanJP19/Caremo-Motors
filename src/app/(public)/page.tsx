import Link from "next/link";
import { publicPage } from "@/components/site/public-page";
import { featuredVehicles, inventoryFacets } from "@/server/modules/site/public";
import { VehicleCard } from "@/components/site/vehicle-card";
import { LeadForm } from "@/components/site/lead-form";
import { BODY_TYPE } from "@/lib/labels";
import { money, num } from "@/lib/format";

const PRICE_CAPS = [800_000, 1_200_000, 1_800_000, 2_500_000, 3_500_000];

async function Home() {
  const [facets, featured] = await Promise.all([inventoryFacets(), featuredVehicles(6)]);
  return (
    <>
      <section className="bg-ink text-white">
        <div className="mx-auto max-w-6xl px-5 pb-14 pt-12 md:pb-20 md:pt-16">
          <h1 className="wide max-w-3xl text-[38px] font-extrabold leading-[1.05] md:text-[56px]">Tu próximo vehículo, revisado y listo para rodar.</h1>
          <p className="mt-4 max-w-xl text-[16px] text-white/75">
            {facets.total > 0
              ? `${facets.total === 1 ? "1 vehículo disponible" : `${num(facets.total)} vehículos disponibles`} ahora${facets.minPrice ? `, desde ${money(facets.minPrice)}` : ""}. Financiamiento con entidades locales y recibimos tu vehículo como parte de pago.`
              : "Estamos preparando el inventario. Déjanos tus datos y te avisamos cuando llegue lo que buscas."}
          </p>

          <form action="/vehiculos" className="mt-8 grid gap-2 rounded-[var(--radius-panel)] bg-white p-2 text-text sm:grid-cols-[1fr_1fr_1fr_auto]">
            <label className="sr-only" htmlFor="h-marca">Marca</label>
            <select id="h-marca" name="marca" className="input h-11 border-0 bg-steel-50" defaultValue="">
              <option value="">Todas las marcas</option>
              {facets.brands.map((b) => <option key={b.name} value={b.name}>{b.name} ({b.count})</option>)}
            </select>
            <label className="sr-only" htmlFor="h-tipo">Tipo</label>
            <select id="h-tipo" name="tipo" className="input h-11 border-0 bg-steel-50" defaultValue="">
              <option value="">Todos los tipos</option>
              {facets.types.map((t) => <option key={t.key} value={t.key}>{BODY_TYPE[t.key] ?? t.key}</option>)}
            </select>
            <label className="sr-only" htmlFor="h-max">Precio máximo</label>
            <select id="h-max" name="max" className="input h-11 border-0 bg-steel-50" defaultValue="">
              <option value="">Cualquier precio</option>
              {PRICE_CAPS.map((p) => <option key={p} value={p}>Hasta {money(p)}</option>)}
            </select>
            <button className="btn btn-primary h-11 px-6 text-[15px]">Ver vehículos</button>
          </form>
        </div>
      </section>

      {featured.length > 0 && (
        <section className="mx-auto max-w-6xl px-5 py-14">
          <div className="mb-6 flex items-end justify-between gap-4">
            <h2 className="wide text-[26px] font-bold text-ink">Disponibles ahora</h2>
            <Link href="/vehiculos" className="text-[14px] font-semibold text-brand hover:underline">Ver todo el inventario</Link>
          </div>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {featured.map((v) => <VehicleCard key={v.id} v={v} />)}
          </div>
        </section>
      )}

      {facets.types.length > 1 && (
        <section className="border-y border-steel-200 bg-steel-50">
          <div className="mx-auto max-w-6xl px-5 py-10">
            <h2 className="mb-4 text-[15px] font-semibold text-ink">Buscar por tipo</h2>
            <div className="flex flex-wrap gap-2">
              {facets.types.map((t) => (
                <Link key={t.key} href={`/vehiculos?tipo=${t.key}`} className="rounded-full border border-steel-300 bg-white px-4 py-2 text-[14px] font-medium hover:border-brand hover:text-brand">
                  {BODY_TYPE[t.key] ?? t.key} <span className="text-muted">{t.count}</span>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      <section className="mx-auto grid max-w-6xl gap-10 px-5 py-14 md:grid-cols-2">
        <div>
          <h2 className="wide text-[26px] font-bold text-ink">Calcula tu cuota antes de venir</h2>
          <p className="mt-3 text-muted">Prueba distintos iniciales y plazos. Si te conviene, envía la precalificación y un asesor la gestiona con bancos y financieras.</p>
          <Link href="/financiamiento" className="btn btn-primary mt-5 h-11 px-5">Abrir el simulador</Link>
          <h2 className="wide mt-12 text-[26px] font-bold text-ink">¿Tienes un vehículo para entregar?</h2>
          <p className="mt-3 text-muted">Lo evaluamos y lo tomamos como parte del pago. Indícalo en el formulario y coordinamos la revisión.</p>
        </div>
        <div className="rounded-[var(--radius-panel)] border border-steel-200 p-5">
          <h2 className="mb-4 text-[18px] font-bold text-ink">Te ayudamos a elegir</h2>
          <LeadForm />
        </div>
      </section>
    </>
  );
}

export default publicPage(Home);
