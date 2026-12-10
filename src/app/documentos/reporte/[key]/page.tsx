import { notFound } from "next/navigation";
import { erpPage } from "@/components/ui/page";
import { requirePage } from "@/server/auth/next";
import { findReport } from "@/server/reports";
import { periodRange } from "@/server/modules/analytics/service";
import { db } from "@/server/db";
import { date, dateTime } from "@/lib/format";
import { readPeriod } from "@/app/app/period-filter";
import { ReportTable } from "@/app/app/reportes/report-table";
import { Sheet } from "../../doc-kit";

async function ReportDocument(props: { params: Promise<{ key: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const ctx = await requirePage("reports.view", "reports.finance", "marketing.read");
  const [{ key }, sp] = await Promise.all([props.params, props.searchParams]);
  const report = findReport(ctx, key);
  if (!report) notFound();
  const per = readPeriod(sp);
  const range = periodRange(per.period, per.from, per.to);
  const [table, company] = await Promise.all([report.run(ctx, range), db.companySettings.findUniqueOrThrow({ where: { id: 1 } })]);
  return (
    <Sheet company={company} title={report.title} number={report.usesPeriod ? `${date(range.from)} al ${date(range.to)}` : "Al día de hoy"} date={`Generado ${dateTime(new Date())}`}
      note={`Generado por ${ctx.name}. ${table.rows.length} fila(s). Datos del sistema Motors ERP.`}>
      {table.rows.length === 0 ? <p>No hay datos para este reporte.</p> : <div className="text-[11.5px] [&_td]:px-1.5 [&_td]:py-1 [&_th]:px-1.5"><ReportTable table={table} /></div>}
    </Sheet>
  );
}
export default erpPage(ReportDocument);
