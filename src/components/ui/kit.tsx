import Link from "next/link";
import type { ReactNode } from "react";

export function PageHeader({ title, description, actions, back }: { title: string; description?: ReactNode; actions?: ReactNode; back?: { href: string; label: string } }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {back && (
          <Link href={back.href} className="mb-1 inline-block text-[12.5px] font-semibold text-muted hover:text-brand">
            ‹ {back.label}
          </Link>
        )}
        <h1 className="wide text-[22px] font-bold leading-tight text-ink">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-[13.5px] text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Panel({ title, actions, children, className = "", bodyClassName = "p-4" }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; bodyClassName?: string }) {
  return (
    <section className={`panel ${className}`}>
      {(title || actions) && (
        <div className="panel-head">
          {title && <h2 className="panel-title">{title}</h2>}
          {actions && <div className="flex items-center gap-2">{actions}</div>}
        </div>
      )}
      <div className={bodyClassName}>{children}</div>
    </section>
  );
}

const tones = {
  neutral: "bg-steel-100 text-ink-700",
  blue: "bg-brand-50 text-brand-700",
  green: "bg-ok-50 text-ok",
  amber: "bg-warn-50 text-warn",
  red: "bg-signal-50 text-signal",
  dark: "bg-ink text-white",
} as const;
export type Tone = keyof typeof tones;

export function Badge({ children, tone = "neutral" }: { children: ReactNode; tone?: Tone }) {
  return <span className={`inline-flex items-center rounded-[4px] px-1.5 py-0.5 text-[11.5px] font-semibold whitespace-nowrap ${tones[tone]}`}>{children}</span>;
}

export function Empty({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      <p className="font-semibold text-ink">{title}</p>
      {children && <p className="mt-1 max-w-md text-[13px] text-muted">{children}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Stat({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: ReactNode; tone?: "up" | "down" }) {
  return (
    <div className="panel px-4 py-3.5">
      <p className="text-[12.5px] text-muted">{label}</p>
      <p className="figure mt-1 text-[21px] font-bold leading-tight text-ink">{value}</p>
      {sub && <p className={`mt-0.5 text-[12px] ${tone === "down" ? "text-signal" : tone === "up" ? "text-ok" : "text-muted"}`}>{sub}</p>}
    </div>
  );
}

export function DL({ items, cols = 2 }: { items: [string, ReactNode][]; cols?: 1 | 2 | 3 }) {
  const c = cols === 3 ? "sm:grid-cols-3" : cols === 2 ? "sm:grid-cols-2" : "";
  return (
    <dl className={`grid grid-cols-1 gap-x-6 gap-y-3 ${c}`}>
      {items.map(([k, v]) => (
        <div key={k} className="min-w-0">
          <dt className="text-[12px] text-muted">{k}</dt>
          <dd className="mt-0.5 break-words text-[13.5px] font-medium text-ink">{v ?? "—"}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Pestañas basadas en enlaces (?tab=) para que cada vista sea enlazable. */
export function Tabs({ tabs, active }: { tabs: { key: string; label: string; href: string; count?: number }[]; active: string }) {
  return (
    <nav className="mb-5 flex gap-1 overflow-x-auto border-b border-steel-200" aria-label="Secciones">
      {tabs.map((t) => (
        <Link
          key={t.key}
          href={t.href}
          aria-current={t.key === active ? "page" : undefined}
          className={`-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-[13.5px] font-semibold ${t.key === active ? "border-brand text-brand" : "border-transparent text-muted hover:text-ink"}`}
        >
          {t.label}
          {t.count !== undefined && <span className="ml-1.5 text-[11.5px] text-muted">{t.count}</span>}
        </Link>
      ))}
    </nav>
  );
}

export function Pagination({ page, pageSize, total, hrefFor }: { page: number; pageSize: number; total: number; hrefFor: (p: number) => string }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return null;
  return (
    <div className="flex items-center justify-between border-t border-steel-100 px-4 py-2.5 text-[12.5px] text-muted">
      <span>
        {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, total)} de {total}
      </span>
      <div className="flex gap-2">
        {page > 1 ? <Link className="btn btn-secondary btn-sm" href={hrefFor(page - 1)}>Anterior</Link> : <span className="btn btn-secondary btn-sm opacity-40">Anterior</span>}
        {page < pages ? <Link className="btn btn-secondary btn-sm" href={hrefFor(page + 1)}>Siguiente</Link> : <span className="btn btn-secondary btn-sm opacity-40">Siguiente</span>}
      </div>
    </div>
  );
}

export function Skeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Cargando">
      <div className="h-7 w-56 animate-pulse rounded bg-steel-200" />
      <div className="panel space-y-2 p-4">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="h-5 animate-pulse rounded bg-steel-100" />
        ))}
      </div>
    </div>
  );
}

export function DemoNotice() {
  return (
    <span className="rounded-[4px] border border-warn/30 bg-warn-50 px-1.5 py-0.5 text-[11px] font-semibold text-warn" title="Datos de demostración generados por el seed">
      Demo
    </span>
  );
}
