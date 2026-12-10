import { publicPage } from "@/components/site/public-page";
import { financingReference, publicVehicle } from "@/server/modules/site/public";
import { FinancingForm } from "@/components/site/financing-form";

export const metadata = { title: "Financiamiento", description: "Simula tu cuota y solicita la precalificación para financiar tu vehículo." };

type SP = Promise<Record<string, string | string[] | undefined>>;

async function Financing({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const first = (k: string) => (Array.isArray(sp[k]) ? sp[k][0] : sp[k]);
  const slug = first("vehiculo");
  const vehicle = slug && /^[a-z0-9-]{1,120}$/.test(slug) ? await publicVehicle(slug) : null;
  const p = vehicle?.price || Number(first("precio"));
  const price = Number.isFinite(p) && p >= 100_000 && p <= 50_000_000 ? Math.round(p) : 1_500_000;
  const ref = await financingReference();
  return (
    <div className="mx-auto max-w-6xl px-5 py-10">
      <div className="grid gap-10 lg:grid-cols-[1fr_1.5fr]">
        <div>
          <h1 className="wide text-[32px] font-extrabold leading-tight text-ink">Financia tu vehículo</h1>
          <p className="mt-3 text-muted">Simula distintos escenarios y envíanos la solicitud. Gestionamos la propuesta con bancos, cooperativas y financieras, y te explicamos las condiciones antes de firmar.</p>
          <h2 className="mt-8 text-[16px] font-bold text-ink">Qué suele pedir la entidad</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-[14.5px] text-text/90">
            <li>Cédula de identidad vigente.</li>
            <li>Constancia de ingresos o estados de cuenta recientes.</li>
            <li>Inicial disponible, normalmente entre 20 % y 40 % del precio.</li>
          </ul>
          <p className="mt-2 text-[13px] text-muted">Cada entidad define sus requisitos; el asesor te confirma los de tu caso.</p>
          {ref.institutions.length > 0 && (
            <>
              <h2 className="mt-8 text-[16px] font-bold text-ink">Entidades con las que trabajamos</h2>
              <p className="mt-2 text-[14.5px] text-text/90">{ref.institutions.join(", ")}.</p>
            </>
          )}
          <p className="mt-8 text-[13px] text-muted">
            {ref.configured
              ? `La tasa inicial del simulador (${ref.rate} % anual) es una referencia de las entidades con las que trabajamos.`
              : `La tasa inicial del simulador (${ref.rate} % anual) es un supuesto; cámbiala para comparar.`}{" "}
            La aprobación, la tasa final, los seguros y los cargos los decide la entidad financiera.
          </p>
        </div>
        <FinancingForm price={price} rate={ref.rate} vehicle={vehicle ? { id: vehicle.id, label: `${vehicle.title} ${vehicle.year}` } : undefined} />
      </div>
    </div>
  );
}

export default publicPage(Financing);
