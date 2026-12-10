import Link from "next/link";
import { erpPage } from "@/components/ui/page";
import { requirePage } from "@/server/auth/next";
import { can } from "@/server/rbac/guard";
import { listSuppliers } from "@/server/modules/purchases/service";
import { Badge, Empty, PageHeader } from "@/components/ui/kit";
import { money } from "@/lib/format";
import { SUPPLIER_TYPE } from "@/lib/labels";

export const metadata = { title: "Proveedores" };

async function SuppliersPage(props: { searchParams: Promise<{ q?: string }> }) {
  const ctx = await requirePage("suppliers.read");
  const { q } = await props.searchParams;
  const rows = await listSuppliers(ctx, q);
  return (
    <>
      <PageHeader title="Proveedores" description="Dealers, subastas, importadores, talleres y demás proveedores, con su saldo pendiente."
        actions={can(ctx, "suppliers.manage") && <Link href="/app/proveedores/nuevo" className="btn btn-primary">Nuevo proveedor</Link>} />
      <form className="panel mb-4 flex gap-3 p-3" method="get">
        <input name="q" defaultValue={q} className="input max-w-md" placeholder="Buscar por nombre o RNC" aria-label="Buscar proveedor" />
        <button className="btn btn-secondary">Buscar</button>
      </form>
      {rows.length === 0 ? (
        <Empty title={q ? "Ningún proveedor coincide" : "Aún no hay proveedores"} action={can(ctx, "suppliers.manage") && <Link href="/app/proveedores/nuevo" className="btn btn-primary">Nuevo proveedor</Link>} />
      ) : (
        <div className="panel overflow-x-auto">
          <table className="table">
            <thead><tr><th>Proveedor</th><th>Tipo</th><th>RNC / cédula</th><th>Contacto</th><th className="num">Adquisiciones</th><th className="num">Saldo por pagar</th><th>Estado</th></tr></thead>
            <tbody>
              {rows.map((s) => (
                <tr key={s.id}>
                  <td><Link href={`/app/proveedores/${s.id}`} className="link font-semibold">{s.name}</Link></td>
                  <td>{SUPPLIER_TYPE[s.type]}</td>
                  <td className="tnum">{s.taxId ?? "—"}</td>
                  <td>{s.phone ?? s.email ?? "—"}</td>
                  <td className="num">{s._count.purchases}</td>
                  <td className="num">{Number(s.openBalance) ? money(s.openBalance) : "—"}</td>
                  <td>{s.active ? <Badge tone="green">Activo</Badge> : <Badge>Inactivo</Badge>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
export default erpPage(SuppliersPage);
