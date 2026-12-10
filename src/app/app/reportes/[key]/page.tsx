import { notFound } from "next/navigation";
import { erpPage } from "@/components/ui/page";
import { requirePage } from "@/server/auth/next";
import { can } from "@/server/rbac/guard";
import { findReport } from "@/server/reports";
import { periodRange } from "@/server/modules/analytics/service";
import { Empty, PageHeader } from "@/components/ui/kit";
import { date } from "@/lib/format";
import { PeriodFilter, readPeriod } from "../../period-filter";
import { ReportTable } from "../report-table";

export const metadata = { title: "Reporte" };

async function ReportPage(props: { params: Promise<{ key: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const ctx = await requirePage("reports.view", "reports.finance", "marketing.read");
  const [{ key }, sp] = await Promise.all([props.params, props.searchParams]);
  const report = findReport(ctx, key);
  if (!report) notFound();
  const per = readPeriod(sp);
  const range = periodRange(per.period, per.from, per.to);
  const table = await report.run(ctx, range);
  const q = new URLSearchParams(Object.entries({ periodo: per.period, desde: per.from, hasta: per.to }).filter(([, v]) => v) as [string, string][]).toString();
  const exportable = can(ctx, "reports.export");
  return (
    <>
      <PageHeader title={report.title} back={{ href: "/app/reportes", label: "Reportes" }}
        description={<>{report.description}{report.usesPeriod && <> Período: {date(range.from)} al {date(range.to)}.</>}</>}
        actions={<>
          <a href={`/documentos/reporte/${key}?${q}`} target="_blank" rel="noreferrer" className="btn btn-secondary">Imprimir o PDF</a>
          {exportable && <><a href={`/api/reportes/${key}?${q}&formato=xlsx`} className="btn btn-secondary">Excel</a><a href={`/api/reportes/${key}?${q}&formato=csv`} className="btn btn-secondary">CSV</a></>}
        </>} />
      {report.usesPeriod && <div className="mb-4"><PeriodFilter period={per.period} from={per.from} to={per.to} /></div>}
      {report.personalData && <p className="mb-3 rounded border border-warn/30 bg-warn-50 px-3 py-2 text-[13px]">Este reporte contiene datos personales. Úsalo solo para fines autorizados por el cliente; cada exportación queda registrada en la auditoría.</p>}
      {table.rows.length === 0 ? <Empty title="No hay datos para este reporte en el período" /> : (
        <div className="panel overflow-x-auto"><ReportTable table={table} limit={500} /></div>
      )}
      {table.rows.length > 500 && <p className="mt-2 text-[12.5px] text-muted">Se muestran 500 de {table.rows.length} filas. Exporta el reporte para verlas todas.</p>}
    </>
  );
}
export default erpPage(ReportPage);
