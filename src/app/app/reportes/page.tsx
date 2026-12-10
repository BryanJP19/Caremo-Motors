import Link from "next/link";
import { erpPage } from "@/components/ui/page";
import { requirePage } from "@/server/auth/next";
import { reportsFor } from "@/server/reports";
import { Empty, PageHeader } from "@/components/ui/kit";

export const metadata = { title: "Reportes" };

async function ReportsPage() {
  const ctx = await requirePage("reports.view", "reports.finance", "marketing.read");
  const list = reportsFor(ctx);
  const groups = [...new Set(list.map((r) => r.group))];
  return (
    <>
      <PageHeader title="Reportes" description="Datos reales del sistema. Cada reporte se puede ver en pantalla, imprimir o guardar como PDF y exportar a Excel o CSV." />
      {list.length === 0 ? <Empty title="No tienes reportes disponibles" /> : groups.map((g) => (
        <section key={g} className="mb-6">
          <h2 className="mb-2 text-[15px] font-semibold">{g}</h2>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {list.filter((r) => r.group === g).map((r) => (
              <Link key={r.key} href={`/app/reportes/${r.key}`} className="panel block p-4 transition-colors hover:border-brand/40">
                <p className="font-semibold text-ink">{r.title}</p>
                <p className="mt-1 text-[13px] text-muted">{r.description}</p>
                {r.personalData && <p className="mt-2 text-[12px] text-warn">Contiene datos personales</p>}
              </Link>
            ))}
          </div>
        </section>
      ))}
    </>
  );
}
export default erpPage(ReportsPage);
