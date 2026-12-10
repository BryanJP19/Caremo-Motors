import { erpPage } from "@/components/ui/page";
import Link from "next/link";
import { requirePage } from "@/server/auth/next";
import { can } from "@/server/rbac/guard";
import { MANUAL_TRANSITIONS, getVehicle, SELLABLE } from "@/server/modules/inventory/vehicles";
import { allActiveBranches, customerOptions, supplierOptions } from "@/server/lookups";
import { Badge, DL, Empty, PageHeader, Panel, Stat } from "@/components/ui/kit";
import { ActionButton, ActionForm, Field, Select, SubmitButton, TextArea } from "@/components/ui/form";
import { money, date, dateTime, num, daysBetween, inputDate } from "@/lib/format";
import {
  BODY_TYPE, CONDITION, COST_CATEGORY, DRIVETRAIN, FUEL, MAINTENANCE_STATUS, MOVEMENT_TYPE, RESERVATION_STATUS, SALE_STATUS, SALE_STATUS_TONE,
  TRANSMISSION, VEHICLE_STATUS, VEHICLE_STATUS_TONE, opts,
} from "@/lib/labels";
import {
  addCostAction, cancelReservationAction, changePriceAction, changeStatusAction, coverImageAction, removeImageAction, reserveAction,
  transferAction, uploadDocumentAction, uploadImagesAction, voidCostAction,
} from "../actions";
import { fileUrl } from "@/server/storage";

export const metadata = { title: "Expediente del vehículo" };

const LIFECYCLE = ["ACQUIRED", "RECEIVED", "IN_INSPECTION", "READY_FOR_SALE", "AVAILABLE", "RESERVED", "SOLD", "DELIVERED"] as const;
const DOC_TYPES = { TITLE: "Matrícula / título", CUSTOMS: "Aduanas", INSPECTION: "Inspección", INVOICE: "Factura de compra", INSURANCE: "Seguro", OTHER: "Otro" };

async function VehiclePage(props: { params: Promise<{ id: string }> }) {
  const ctx = await requirePage("vehicles.read");
  const { id } = await props.params;
  const v = await getVehicle(ctx, id);
  const canReserve = can(ctx, "reservations.manage") && SELLABLE.includes(v.status);
  const [branches, customers, suppliers] = await Promise.all([
    can(ctx, "vehicles.transfer") ? allActiveBranches() : Promise.resolve([]),
    canReserve ? customerOptions(ctx) : Promise.resolve([]),
    can(ctx, "vehicles.costs.manage") ? supplierOptions() : Promise.resolve([]),
  ]);
  const activeRes = v.reservations.find((r) => r.status === "ACTIVE");
  const sold = ["SOLD", "DELIVERED"].includes(v.status);
  const transitions = MANUAL_TRANSITIONS[v.status];
  // Estados intermedios se ubican en el paso del flujo principal al que pertenecen.
  const STEP_ALIAS: Partial<Record<string, (typeof LIFECYCLE)[number]>> = { IN_TRANSIT: "ACQUIRED", IN_REPAIR: "IN_INSPECTION", IN_NEGOTIATION: "AVAILABLE" };
  const stepIdx = LIFECYCLE.indexOf(STEP_ALIAS[v.status] ?? (v.status as (typeof LIFECYCLE)[number]));
  const daysInStock = daysBetween(v.receivedAt ?? v.createdAt, v.soldAt ?? new Date());

  return (
    <>
      <PageHeader
        title={`${v.brand.name} ${v.model.name} ${v.year}`}
        back={{ href: "/app/inventario", label: "Inventario" }}
        description={<span className="flex flex-wrap items-center gap-2"><Badge tone={VEHICLE_STATUS_TONE[v.status]}>{VEHICLE_STATUS[v.status]}</Badge><span>{v.code}</span><span className="tnum">VIN {v.vin}</span><span>{v.branch.name}</span>{v.published && <Badge tone="blue">Publicado en la web</Badge>}</span>}
        actions={
          <>
            {can(ctx, "sales.create") && SELLABLE.concat("RESERVED").includes(v.status) && <Link href={`/app/ventas/nueva?vehiculo=${v.id}`} className="btn btn-primary">Registrar venta</Link>}
            {can(ctx, "quotations.manage") && SELLABLE.includes(v.status) && <Link href={`/app/ventas/cotizaciones/nueva?vehiculo=${v.id}`} className="btn btn-secondary">Cotizar</Link>}
            {can(ctx, "vehicles.update") && <Link href={`/app/inventario/${v.id}/editar`} className="btn btn-secondary">Editar datos</Link>}
          </>
        }
      />

      <ol className="mb-5 flex overflow-x-auto rounded-[10px] border border-steel-200 bg-white" aria-label="Ciclo de vida">
        {LIFECYCLE.map((s, i) => {
          const state = stepIdx < 0 ? "todo" : i < stepIdx ? "done" : i === stepIdx ? "now" : "todo";
          return (
            <li key={s} aria-current={state === "now" ? "step" : undefined} className={`min-w-28 flex-1 border-r border-steel-200 px-3 py-2.5 text-[12.5px] last:border-r-0 ${state === "now" ? "bg-brand text-white font-semibold" : state === "done" ? "text-ink" : "text-muted"}`}>
              {s === STEP_ALIAS[v.status] ? VEHICLE_STATUS[v.status] : VEHICLE_STATUS[s]}
            </li>
          );
        })}
      </ol>
      {stepIdx < 0 && <p className="-mt-3 mb-5 text-[12.5px] text-muted">Estado actual fuera del flujo principal: {VEHICLE_STATUS[v.status]}.</p>}

      <section className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label="Precio de venta" value={Number(v.listPrice) ? money(v.listPrice) : "Sin precio"} sub={v.showCosts && v.minPrice ? `Mínimo ${money(v.minPrice)}` : undefined} />
        {v.showCosts && <Stat label="Costo total" value={money(v.totalCost)} sub={`${v.costs.filter((c) => !c.voidedAt).length} partidas`} />}
        {v.showCosts && <Stat label={v.realMargin !== null ? "Ganancia real" : "Margen esperado"} value={money(v.realMargin ?? v.expectedMargin)} tone={Number(v.realMargin ?? v.expectedMargin) < 0 ? "down" : undefined} />}
        <Stat label="Días en inventario" value={num(daysInStock)} sub={v.receivedAt ? `Recibido el ${date(v.receivedAt)}` : "Aún no recibido"} />
        <Stat label="Kilometraje" value={num(v.mileage)} />
      </section>

      <div className="grid gap-5 xl:grid-cols-[1fr_380px]">
        <div className="space-y-5">
          <Panel title="Ficha técnica">
            <DL cols={3} items={[
              ["Marca y modelo", `${v.brand.name} ${v.model.name}`], ["Año", v.year], ["Versión", v.version ?? "—"],
              ["Condición", CONDITION[v.condition]], ["Carrocería", BODY_TYPE[v.bodyType] ?? v.bodyType], ["Combustible", FUEL[v.fuel] ?? v.fuel],
              ["Transmisión", TRANSMISSION[v.transmission] ?? v.transmission], ["Tracción", v.drivetrain ? DRIVETRAIN[v.drivetrain] : "—"], ["Motor", v.engineCc ? `${num(v.engineCc)} cc` : "—"],
              ["Color exterior", v.colorExt ?? "—"], ["Color interior", v.colorInt ?? "—"], ["Puertas", v.doors ?? "—"],
              ["Adquisición", v.purchase ? <Link key="p" className="link" href={`/app/adquisiciones/${v.purchase.id}`}>{v.purchase.number}</Link> : "Registro directo"],
              ["Registrado", date(v.createdAt)], ["Video", v.videoUrl ? <a key="vid" className="link" href={v.videoUrl} target="_blank" rel="noreferrer">Ver video</a> : "—"],
            ]} />
            {v.description && <p className="mt-4 whitespace-pre-line text-[13.5px] text-text">{v.description}</p>}
          </Panel>

          <Panel title={`Fotos (${v.images.length})`}>
            {v.images.length === 0 ? <p className="text-[13px] text-muted">Sin fotos. La primera que subas será la portada.</p> : (
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                {v.images.map((img) => (
                  <li key={img.id} className="overflow-hidden rounded-[8px] border border-steel-200">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={fileUrl(img.storageKey)} alt={`${v.brand.name} ${v.model.name}`} className="aspect-[4/3] w-full object-cover" loading="lazy" />
                    <div className="flex items-center justify-between gap-1 p-1.5">
                      {img.isCover ? <Badge tone="blue">Portada</Badge> : can(ctx, "vehicles.media") && <ActionButton action={coverImageAction} fields={{ imageId: img.id }} size="sm" variant="ghost">Usar de portada</ActionButton>}
                      {can(ctx, "vehicles.media") && <ActionButton action={removeImageAction} fields={{ imageId: img.id }} size="sm" variant="ghost" confirm="¿Quitar esta foto del expediente?">Quitar</ActionButton>}
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {can(ctx, "vehicles.media") && (
              <ActionForm action={uploadImagesAction} className="mt-4 flex flex-wrap items-end gap-3" resetOnSuccess>
                <input type="hidden" name="vehicleId" value={v.id} />
                <div className="flex-1">
                  <label htmlFor="files" className="label">Subir fotos (JPG, PNG, WebP; máx. 8 MB cada una)</label>
                  <input id="files" name="files[]" type="file" multiple accept="image/jpeg,image/png,image/webp,image/avif" className="input" />
                </div>
                <SubmitButton variant="secondary" pendingText="Subiendo…">Subir fotos</SubmitButton>
              </ActionForm>
            )}
          </Panel>

          {v.showCosts && (
            <Panel title="Costos del vehículo" bodyClassName="p-0">
              {v.costs.length === 0 ? <p className="p-4 text-[13px] text-muted">Sin costos registrados.</p> : (
                <table className="table">
                  <thead><tr><th>Fecha</th><th>Categoría</th><th>Descripción</th><th>Proveedor</th><th className="num">Importe</th><th /></tr></thead>
                  <tbody>
                    {v.costs.map((c) => (
                      <tr key={c.id} className={c.voidedAt ? "text-muted line-through" : ""}>
                        <td>{date(c.date)}</td>
                        <td>{COST_CATEGORY[c.category]}</td>
                        <td>{c.description}{c.voidedAt && <span className="block text-[12px] no-underline">Anulado: {c.voidReason}</span>}</td>
                        <td>{c.supplier?.name ?? "—"}</td>
                        <td className="num">{money(c.amount)}</td>
                        <td className="text-right">
                          {!c.voidedAt && !sold && can(ctx, "vehicles.costs.manage") && !c.expenseId && !c.maintenanceOrderId && !c.purchaseCostId && (
                            <details className="text-left">
                              <summary className="cursor-pointer text-[12.5px] text-muted">Anular</summary>
                              <ActionForm action={voidCostAction} className="mt-2 flex gap-2">
                                <input type="hidden" name="costId" value={c.id} />
                                <input name="reason" className="input" placeholder="Motivo" aria-label="Motivo de anulación" required />
                                <SubmitButton variant="danger" size="sm">Anular</SubmitButton>
                              </ActionForm>
                            </details>
                          )}
                          {(c.expenseId || c.maintenanceOrderId || c.purchaseCostId) && <span className="text-[11.5px] text-muted">{c.expenseId ? "Desde gastos" : c.maintenanceOrderId ? "Desde mantenimiento" : "Desde adquisición"}</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot><tr><td colSpan={4} className="font-semibold">Costo total vigente</td><td className="num font-semibold">{money(v.totalCost)}</td><td /></tr></tfoot>
                </table>
              )}
              {can(ctx, "vehicles.costs.manage") && !sold && (
                <ActionForm action={addCostAction} className="grid gap-3 border-t border-steel-200 p-4 sm:grid-cols-6" resetOnSuccess>
                  <input type="hidden" name="vehicleId" value={v.id} />
                  <Select name="category" label="Categoría" options={opts(COST_CATEGORY)} defaultValue="REPAIR" className="sm:col-span-1" />
                  <Field name="description" label="Descripción" required className="sm:col-span-2" />
                  <Field name="amount" label="Importe (RD$)" type="number" step="0.01" min={0} required />
                  <Field name="date" label="Fecha" type="date" defaultValue={inputDate(new Date())} />
                  <Select name="supplierId" label="Proveedor" options={suppliers} placeholder="Ninguno" />
                  <div className="sm:col-span-6 flex justify-end"><SubmitButton variant="secondary">Agregar costo</SubmitButton></div>
                </ActionForm>
              )}
            </Panel>
          )}

          <Panel title="Documentos">
            {v.documents.length === 0 ? <p className="text-[13px] text-muted">Sin documentos en el expediente.</p> : (
              <ul className="divide-y divide-steel-200">
                {v.documents.map((d) => (
                  <li key={d.id} className="flex items-center justify-between py-2 text-[13.5px]">
                    <span><a className="link" href={fileUrl(d.storageKey)} target="_blank" rel="noreferrer">{d.name}</a> <span className="text-muted">({DOC_TYPES[d.type as keyof typeof DOC_TYPES] ?? d.type})</span></span>
                    <span className="text-[12px] text-muted">{date(d.createdAt)}</span>
                  </li>
                ))}
              </ul>
            )}
            {can(ctx, "vehicles.media") && (
              <ActionForm action={uploadDocumentAction} className="mt-4 grid gap-3 sm:grid-cols-4" resetOnSuccess>
                <input type="hidden" name="vehicleId" value={v.id} />
                <Select name="type" label="Tipo" options={Object.entries(DOC_TYPES).map(([value, label]) => ({ value, label }))} />
                <Field name="name" label="Nombre" placeholder="Opcional" />
                <div><label htmlFor="doc-file" className="label">Archivo (PDF o imagen)</label><input id="doc-file" name="file" type="file" accept="application/pdf,image/*" className="input" /></div>
                <div className="flex items-end"><SubmitButton variant="secondary" pendingText="Subiendo…">Agregar documento</SubmitButton></div>
              </ActionForm>
            )}
          </Panel>

          <Panel title="Historial de movimientos" bodyClassName="p-0">
            {v.movements.length === 0 ? <p className="p-4 text-[13px] text-muted">Sin movimientos.</p> : (
              <table className="table">
                <thead><tr><th>Fecha</th><th>Movimiento</th><th>Detalle</th></tr></thead>
                <tbody>
                  {v.movements.map((m) => (
                    <tr key={m.id}>
                      <td className="whitespace-nowrap">{dateTime(m.createdAt)}</td>
                      <td>{MOVEMENT_TYPE[m.type] ?? m.type}</td>
                      <td className="text-text">
                        {m.fromStatus && m.toStatus && <>{VEHICLE_STATUS[m.fromStatus]} a {VEHICLE_STATUS[m.toStatus]}. </>}
                        {m.toBranch && (m.fromBranch ? <>De {m.fromBranch.name} a {m.toBranch.name}. </> : <>En {m.toBranch.name}. </>)}
                        {m.note}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Panel>
        </div>

        <aside className="space-y-5">
          {activeRes && (
            <Panel title="Reserva activa">
              <DL cols={1} items={[
                ["Cliente", <Link key="c" className="link" href={`/app/clientes/${activeRes.customer.id}`}>{activeRes.customer.firstName} {activeRes.customer.lastName}</Link>],
                ["Vence", dateTime(activeRes.expiresAt)],
                ["Depósito declarado", money(activeRes.deposit)],
              ]} />
              <p className="mt-2 text-[12px] text-muted">El depósito se cobra como pago al registrar la venta; la reserva no mueve dinero.</p>
              {can(ctx, "reservations.manage") && (
                <ActionForm action={cancelReservationAction} className="mt-3 flex gap-2">
                  <input type="hidden" name="id" value={activeRes.id} />
                  <input name="note" className="input" placeholder="Motivo (opcional)" aria-label="Motivo" />
                  <SubmitButton variant="danger" size="sm">Cancelar reserva</SubmitButton>
                </ActionForm>
              )}
            </Panel>
          )}

          {canReserve && (
            <Panel title="Reservar para un cliente">
              {customers.length === 0 ? (
                <p className="text-[13px] text-muted">No hay clientes registrados. <Link className="link" href="/app/clientes/nuevo">Crear cliente</Link></p>
              ) : (
                <ActionForm action={reserveAction} className="space-y-3">
                  <input type="hidden" name="vehicleId" value={v.id} />
                  <Select name="customerId" label="Cliente" required options={customers} placeholder="Selecciona…" />
                  <div className="grid grid-cols-2 gap-3">
                    <Field name="hours" label="Horas de reserva" type="number" min={1} placeholder="Según configuración" />
                    <Field name="deposit" label="Depósito (RD$)" type="number" step="0.01" min={0} />
                  </div>
                  <TextArea name="notes" label="Notas" rows={2} />
                  <SubmitButton>Reservar</SubmitButton>
                </ActionForm>
              )}
            </Panel>
          )}

          {can(ctx, "vehicles.status") && transitions.length > 0 && (
            <Panel title="Cambiar estado">
              <ActionForm action={changeStatusAction} className="space-y-3">
                <input type="hidden" name="id" value={v.id} />
                <Select name="to" label="Nuevo estado" options={transitions.map((s) => ({ value: s, label: VEHICLE_STATUS[s] }))} placeholder="Selecciona…" required />
                <Field name="note" label="Nota" />
                <SubmitButton variant="secondary">Cambiar estado</SubmitButton>
              </ActionForm>
              <p className="mt-2 text-[12px] text-muted">Reservado, vendido y entregado cambian solos con reservas, ventas y entregas.</p>
            </Panel>
          )}

          {can(ctx, "vehicles.price") && !sold && (
            <Panel title="Precio">
              <ActionForm action={changePriceAction} className="space-y-3">
                <input type="hidden" name="id" value={v.id} />
                <div className="grid grid-cols-2 gap-3">
                  <Field name="listPrice" label="Precio de venta" type="number" step="0.01" min={0} defaultValue={String(Number(v.listPrice) || "")} required />
                  <Field name="minPrice" label="Precio mínimo" type="number" step="0.01" min={0} defaultValue={v.minPrice ? String(Number(v.minPrice)) : ""} />
                </div>
                <Field name="reason" label="Motivo del cambio" />
                <SubmitButton variant="secondary">Actualizar precio</SubmitButton>
              </ActionForm>
              {v.priceHistory.length > 0 && (
                <ul className="mt-4 space-y-1 border-t border-steel-200 pt-3 text-[12.5px]">
                  {v.priceHistory.map((h) => (
                    <li key={h.id} className="flex justify-between gap-2"><span className="text-muted">{date(h.createdAt)}</span><span className="tnum">{money(h.oldPrice)} a {money(h.newPrice)}</span></li>
                  ))}
                </ul>
              )}
            </Panel>
          )}

          {can(ctx, "vehicles.transfer") && !sold && v.status !== "RESERVED" && branches.length > 1 && (
            <Panel title="Trasladar a otra sucursal">
              <ActionForm action={transferAction} className="space-y-3">
                <input type="hidden" name="id" value={v.id} />
                <Select name="toBranchId" label="Destino" options={branches.filter((b) => b.id !== v.branchId).map((b) => ({ value: b.id, label: b.name }))} required placeholder="Selecciona…" />
                <Field name="note" label="Nota" />
                <SubmitButton variant="secondary">Registrar traslado</SubmitButton>
              </ActionForm>
            </Panel>
          )}

          <Panel title="Ventas y reservas">
            {v.sales.length === 0 && v.reservations.length === 0 ? <Empty title="Sin ventas ni reservas" /> : (
              <ul className="space-y-2 text-[13px]">
                {v.sales.map((s) => (
                  <li key={s.id} className="flex items-center justify-between gap-2">
                    <Link href={`/app/ventas/${s.id}`} className="link">{s.number}</Link>
                    <span className="text-muted">{s.customer.firstName} {s.customer.lastName}</span>
                    <Badge tone={SALE_STATUS_TONE[s.status]}>{SALE_STATUS[s.status]}</Badge>
                  </li>
                ))}
                {v.reservations.map((r) => (
                  <li key={r.id} className="flex items-center justify-between gap-2 text-muted">
                    <span>Reserva {date(r.createdAt)}</span><span>{r.customer.firstName} {r.customer.lastName}</span><span>{RESERVATION_STATUS[r.status]}</span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel title="Mantenimiento" actions={can(ctx, "maintenance.manage") && !sold && <Link href={`/app/mantenimiento/nueva?vehiculo=${v.id}`} className="btn btn-ghost btn-sm">Nueva orden</Link>}>
            {v.maintenance.length === 0 ? <p className="text-[13px] text-muted">Sin órdenes de mantenimiento.</p> : (
              <ul className="space-y-2 text-[13px]">
                {v.maintenance.map((m) => (
                  <li key={m.id} className="flex justify-between gap-2">
                    <Link href={`/app/mantenimiento/${m.id}`} className="link">{m.number}</Link>
                    <span className="truncate text-muted">{m.description}</span>
                    <span>{MAINTENANCE_STATUS[m.status]}</span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </aside>
      </div>
    </>
  );
}

export default erpPage(VehiclePage);
