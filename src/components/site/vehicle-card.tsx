import Link from "next/link";
import { Car } from "lucide-react";
import type { PublicCard } from "@/server/modules/site/public";
import { money, num } from "@/lib/format";
import { FUEL, TRANSMISSION } from "@/lib/labels";

const STATUS_NOTE: Record<string, string> = { RESERVED: "Reservado", IN_NEGOTIATION: "En negociación" };

export function VehicleCard({ v }: { v: PublicCard }) {
  const note = STATUS_NOTE[v.status];
  return (
    <Link href={`/vehiculos/${v.slug}`} className="group block overflow-hidden rounded-[var(--radius-panel)] border border-steel-200 bg-white hover:border-steel transition-colors">
      <div className="relative aspect-[4/3] bg-steel-100">
        {v.image ? (
          // eslint-disable-next-line @next/next/no-img-element -- archivos servidos por /api/files con control de acceso
          <img src={v.image} alt={`${v.title} ${v.year}`} className="size-full object-cover" loading="lazy" />
        ) : (
          <div className="flex size-full flex-col items-center justify-center gap-1 text-muted">
            <Car className="size-8" aria-hidden /><span className="text-[12.5px]">Fotos próximamente</span>
          </div>
        )}
        {note && <span className="absolute left-3 top-3 rounded-[4px] bg-ink/85 px-2 py-0.5 text-[12px] font-semibold text-white">{note}</span>}
      </div>
      <div className="p-4">
        <p className="text-[12.5px] text-muted">{v.year}{v.version ? ` · ${v.version}` : ""}</p>
        <h3 className="wide text-[17px] font-bold leading-tight text-ink group-hover:text-brand">{v.title}</h3>
        <p className="mt-1 text-[13px] text-muted">{num(v.mileage)} km · {TRANSMISSION[v.transmission] ?? v.transmission} · {FUEL[v.fuel] ?? v.fuel}</p>
        <p className="figure mt-3 text-[20px] font-bold text-ink">{v.price > 0 ? money(v.price) : "Precio a consultar"}</p>
      </div>
    </Link>
  );
}
