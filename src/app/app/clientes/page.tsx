import Link from "next/link";
import { erpPage } from "@/components/ui/page";
import { requirePage } from "@/server/auth/next";
import { can } from "@/server/rbac/guard";
import { listCustomers } from "@/server/modules/crm/service";
import { Empty, PageHeader, Pagination } from "@/components/ui/kit";
import { date, phone } from "@/lib/format";
import { LEAD_SOURCE } from "@/lib/labels";

export const metadata = { title: "Clientes" };

async function CustomersPage(props: { searchParams: Promise<{ q?: string; pagina?: string }> }) {
  const ctx = await requirePage("customers.read.own", "customers.read.all");
  const sp = await props.searchParams;
  const data = await listCustomers(ctx, sp.q, Number(sp.pagina) || 1);
  return (
    <>
      <PageHeader title="Clientes" description="Personas y empresas con las que el dealer tiene relación: compras, cotizaciones, financiamientos y seguimientos."
        actions={can(ctx, "customers.manage") && <Link href="/app/clientes/nuevo" className="btn btn-primary">Nuevo cliente</Link>} />
      <form method="get" className="panel mb-4 flex gap-3 p-3">
        <input name="q" defaultValue={sp.q} className="input max-w-md" placeholder="Nombre, teléfono, correo o documento" aria-label="Buscar cliente" />
        <button className="btn btn-secondary">Buscar</button>
      </form>
      {data.rows.length === 0 ? (
        <Empty title={sp.q ? "Ningún cliente coincide" : "Aún no hay clientes"} action={can(ctx, "customers.manage") && <Link href="/app/clientes/nuevo" className="btn btn-primary">Nuevo cliente</Link>}>
          Los prospectos del sitio web y del CRM crean clientes automáticamente.
        </Empty>
      ) : (
        <div className="panel overflow-x-auto">
          <table className="table">
            <thead><tr><th>Cliente</th><th>Teléfono</th><th>Correo</th><th>Origen</th><th>Vendedor</th><th className="num">Compras</th><th className="num">Oportunidades</th><th>Alta</th></tr></thead>
            <tbody>
              {data.rows.map((c) => (
                <tr key={c.id}>
                  <td><Link href={`/app/clientes/${c.id}`} className="link font-semibold">{c.companyName || `${c.firstName} ${c.lastName ?? ""}`}</Link>{c.companyName && <div className="text-[12px] text-muted">{c.firstName} {c.lastName}</div>}</td>
                  <td className="tnum">{phone(c.phone)}</td>
                  <td>{c.email ?? "—"}</td>
                  <td>{c.source ? LEAD_SOURCE[c.source] : "—"}</td>
                  <td>{c.owner?.name ?? "Sin asignar"}</td>
                  <td className="num">{c._count.sales}</td>
                  <td className="num">{c._count.opportunities}</td>
                  <td>{date(c.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pagination page={data.page} pageSize={data.pageSize} total={data.total} hrefFor={(p) => `/app/clientes?${new URLSearchParams({ ...(sp.q ? { q: sp.q } : {}), pagina: String(p) })}`} />
    </>
  );
}
export default erpPage(CustomersPage);
