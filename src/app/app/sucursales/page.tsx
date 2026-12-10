import Link from "next/link";
import { erpPage } from "@/components/ui/page";
import { requirePage } from "@/server/auth/next";
import { can } from "@/server/rbac/guard";
import { db } from "@/server/db";
import { Badge, PageHeader, Panel } from "@/components/ui/kit";
import { ActionForm, Checkbox, Field, SubmitButton } from "@/components/ui/form";
import { dateTime, phone } from "@/lib/format";

import { saveBranchAction } from "./actions";

export const metadata = { title: "Sucursales" };

const IN_STOCK = ["RECEIVED", "IN_INSPECTION", "IN_REPAIR", "READY_FOR_SALE", "AVAILABLE", "RESERVED", "IN_NEGOTIATION"] as const;

async function BranchesPage() {
  const ctx = await requirePage("vehicles.read");
  const visible = ctx.allBranches ? {} : { id: { in: ctx.branchIds } };
  const [branches, stock, transfers] = await Promise.all([
    db.branch.findMany({ where: visible, orderBy: { name: "asc" } }),
    db.vehicle.groupBy({ by: ["branchId"], where: { status: { in: [...IN_STOCK] } }, _count: true }),
    db.inventoryMovement.findMany({
      where: { type: "TRANSFER", ...(ctx.allBranches ? {} : { OR: [{ fromBranchId: { in: ctx.branchIds } }, { toBranchId: { in: ctx.branchIds } }] }) },
      orderBy: { createdAt: "desc" }, take: 30,
      include: { vehicle: { select: { id: true, code: true, year: true, brand: { select: { name: true } }, model: { select: { name: true } } } } },
    }),
  ]);
  const actors = new Map((await db.user.findMany({ where: { id: { in: transfers.map((t) => t.userId).filter((x): x is string => !!x) } }, select: { id: true, name: true } })).map((u) => [u.id, u.name]));
  const name = new Map(branches.map((b) => [b.id, b.name]));
  const count = new Map(stock.map((s) => [s.branchId, s._count]));
  const manage = can(ctx, "branches.manage");
  return (
    <>
      <PageHeader title="Sucursales" description="Cada vehículo, venta, caja y movimiento pertenece a una sucursal. Los vehículos se trasladan entre sucursales desde su expediente." />
      <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
        <div className="space-y-5">
          <div className="grid gap-3 md:grid-cols-2">{branches.map((b) => (
            <section key={b.id} className="panel p-4">
              <div className="flex items-start justify-between gap-2">
                <div><p className="text-[15px] font-semibold">{b.name}</p><p className="text-[12.5px] text-muted">{b.code}{b.city ? `, ${b.city}` : ""}</p></div>
                {b.active ? <Badge tone="green">Activa</Badge> : <Badge tone="neutral">Inactiva</Badge>}
              </div>
              <p className="mt-2 text-[13px]">{b.address ?? "Sin dirección"}{b.phone ? `, ${phone(b.phone)}` : ""}</p>
              <p className="mt-2 text-[13px]"><Link className="link" href={`/app/inventario?sucursal=${b.id}`}>{count.get(b.id) ?? 0} vehículo(s) en existencia</Link></p>
              {manage && (
                <details className="mt-3"><summary className="cursor-pointer text-[13px] font-semibold text-brand">Editar</summary>
                  <ActionForm action={saveBranchAction} className="mt-3 grid gap-2 sm:grid-cols-2">
                    <input type="hidden" name="id" value={b.id} />
                    <Field name="name" label="Nombre" defaultValue={b.name} required />
                    <Field name="code" label="Código" defaultValue={b.code} required />
                    <Field name="city" label="Ciudad" defaultValue={b.city ?? ""} />
                    <Field name="phone" label="Teléfono" defaultValue={b.phone ?? ""} />
                    <Field name="address" label="Dirección" defaultValue={b.address ?? ""} className="sm:col-span-2" />
                    <div className="sm:col-span-2"><Checkbox name="active" label="Sucursal activa" defaultChecked={b.active} /></div>
                    <div className="sm:col-span-2"><SubmitButton>Guardar</SubmitButton></div>
                  </ActionForm>
                </details>
              )}
            </section>
          ))}</div>
          <Panel title="Traslados recientes" bodyClassName="p-0">
            {transfers.length === 0 ? <p className="p-4 text-[13px] text-muted">Aún no hay traslados entre sucursales.</p> : (
              <table className="table"><thead><tr><th>Fecha</th><th>Vehículo</th><th>Desde</th><th>Hacia</th><th>Por</th><th>Nota</th></tr></thead>
                <tbody>{transfers.map((t) => (
                  <tr key={t.id}><td>{dateTime(t.createdAt)}</td><td><Link className="link" href={`/app/inventario/${t.vehicle.id}`}>{t.vehicle.code} {t.vehicle.brand.name} {t.vehicle.model.name}</Link></td><td>{t.fromBranchId ? name.get(t.fromBranchId) ?? "Otra sucursal" : "—"}</td><td>{t.toBranchId ? name.get(t.toBranchId) ?? "Otra sucursal" : "—"}</td><td>{(t.userId && actors.get(t.userId)) ?? "—"}</td><td>{t.note ?? ""}</td></tr>
                ))}</tbody></table>
            )}
          </Panel>
        </div>
        {manage && (
          <Panel title="Nueva sucursal" className="self-start">
            <ActionForm action={saveBranchAction} className="space-y-3" resetOnSuccess>
              <Field name="name" label="Nombre" required />
              <Field name="code" label="Código" placeholder="STI" required />
              <Field name="city" label="Ciudad" />
              <Field name="address" label="Dirección" />
              <Field name="phone" label="Teléfono" />
              <SubmitButton>Crear sucursal</SubmitButton>
            </ActionForm>
            <p className="mt-2 text-[12px] text-muted">Después, da acceso a la sucursal a los usuarios en Administración, Usuarios.</p>
          </Panel>
        )}
      </div>
    </>
  );
}
export default erpPage(BranchesPage);
