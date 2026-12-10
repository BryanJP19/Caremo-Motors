"use client";

import { ActionForm, Field, Select, SubmitButton, TextArea } from "@/components/ui/form";
import type { ActionState } from "@/server/action";
import { CONDITION, opts } from "@/lib/labels";

type O = { value: string; label: string };

export function PurchaseForm({ action, suppliers, branches, brands, supplierId }: {
  action: (s: ActionState, fd: FormData) => Promise<ActionState>; suppliers: O[]; branches: O[]; brands: string[]; supplierId?: string;
}) {
  return (
    <ActionForm action={action} className="space-y-5">
      <section className="panel grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4">
        <h2 className="panel-title sm:col-span-2 lg:col-span-4">Proveedor y destino</h2>
        <Select name="supplierId" label="Proveedor" required options={suppliers} placeholder="Selecciona…" defaultValue={supplierId ?? ""} className="lg:col-span-2" />
        <Select name="branchId" label="Sucursal de destino" required options={branches} defaultValue={branches[0]?.value} />
      </section>
      <section className="panel grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4">
        <h2 className="panel-title sm:col-span-2 lg:col-span-4">Vehículo</h2>
        <Field name="vin" label="VIN o chasis" required className="lg:col-span-2" autoComplete="off" />
        <Field name="brandName" label="Marca" required list="p-brands" autoComplete="off" />
        <datalist id="p-brands">{brands.map((b) => <option key={b} value={b} />)}</datalist>
        <Field name="modelName" label="Modelo" required />
        <Field name="year" label="Año" type="number" required />
        <Field name="version" label="Versión" />
        <Field name="mileage" label="Kilometraje" type="number" min={0} />
        <Field name="colorExt" label="Color" />
        <Select name="condition" label="Condición" options={opts(CONDITION)} defaultValue="USED" />
      </section>
      <section className="panel grid gap-4 p-5 sm:grid-cols-3">
        <h2 className="panel-title sm:col-span-3">Negociación</h2>
        <Field name="askingPrice" label="Precio pedido (RD$)" type="number" step="0.01" min={0} />
        <Field name="offeredPrice" label="Precio ofertado (RD$)" type="number" step="0.01" min={0} />
        <Field name="agreedPrice" label="Precio acordado (RD$)" type="number" step="0.01" min={0} required />
        <TextArea name="evaluation" label="Evaluación del vehículo" rows={4} className="sm:col-span-3" hint="Estado mecánico, carrocería, documentos, observaciones de la inspección." />
      </section>
      <div className="flex justify-end"><SubmitButton>Crear adquisición en borrador</SubmitButton></div>
    </ActionForm>
  );
}
