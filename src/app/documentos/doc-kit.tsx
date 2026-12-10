import type { ReactNode } from "react";
import { PrintButton } from "./print-button";

type Company = { legalName: string; tradeName: string; rnc: string | null; phone: string | null; email: string | null; address: string | null };

/** Hoja tamaño carta con encabezado de la empresa. */
export function Sheet({ company, title, number, date, children, note }: { company: Company; title: string; number: string; date: string; children: ReactNode; note?: ReactNode }) {
  return (
    <>
      <div className="mx-auto mb-4 flex max-w-[816px] justify-end gap-2 print:hidden">
        <PrintButton />
      </div>
      <article className="mx-auto max-w-[816px] bg-white p-12 text-[13px] text-ink shadow-sm print:max-w-none print:p-0 print:shadow-none">
        <header className="mb-8 flex items-start justify-between gap-6 border-b-2 border-ink pb-5">
          <div>
            <p className="wide text-[22px] font-bold leading-none">{company.tradeName}</p>
            {company.legalName !== company.tradeName && <p className="mt-1">{company.legalName}</p>}
            {company.rnc && <p>RNC {company.rnc}</p>}
            {company.address && <p>{company.address}</p>}
            <p>{[company.phone, company.email].filter(Boolean).join(", ")}</p>
          </div>
          <div className="text-right">
            <p className="text-[15px] font-bold">{title}</p>
            <p className="tnum">{number}</p>
            <p>{date}</p>
          </div>
        </header>
        {children}
        {note && <footer className="mt-10 border-t border-steel-200 pt-3 text-[11.5px] text-muted">{note}</footer>}
      </article>
    </>
  );
}

export function Rows({ rows }: { rows: [ReactNode, ReactNode][] }) {
  return (
    <table className="w-full">
      <tbody>{rows.map(([k, v], i) => <tr key={i} className="border-b border-steel-200"><td className="py-1.5 text-muted">{k}</td><td className="tnum py-1.5 text-right">{v}</td></tr>)}</tbody>
    </table>
  );
}
