"use client";

import { useMemo, useState } from "react";
import { ActionForm, Field, Select, SubmitButton, TextArea } from "@/components/ui/form";
import type { ActionState } from "@/server/action";

type O = { value: string; label: string };
type V = O & { price: number };

const fmt = (n: number) => `RD$ ${new Intl.NumberFormat("es-DO", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n)}`;

/** Formulario de cotización o venta con desglose calculado en el navegador (el servidor vuelve a calcular). */
export function DealForm({ kind, action, vehicles, customers, sellers, taxRate, maxDiscountPct, initial }: {
  kind: "quotation" | "sale";
  action: (s: ActionState, fd: FormData) => Promise<ActionState>;
  vehicles: V[]; customers: O[]; sellers: O[]; taxRate: number; maxDiscountPct: number;
  initial: { vehicleId?: string; customerId?: string; opportunityId?: string; quotationId?: string; price?: number; discount?: number };
}) {
  const [vehicleId, setVehicleId] = useState(initial.vehicleId ?? "");
  const [price, setPrice] = useState(String(initial.price ?? vehicles.find((v) => v.value === initial.vehicleId)?.price ?? ""));
  const [discount, setDiscount] = useState(String(initial.discount ?? 0));
  const b = useMemo(() => {
    const p = Number(price) || 0;
    const d = Number(discount) || 0;
    const net = Math.max(0, p - d);
    const tax = Math.round(net * taxRate) / 100;
    return { p, d, net, tax, total: net + tax, pct: p ? (d / p) * 100 : 0 };
  }, [price, discount, taxRate]);

  return (
    <ActionForm action={action} className="grid gap-5 lg:grid-cols-[1fr_320px]">
      {initial.opportunityId && <input type="hidden" name="opportunityId" value={initial.opportunityId} />}
      {initial.quotationId && <input type="hidden" name="quotationId" value={initial.quotationId} />}
      <section className="panel grid gap-4 p-5 sm:grid-cols-2">
        <Select name="vehicleId" label="Vehículo" required options={vehicles} placeholder="Selecciona…" value={vehicleId}
          onChange={(e) => { setVehicleId(e.target.value); const v = vehicles.find((x) => x.value === e.target.value); if (v?.price) setPrice(String(v.price)); }} className="sm:col-span-2" />
        <Select name="customerId" label="Cliente" required options={customers} placeholder="Selecciona…" defaultValue={initial.customerId ?? ""} className="sm:col-span-2" />
        <Field name="price" label="Precio (RD$)" type="number" step="0.01" min={0} required value={price} onChange={(e) => setPrice(e.target.value)} />
        <Field name="discount" label="Descuento (RD$)" type="number" step="0.01" min={0} value={discount} onChange={(e) => setDiscount(e.target.value)}
          hint={b.pct > maxDiscountPct ? `Supera el ${maxDiscountPct}% permitido: requiere autorización de un gerente.` : `Hasta ${maxDiscountPct}% sin autorización.`} />
        {kind === "quotation" ? (
          <>
            <Field name="downPayment" label="Inicial propuesto (RD$)" type="number" step="0.01" min={0} />
            <Field name="validDays" label="Validez (días)" type="number" min={1} max={90} defaultValue="7" />
          </>
        ) : (
          <>
            {sellers.length > 0 && <Select name="sellerId" label="Vendedor" options={sellers} placeholder="Yo" />}
            <Field name="dueDate" label="Fecha límite de pago" type="date" hint="Para la cuenta por cobrar. Por defecto, 30 días." />
          </>
        )}
        <TextArea name="notes" label="Notas" rows={3} className="sm:col-span-2" />
      </section>
      <aside className="panel h-fit p-5">
        <h2 className="panel-title mb-3">Resumen</h2>
        <dl className="space-y-1.5 text-[13.5px]">
          <div className="flex justify-between"><dt className="text-muted">Precio</dt><dd className="tnum">{fmt(b.p)}</dd></div>
          <div className="flex justify-between"><dt className="text-muted">Descuento ({b.pct.toFixed(1)}%)</dt><dd className="tnum">−{fmt(b.d)}</dd></div>
          <div className="flex justify-between"><dt className="text-muted">Subtotal</dt><dd className="tnum">{fmt(b.net)}</dd></div>
          <div className="flex justify-between"><dt className="text-muted">Impuestos ({taxRate}%)</dt><dd className="tnum">{fmt(b.tax)}</dd></div>
          <div className="flex justify-between border-t border-steel-200 pt-2 text-[15px] font-bold"><dt>Total</dt><dd className="tnum">{fmt(b.total)}</dd></div>
        </dl>
        {taxRate === 0 && <p className="mt-2 text-[12px] text-muted">Tasa de impuesto en 0%: configúrala en Administración según indique tu asesor fiscal.</p>}
        <SubmitButton className="mt-4 w-full">{kind === "quotation" ? "Crear cotización" : "Registrar venta"}</SubmitButton>
        {kind === "sale" && <p className="mt-2 text-[12px] text-muted">El vehículo queda vendido, se crea la cuenta por cobrar, el documento interno y la comisión del vendedor.</p>}
      </aside>
    </ActionForm>
  );
}
