import Link from "next/link";
import { publicPage } from "@/components/site/public-page";
import { inventoryFacets, publicFilterSchema, searchPublicVehicles } from "@/server/modules/site/public";
import { VehicleCard } from "@/components/site/vehicle-card";
import { BODY_TYPE, FUEL, TRANSMISSION } from "@/lib/labels";
import { num } from "@/lib/format";

export const metadata = { title: "Vehículos disponibles", description: "Inventario actualizado de vehículos en venta, con precio y financiamiento." };

type SP = Promise<Record<string, string | string[] | undefined>>;

async function Vehicles({ searchParams }: { searchParams: SP }) {
  const raw = await searchParams;
  const f = publicFilterSchema.parse(Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v || undefined])));
  const [facets, res] = await Promise.all([inventoryFacets(), searchPublicVehicles(f)]);
  const pages = Math.ceil(res.total / res.pageSize);
  const qs = (p: number) => {
    const u = new URLSearchParams(Object.entries(f).filter(([k, v]) => v !== undefined && k !== "pagina").map(([k, v]) => [k, String(v)]));
    if (p > 1) u.set("pagina", String(p));
    return `/vehiculos${u.size ? `?${u}` : ""}`;
  };
  const years = Array.from({ length: 12 }, (_, i) => new Date().getFullYear() - i);
  const active = Object.entries(f).some(([k, v]) => v !== undefined && k !== "pagina" && k !== "orden");

  return (
    <div className="mx-auto max-w-6xl px-5 py-10">
      <h1 className="wide text-[32px] font-extrabold text-ink">Vehículos disponibles</h1>
      <p className="mt-1 text-muted">{res.total === 1 ? "1 vehículo" : `${num(res.total)} vehículos`}{active ? " con estos filtros" : res.total === 1 ? " publicado" : " publicados"}.</p>

      <div className="mt-6 grid gap-8 lg:grid-cols-[250px_1fr]">
        <form action="/vehiculos" className="space-y-3 self-start rounded-[var(--radius-panel)] border border-steel-200 p-4" aria-label="Filtros">
          <label className="block"><span className="label">Buscar</span><input name="q" defaultValue={f.q} className="input" placeholder="Marca, modelo o versión" /></label>
          <label className="block"><span className="label">Marca</span>
            <select name="marca" className="input" defaultValue={f.marca ?? ""}>
              <option value="">Todas</option>
              {facets.brands.map((b) => <option key={b.name} value={b.name}>{b.name} ({b.count})</option>)}
            </select>
          </label>
          <label className="block"><span className="label">Tipo</span>
            <select name="tipo" className="input" defaultValue={f.tipo ?? ""}>
              <option value="">Todos</option>
              {Object.entries(BODY_TYPE).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label><span className="label">Precio desde</span><input name="min" type="number" min="0" step="50000" inputMode="numeric" defaultValue={f.min} className="input" /></label>
            <label><span className="label">Hasta</span><input name="max" type="number" min="0" step="50000" inputMode="numeric" defaultValue={f.max} className="input" /></label>
          </div>
          <label className="block"><span className="label">Año desde</span>
            <select name="desde" className="input" defaultValue={f.desde ?? ""}>
              <option value="">Cualquiera</option>
              {years.map((y) => <option key={y} value={y}>{y}</option>)}
            </select>
          </label>
          <label className="block"><span className="label">Combustible</span>
            <select name="combustible" className="input" defaultValue={f.combustible ?? ""}>
              <option value="">Cualquiera</option>
              {Object.entries(FUEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </label>
          <label className="block"><span className="label">Transmisión</span>
            <select name="transmision" className="input" defaultValue={f.transmision ?? ""}>
              <option value="">Cualquiera</option>
              {Object.entries(TRANSMISSION).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </label>
          <label className="block"><span className="label">Ordenar por</span>
            <select name="orden" className="input" defaultValue={f.orden ?? "recientes"}>
              <option value="recientes">Más recientes</option>
              <option value="precio-asc">Menor precio</option>
              <option value="precio-desc">Mayor precio</option>
              <option value="anio-desc">Más nuevos</option>
              <option value="km-asc">Menos kilometraje</option>
            </select>
          </label>
          <button className="btn btn-primary w-full">Aplicar filtros</button>
          {active && <Link href="/vehiculos" className="btn btn-ghost w-full">Quitar filtros</Link>}
        </form>

        <div>
          {res.items.length === 0 ? (
            <div className="rounded-[var(--radius-panel)] border border-dashed border-steel-300 p-10 text-center">
              <h2 className="text-[17px] font-semibold text-ink">No hay vehículos con estos filtros</h2>
              <p className="mt-1 text-muted">Amplía el rango de precio o cuéntanos qué buscas y te avisamos cuando llegue.</p>
              <div className="mt-4 flex justify-center gap-2">
                {active && <Link href="/vehiculos" className="btn btn-secondary">Ver todo</Link>}
                <Link href="/contacto" className="btn btn-primary">Avísame cuando llegue</Link>
              </div>
            </div>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {res.items.map((v) => <VehicleCard key={v.id} v={v} />)}
            </div>
          )}
          {pages > 1 && (
            <nav aria-label="Páginas" className="mt-8 flex items-center justify-center gap-2">
              {res.page > 1 && <Link className="btn btn-secondary" href={qs(res.page - 1)}>Anterior</Link>}
              <span className="text-[13.5px] text-muted">Página {res.page} de {pages}</span>
              {res.page < pages && <Link className="btn btn-secondary" href={qs(res.page + 1)}>Siguiente</Link>}
            </nav>
          )}
        </div>
      </div>
    </div>
  );
}

export default publicPage(Vehicles);
