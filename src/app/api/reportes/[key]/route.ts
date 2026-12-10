import { NextResponse, type NextRequest } from "next/server";
import { getCtx } from "@/server/auth/next";
import { can } from "@/server/rbac/guard";
import { findReport } from "@/server/reports";
import { periodRange } from "@/server/modules/analytics/service";
import { audit } from "@/server/audit";
import { db } from "@/server/db";
import { rateLimit } from "@/server/rate-limit";
import { normalizeError } from "@/server/errors";
import { toCSV, toXLSX } from "@/lib/tabular";
import { isoDay } from "@/lib/format";
import { readPeriod } from "@/app/app/period-filter";

/** Exportación de un reporte a CSV o Excel. Exige el permiso del reporte y reports.export, y queda auditada. */
export async function GET(req: NextRequest, props: { params: Promise<{ key: string }> }) {
  const ctx = await getCtx();
  if (!ctx) return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  const { key } = await props.params;
  const report = findReport(ctx, key);
  if (!report || !can(ctx, "reports.export")) return NextResponse.json({ error: "No tienes permiso para exportar este reporte." }, { status: 403 });
  try {
    await rateLimit(`export:${ctx.userId}`, 30, 60);
  } catch (e) {
    return NextResponse.json({ error: normalizeError(e).message }, { status: 429 });
  }
  const sp = Object.fromEntries(req.nextUrl.searchParams) as Record<string, string>;
  const per = readPeriod(sp);
  const range = periodRange(per.period, per.from, per.to);
  const table = await report.run(ctx, range);
  const format = sp.formato === "xlsx" ? "xlsx" : "csv";
  await audit(db, ctx, { action: "export", entity: "report", entityId: key, summary: `${report.title} (${format}, ${table.rows.length} filas${report.usesPeriod ? `, ${isoDay(range.from)} a ${isoDay(range.to)}` : ""})` });
  const name = `caremo-${key}-${isoDay()}.${format}`;
  const headers = {
    "Content-Disposition": `attachment; filename="${name}"`,
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  };
  if (format === "xlsx") {
    return new NextResponse(Buffer.from(toXLSX(table, report.title)), { headers: { ...headers, "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" } });
  }
  return new NextResponse(toCSV(table), { headers: { ...headers, "Content-Type": "text/csv; charset=utf-8" } });
}
