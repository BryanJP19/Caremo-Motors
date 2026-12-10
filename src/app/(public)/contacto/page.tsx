import { publicPage } from "@/components/site/public-page";
import { siteInfo, whatsappNumber } from "@/server/modules/site/public";
import { LeadForm } from "@/components/site/lead-form";
import { phone as fmtPhone } from "@/lib/format";

export const metadata = { title: "Contacto", description: "Escríbenos o visítanos. Respondemos en horario laboral." };

const INTERESTS = ["INFO", "TEST_DRIVE", "FINANCING", "TRADE_IN", "SERVICE"];

async function Contact({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const i = Array.isArray(sp.interes) ? sp.interes[0] : sp.interes;
  const info = await siteInfo();
  const wa = whatsappNumber(info.phone);
  return (
    <div className="mx-auto grid max-w-6xl gap-10 px-5 py-10 lg:grid-cols-[1fr_1.3fr]">
      <div>
        <h1 className="wide text-[32px] font-extrabold text-ink">Contacto</h1>
        <p className="mt-3 text-muted">Cuéntanos qué buscas. Un asesor te responde por el medio que prefieras.</p>
        <dl className="mt-8 space-y-4">
          {info.phone && <div><dt className="text-[13px] text-muted">Teléfono</dt><dd><a className="text-[17px] font-semibold text-ink hover:text-brand" href={`tel:${info.phone.replace(/[^\d+]/g, "")}`}>{fmtPhone(info.phone)}</a></dd></div>}
          {wa && <div><dt className="text-[13px] text-muted">WhatsApp</dt><dd><a className="text-[17px] font-semibold text-ink hover:text-brand" href={`https://wa.me/${wa}`} target="_blank" rel="noopener noreferrer">Escribir por WhatsApp</a></dd></div>}
          {info.email && <div><dt className="text-[13px] text-muted">Correo</dt><dd><a className="text-[17px] font-semibold text-ink hover:text-brand" href={`mailto:${info.email}`}>{info.email}</a></dd></div>}
          {info.branches.map((b) => (
            <div key={b.id}><dt className="text-[13px] text-muted">{b.name}</dt><dd>{b.address ?? "Dirección por confirmar"}{b.phone ? ` · ${fmtPhone(b.phone)}` : ""}</dd></div>
          ))}
        </dl>
      </div>
      <div className="rounded-[var(--radius-panel)] border border-steel-200 p-5">
        <LeadForm defaultInterest={i && INTERESTS.includes(i) ? i : "INFO"} />
      </div>
    </div>
  );
}

export default publicPage(Contact);
