import { erpPage } from "@/components/ui/page";
import Link from "next/link";
import { requirePage } from "@/server/auth/next";
import { can } from "@/server/rbac/guard";
import { listVehicles } from "@/server/modules/inventory/vehicles";
import { myBranches } from "@/server/lookups";
import { db } from "@/server/db";
import { Badge, Empty, PageHeader, Pagination } from "@/components/ui/kit";
import { money, num, daysBetween } from "@/lib/format";
import { VEHICLE_STATUS, VEHICLE_STATUS_TONE } from "@/lib/labels";

export const metadata = { title: "Inventario" };

async function InventoryPage(props: { searchParams: Promise<Record<string, string | undefined>> }) {
  const ctx = await requirePage("vehicles.read");
  const sp = await props.searchParams;
  const page = Number(sp.pagina) || 1;
  const status = sp.estado ?? "STOCK";
  const [data, branches, brands, counts] = await Promise.all([
    listVehicles(ctx, { q: sp.q, status: status === "TODOS" ? undefined : status, branchId: sp.sucursal, brandId: sp.marca, page }),
    myBranches(ctx),
    db.vehicleBrand.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    db.vehicle.groupBy({ by: ["status"], _count: true, where: ctx.allBranches ? {} : { branchId: { in: ctx.branchIds } } }),
  ]);
  const countOf = new Map(counts.map((c) => [c.status, c._count]));
  const qs = (p: number) => {
    const u = new URLSearchParams(Object.entries({ ...sp, pagina: String(p) }).filter(([, v]) => v) as [string, string][]);
    return `/app/inventario?${u}`;
  };

  return (
    <>
      <PageHeader
        title="Inventario"
        description="Todos los vehículos del dealer, con su estado, ubicación, precio y antigüedad en inventario."
        actions={can(ctx, "vehicles.create") && <Link href="/app/inventario/nuevo" className="btn btn-primary">Registrar vehículo</Link>}
      />
      <form method="get" className="panel mb-4 flex flex-wrap items-end gap-3 p-3">
        <div className="min-w-56 flex-1">
          <label htmlFor="q" className="label">Buscar</label>
          <input id="q" name="q" defaultValue={sp.q} className="input" placeholder="Código, VIN, marca, modelo o versión" />
        </div>
        <div>
          <label htmlFor="estado" className="label">Estado</label>
          <select id="estado" name="estado" defaultValue={status} className="input w-52">
            <option value="STOCK">En inventario (todos)</option>
            <option value="TODOS">Todos, incluidos vendidos</option>
            {Object.entries(VEHICLE_STATUS).map(([k, l]) => <option key={k} value={k}>{l} ({countOf.get(k as never) ?? 0})</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="marca" className="label">Marca</label>
          <select id="marca" name="marca" defaultValue={sp.marca ?? ""} className="input w-40">
            <option value="">Todas</option>
            {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        </div>
        {branches.length > 1 && (
          <div>
            <label htmlFor="sucursal" className="label">Sucursal</label>
            <select id="sucursal" name="sucursal" defaultValue={sp.sucursal ?? ""} className="input w-44">
              <option value="">Todas</option>
              {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </div>
        )}
        <button className="btn btn-secondary">Filtrar</button>
      </form>

      {data.rows.length === 0 ? (
        <Empty title={sp.q || sp.marca ? "Ningún vehículo coincide con el filtro" : "Aún no hay vehículos en inventario"} action={can(ctx, "vehicles.create") && <Link href="/app/inventario/nuevo" className="btn btn-primary">Registrar vehículo</Link>}>
          Registra un vehículo o crea una adquisición para comenzar.
        </Empty>
      ) : (
        <div className="panel overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>Vehículo</th><th>Estado</th><th>Sucursal</th><th className="num">Km</th><th className="num">Precio</th>
                {data.showCosts && <><th className="num">Costo</th><th className="num">Margen esperado</th></>}
                <th className="num">Días</th><th>Web</th>
              </tr>
            </thead>
            <tbody>
              {data.rows.map((v) => {
                const margin = data.showCosts && v.totalCost !== null ? Number(v.listPrice) - Number(v.totalCost) : null;
                const days = daysBetween(v.receivedAt ?? v.createdAt, v.soldAt ?? new Date());
                return (
                  <tr key={v.id}>
                    <td>
                      <Link href={`/app/inventario/${v.id}`} className="link font-semibold">{v.brand.name} {v.model.name} {v.year}</Link>
                      <div className="flex gap-3 text-[12px] text-muted"><span>{v.code}</span>{v.version && <span>{v.version}</span>}<span className="tnum">{v.vin}</span></div>
                    </td>
                    <td><Badge tone={VEHICLE_STATUS_TONE[v.status]}>{VEHICLE_STATUS[v.status]}</Badge></td>
                    <td>{v.branch.name}</td>
                    <td className="num">{num(v.mileage)}</td>
                    <td className="num">{Number(v.listPrice) > 0 ? money(v.listPrice) : <span className="text-muted">Sin precio</span>}</td>
                    {data.showCosts && (
                      <>
                        <td className="num">{money(v.totalCost)}</td>
                        <td className={`num ${margin !== null && margin < 0 ? "text-signal" : ""}`}>{Number(v.listPrice) > 0 ? money(margin) : "—"}</td>
                      </>
                    )}
                    <td className="num">{days}</td>
                    <td>{v.published ? <Badge tone="blue">Publicado</Badge> : <span className="text-[12px] text-muted">No</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <Pagination page={data.page} pageSize={data.pageSize} total={data.total} hrefFor={qs} />
    </>
  );
}

export default erpPage(InventoryPage);
