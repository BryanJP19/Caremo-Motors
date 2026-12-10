import { erpPage } from "@/components/ui/page";
import { requirePage } from "@/server/auth/next";
import { db } from "@/server/db";
import { Badge, PageHeader, Panel } from "@/components/ui/kit";
import { ActionButton, ActionForm, Field, SubmitButton } from "@/components/ui/form";
import { catalogAction, sequenceAction, settingsAction, toggleCatalogAction } from "./actions";

export const metadata = { title: "Configuración" };

const SEQ_LABEL: Record<string, string> = { QUOTATION: "Cotizaciones", SALE: "Ventas", RECEIPT: "Recibos de pago", PURCHASE: "Adquisiciones", MAINTENANCE: "Órdenes de mantenimiento", INTERNAL_INVOICE: "Documentos internos de venta", VEHICLE: "Códigos de vehículo" };

async function SettingsPage() {
  await requirePage("settings.manage");
  const [s, seqs, cats, centers, depts] = await Promise.all([
    db.companySettings.findUniqueOrThrow({ where: { id: 1 } }),
    db.documentSequence.findMany({ orderBy: { key: "asc" } }),
    db.expenseCategory.findMany({ orderBy: { name: "asc" } }),
    db.costCenter.findMany({ orderBy: { name: "asc" } }),
    db.department.findMany({ orderBy: { name: "asc" } }),
  ]);
  const catalog = (kind: "expense_category" | "cost_center", rows: { id: string; code: string; name: string; active: boolean }[], title: string) => (
    <Panel title={title}>
      <ul className="mb-3 divide-y divide-steel-100 text-[13.5px]">{rows.map((r) => (
        <li key={r.id} className="flex items-center justify-between gap-2 py-1.5"><span className={r.active ? "" : "text-muted line-through"}>{r.name}</span>
          <ActionButton action={toggleCatalogAction} fields={{ kind, id: r.id, active: String(!r.active) }} size="sm" variant="ghost">{r.active ? "Desactivar" : "Activar"}</ActionButton></li>
      ))}</ul>
      <ActionForm action={catalogAction} className="flex items-end gap-2" resetOnSuccess><input type="hidden" name="kind" value={kind} /><Field name="name" label="Nuevo" required className="flex-1" /><SubmitButton variant="secondary">Agregar</SubmitButton></ActionForm>
    </Panel>
  );
  return (
    <>
      <PageHeader title="Configuración" description="Datos de la empresa, reglas de negocio, numeración de documentos y catálogos. Cada cambio queda en la auditoría." />
      <div className="grid gap-5 xl:grid-cols-[1fr_420px]">
        <div className="space-y-5">
          <Panel title="Empresa y reglas de negocio">
            <ActionForm action={settingsAction} className="grid gap-3 sm:grid-cols-2">
              <Field name="tradeName" label="Nombre comercial" defaultValue={s.tradeName} required />
              <Field name="legalName" label="Razón social" defaultValue={s.legalName} required />
              <Field name="rnc" label="RNC" defaultValue={s.rnc ?? ""} />
              <Field name="phone" label="Teléfono" defaultValue={s.phone ?? ""} />
              <Field name="email" label="Correo" type="email" defaultValue={s.email ?? ""} />
              <Field name="address" label="Dirección" defaultValue={s.address ?? ""} />
              <Field name="defaultTaxRate" label="Impuesto por defecto en ventas (%)" type="number" step="0.01" min="0" defaultValue={s.defaultTaxRate.toString()} hint="0 hasta que tu contador confirme el tratamiento fiscal de cada venta." />
              <Field name="defaultCommissionPct" label="Comisión general de vendedores (%)" type="number" step="0.01" min="0" defaultValue={s.defaultCommissionPct.toString()} />
              <Field name="maxDiscountPctNoAuth" label="Descuento máximo sin autorización (%)" type="number" step="0.01" min="0" defaultValue={s.maxDiscountPctNoAuth.toString()} />
              <Field name="purchaseApprovalLimit" label="Límite de compra sin aprobación (RD$)" type="number" step="1000" min="0" defaultValue={s.purchaseApprovalLimit.toString()} />
              <Field name="reservationHours" label="Duración de una reserva (horas)" type="number" min="1" defaultValue={String(s.reservationHours)} />
              <Field name="staleInventoryDays" label="Alerta de vehículo estancado (días)" type="number" min="7" defaultValue={String(s.staleInventoryDays)} />
              <Field name="followUpAlertDays" label="Alerta sin seguimiento (días)" type="number" min="1" defaultValue={String(s.followUpAlertDays)} />
              <div className="sm:col-span-2"><SubmitButton>Guardar configuración</SubmitButton></div>
            </ActionForm>
            <p className="mt-3 text-[12px] text-muted">Moneda {s.currency} ({s.currencySymbol}), idioma {s.locale}, zona horaria {s.timezone}, fechas {s.dateFormat}.</p>
          </Panel>
          <Panel title="Numeración de documentos" bodyClassName="p-0">
            <table className="table"><thead><tr><th>Documento</th><th>Ejemplo</th><th>Prefijo y próximo número</th></tr></thead>
              <tbody>{seqs.map((q) => (
                <tr key={q.key}><td>{SEQ_LABEL[q.key] ?? q.key}</td><td className="tnum">{q.prefix}-{String(q.nextNumber).padStart(q.padding, "0")}</td>
                  <td><ActionForm action={sequenceAction} className="flex items-end gap-2"><input type="hidden" name="key" value={q.key} /><input name="prefix" defaultValue={q.prefix} className="input w-24" aria-label="Prefijo" /><input name="nextNumber" type="number" min={q.nextNumber} defaultValue={q.nextNumber} className="input w-28" aria-label="Próximo número" /><SubmitButton size="sm" variant="secondary">Guardar</SubmitButton></ActionForm></td></tr>
              ))}</tbody></table>
            <p className="px-4 py-2 text-[12px] text-muted">El próximo número solo puede aumentar, para que nunca se repitan documentos.</p>
          </Panel>
        </div>
        <aside className="space-y-5">
          <Panel title={<span className="flex items-center gap-2">Facturación fiscal (NCF / e-CF)<Badge tone="neutral">No configurada</Badge></span>}>
            <p className="text-[13px]">El sistema emite documentos internos de venta sin valor fiscal. La emisión de comprobantes fiscales requiere que el dealer esté autorizado por la DGII como emisor electrónico o contrate un proveedor de facturación certificado. El modelo de datos ya reserva el número de comprobante en cada factura; la integración se describe en docs/facturacion-fiscal.md.</p>
          </Panel>
          {catalog("expense_category", cats, "Categorías de gasto")}
          {catalog("cost_center", centers, "Centros de costo")}
          <Panel title="Departamentos">
            <ul className="mb-3 text-[13.5px]">{depts.map((d) => <li key={d.id} className="py-0.5">{d.name}</li>)}</ul>
            <ActionForm action={catalogAction} className="flex items-end gap-2" resetOnSuccess><input type="hidden" name="kind" value="department" /><Field name="name" label="Nuevo" required className="flex-1" /><SubmitButton variant="secondary">Agregar</SubmitButton></ActionForm>
          </Panel>
        </aside>
      </div>
    </>
  );
}
export default erpPage(SettingsPage);
