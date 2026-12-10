import Link from "next/link";
import { erpPage } from "@/components/ui/page";
import { requirePage } from "@/server/auth/next";
import { can } from "@/server/rbac/guard";
import { getSupplier } from "@/server/modules/purchases/service";
import { Badge, PageHeader, Panel, Stat } from "@/components/ui/kit";
import { ActionForm, Field, SubmitButton } from "@/components/ui/form";
import { date, money } from "@/lib/format";
import { sumCents, fromCents } from "@/lib/money";
import { DEBT_STATUS, DEBT_STATUS_TONE, MAINTENANCE_STATUS, PURCHASE_STATUS, PURCHASE_STATUS_TONE, SUPPLIER_TYPE } from "@/lib/labels";
import { SupplierForm } from "../supplier-form";
import { addContactAction, updateSupplierAction } from "../actions";

export const metadata = { title: "Proveedor" };

async function SupplierPage(props: { params: Promise<{ id: string }> }) {
  const ctx = await requirePage("suppliers.read");
  const { id } = await props.params;
  const s = await getSupplier(ctx, id);
  const manage = can(ctx, "suppliers.manage");
  const open = s.payables.filter((p) => p.status === "OPEN" || p.status === "PARTIAL");
  const finance = can(ctx, "payables.manage") || can(ctx, "finance.read");
  return (
    <>
      <PageHeader title={s.name} back={{ href: "/app/proveedores", label: "Proveedores" }}
        description={<span className="flex flex-wrap gap-2"><Badge>{SUPPLIER_TYPE[s.type]}</Badge>{s.taxId && <span className="tnum">RNC {s.taxId}</span>}{!s.active && <Badge tone="red">Inactivo</Badge>}</span>}
        actions={can(ctx, "purchases.manage") && <Link href={`/app/adquisiciones/nueva?proveedor=${s.id}`} className="btn btn-primary">Nueva adquisición</Link>} />
      <section className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Adquisiciones" value={s.purchases.length} />
        <Stat label="Saldo por pagar" value={money(fromCents(sumCents(open.map((p) => p.balance))))} sub={`${open.length} cuentas abiertas`} />
        <Stat label="Órdenes de taller" value={s.maintenance.length} />
        <Stat label="Calificación" value={s.rating ? `${s.rating} de 5` : "—"} />
      </section>
      <div className="grid gap-5 xl:grid-cols-[1fr_360px]">
        <div className="space-y-5">
          <Panel title="Adquisiciones" bodyClassName="p-0">
            {s.purchases.length === 0 ? <p className="p-4 text-[13px] text-muted">Sin adquisiciones.</p> : (
              <table className="table"><thead><tr><th>Número</th><th>Vehículo</th><th>Estado</th><th className="num">Precio acordado</th><th>Fecha</th></tr></thead>
                <tbody>{s.purchases.map((p) => (
                  <tr key={p.id}><td><Link className="link" href={`/app/adquisiciones/${p.id}`}>{p.number}</Link></td><td>{p.brand.name} {p.model.name} {p.year}</td>
                    <td><Badge tone={PURCHASE_STATUS_TONE[p.status]}>{PURCHASE_STATUS[p.status]}</Badge></td><td className="num">{money(p.agreedPrice)}</td><td>{date(p.createdAt)}</td></tr>
                ))}</tbody></table>
            )}
          </Panel>
          <Panel title="Cuentas por pagar" bodyClassName="p-0" actions={finance && <Link href="/app/finanzas/cuentas-por-pagar" className="btn btn-ghost btn-sm">Ir a cuentas por pagar</Link>}>
            {s.payables.length === 0 ? <p className="p-4 text-[13px] text-muted">Sin cuentas por pagar.</p> : (
              <table className="table"><thead><tr><th>Concepto</th><th>Vence</th><th>Estado</th><th className="num">Monto</th><th className="num">Saldo</th></tr></thead>
                <tbody>{s.payables.map((p) => (
                  <tr key={p.id}><td>{p.description}</td><td>{date(p.dueDate)}</td><td><Badge tone={DEBT_STATUS_TONE[p.status]}>{DEBT_STATUS[p.status]}</Badge></td><td className="num">{money(p.amount)}</td><td className="num">{money(p.balance)}</td></tr>
                ))}</tbody></table>
            )}
          </Panel>
          {s.maintenance.length > 0 && (
            <Panel title="Trabajos de taller" bodyClassName="p-0">
              <table className="table"><tbody>{s.maintenance.map((m) => (
                <tr key={m.id}><td><Link className="link" href={`/app/mantenimiento/${m.id}`}>{m.number}</Link></td><td>{m.vehicle.code}</td><td>{m.description}</td><td>{MAINTENANCE_STATUS[m.status]}</td><td className="num">{money(m.totalCost)}</td></tr>
              ))}</tbody></table>
            </Panel>
          )}
          {manage && <Panel title="Datos del proveedor"><SupplierForm action={updateSupplierAction} values={{ id: s.id, name: s.name, type: s.type, taxId: s.taxId, phone: s.phone, email: s.email, address: s.address, country: s.country, services: s.services, rating: s.rating, notes: s.notes, active: s.active }} submit="Guardar cambios" /></Panel>}
        </div>
        <aside className="space-y-5">
          <Panel title="Contacto">
            <dl className="space-y-1 text-[13.5px]"><div>{s.phone ?? "Sin teléfono"}</div><div>{s.email ?? "Sin correo"}</div><div className="text-muted">{s.address}</div></dl>
            {s.notes && <p className="mt-3 whitespace-pre-line text-[13px] text-text">{s.notes}</p>}
          </Panel>
          <Panel title="Personas de contacto">
            {s.contacts.length === 0 ? <p className="text-[13px] text-muted">Sin contactos.</p> : (
              <ul className="space-y-2 text-[13.5px]">{s.contacts.map((c) => <li key={c.id}><b>{c.name}</b>{c.role && <span className="text-muted">, {c.role}</span>}<div className="text-[12.5px] text-muted">{[c.phone, c.email].filter(Boolean).join(", ")}</div></li>)}</ul>
            )}
            {manage && (
              <ActionForm action={addContactAction} className="mt-4 space-y-3 border-t border-steel-200 pt-4" resetOnSuccess>
                <input type="hidden" name="supplierId" value={s.id} />
                <Field name="name" label="Nombre" required />
                <Field name="role" label="Cargo" />
                <div className="grid grid-cols-2 gap-3"><Field name="phone" label="Teléfono" /><Field name="email" label="Correo" type="email" /></div>
                <SubmitButton variant="secondary">Agregar contacto</SubmitButton>
              </ActionForm>
            )}
          </Panel>
        </aside>
      </div>
    </>
  );
}
export default erpPage(SupplierPage);
