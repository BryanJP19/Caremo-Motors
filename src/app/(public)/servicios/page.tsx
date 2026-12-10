import Link from "next/link";
import { LeadForm } from "@/components/site/lead-form";

export const metadata = { title: "Servicios", description: "Venta de vehículos, financiamiento, recepción como parte de pago y preparación antes de la entrega." };

const SERVICES = [
  {
    title: "Venta de vehículos",
    body: "Vehículos nuevos y usados con precio publicado. Cada unidad pasa por inspección y preparación antes de salir a la venta.",
    href: "/vehiculos", cta: "Ver inventario",
  },
  {
    title: "Financiamiento",
    body: "Te ayudamos a comparar opciones con bancos, cooperativas y financieras, y gestionamos la solicitud por ti.",
    href: "/financiamiento", cta: "Simular cuota",
  },
  {
    title: "Tu vehículo como parte de pago",
    body: "Evaluamos tu vehículo actual y descontamos su valor del precio del que te llevas.",
    interest: "TRADE_IN", cta: "Solicitar evaluación",
  },
  {
    title: "Prueba de manejo",
    body: "Agenda una visita y conduce el vehículo antes de decidir. Coordinamos el día y la sucursal contigo.",
    interest: "TEST_DRIVE", cta: "Agendar prueba",
  },
  {
    title: "Documentación y traspaso",
    body: "Acompañamos el proceso de traspaso y la entrega de documentos para que salgas con todo en regla.",
    interest: "INFO", cta: "Hacer una consulta",
  },
];

export default function ServicesPage() {
  return (
    <div className="mx-auto max-w-6xl px-5 py-10">
      <h1 className="wide text-[32px] font-extrabold text-ink">Servicios</h1>
      <p className="mt-2 max-w-2xl text-muted">Todo lo que necesitas para cambiar de vehículo, en un mismo lugar.</p>
      <div className="mt-8 divide-y divide-steel-200 border-y border-steel-200">
        {SERVICES.map((s) => (
          <section key={s.title} className="grid gap-3 py-6 md:grid-cols-[1fr_2fr_auto] md:items-center">
            <h2 className="text-[18px] font-bold text-ink">{s.title}</h2>
            <p className="text-text/90">{s.body}</p>
            <Link href={s.href ?? `/contacto?interes=${s.interest}`} className="btn btn-secondary justify-self-start">{s.cta}</Link>
          </section>
        ))}
      </div>
      <section className="mt-12 max-w-2xl rounded-[var(--radius-panel)] border border-steel-200 p-5">
        <h2 className="mb-4 text-[18px] font-bold text-ink">¿Tienes una consulta?</h2>
        <LeadForm />
      </section>
    </div>
  );
}
