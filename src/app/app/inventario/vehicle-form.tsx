"use client";

import { useState } from "react";
import { ActionForm, Checkbox, Field, Select, SubmitButton, TextArea } from "@/components/ui/form";
import type { ActionState } from "@/server/action";
import { BODY_TYPE, CONDITION, DRIVETRAIN, FUEL, TRANSMISSION, VEHICLE_STATUS, opts } from "@/lib/labels";

type Brand = { name: string; models: { name: string }[] };
type Values = Partial<Record<string, string | number | boolean | null>>;

const INITIAL_STATUSES = ["ACQUISITION_IN_PROGRESS", "ACQUIRED", "IN_TRANSIT", "RECEIVED", "IN_INSPECTION", "IN_REPAIR", "READY_FOR_SALE", "AVAILABLE"];

export function VehicleForm({ action, brands, branches, values = {}, mode, canPrice }: {
  action: (s: ActionState, fd: FormData) => Promise<ActionState>;
  brands: Brand[];
  branches: { id: string; name: string }[];
  values?: Values;
  mode: "create" | "edit";
  canPrice: boolean;
}) {
  const [brand, setBrand] = useState(String(values.brandName ?? ""));
  const models = brands.find((b) => b.name.toLowerCase() === brand.toLowerCase())?.models ?? [];
  const v = (k: string) => (values[k] === null || values[k] === undefined ? undefined : String(values[k]));

  return (
    <ActionForm action={action} className="space-y-6">
      {mode === "edit" && <input type="hidden" name="id" value={v("id")} />}
      <section className="panel p-5">
        <h2 className="panel-title mb-4">Identificación</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field name="vin" label="VIN o chasis" required defaultValue={v("vin")} className="lg:col-span-2" hint="Se guarda en mayúsculas, sin espacios." autoComplete="off" />
          <Field name="brandName" label="Marca" required list="brands" value={brand} onChange={(e) => setBrand(e.target.value)} autoComplete="off" />
          <Field name="modelName" label="Modelo" required list="models" defaultValue={v("modelName")} autoComplete="off" />
          <datalist id="brands">{brands.map((b) => <option key={b.name} value={b.name} />)}</datalist>
          <datalist id="models">{models.map((m) => <option key={m.name} value={m.name} />)}</datalist>
          <Field name="year" label="Año" type="number" required defaultValue={v("year")} min={1950} />
          <Field name="version" label="Versión o edición" defaultValue={v("version")} />
          <Select name="condition" label="Condición" options={opts(CONDITION)} defaultValue={v("condition") ?? "USED"} />
          <Select name="bodyType" label="Carrocería" required options={opts(BODY_TYPE)} defaultValue={v("bodyType") ?? "SUV"} />
        </div>
      </section>

      <section className="panel p-5">
        <h2 className="panel-title mb-4">Características</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field name="mileage" label="Kilometraje" type="number" min={0} defaultValue={v("mileage") ?? "0"} />
          <Select name="fuel" label="Combustible" options={opts(FUEL)} defaultValue={v("fuel") ?? "GASOLINE"} />
          <Select name="transmission" label="Transmisión" options={opts(TRANSMISSION)} defaultValue={v("transmission") ?? "AUTOMATIC"} />
          <Select name="drivetrain" label="Tracción" options={opts(DRIVETRAIN)} placeholder="Sin indicar" defaultValue={v("drivetrain") ?? ""} />
          <Field name="engineCc" label="Motor (cc)" type="number" min={0} defaultValue={v("engineCc")} />
          <Field name="doors" label="Puertas" type="number" min={1} max={8} defaultValue={v("doors")} />
          <Field name="colorExt" label="Color exterior" defaultValue={v("colorExt")} />
          <Field name="colorInt" label="Color interior" defaultValue={v("colorInt")} />
          <TextArea name="description" label="Descripción comercial" rows={4} defaultValue={v("description")} className="sm:col-span-2 lg:col-span-3" />
          <Field name="videoUrl" label="Enlace de video" type="url" defaultValue={v("videoUrl")} placeholder="https://" />
        </div>
      </section>

      {mode === "create" && (
        <section className="panel p-5">
          <h2 className="panel-title mb-4">Ubicación, estado y precio</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Select name="branchId" label="Sucursal" required options={branches.map((b) => ({ value: b.id, label: b.name }))} defaultValue={branches[0]?.id} />
            <Select name="status" label="Estado inicial" options={INITIAL_STATUSES.map((s) => ({ value: s, label: VEHICLE_STATUS[s] }))} defaultValue="RECEIVED" />
            {canPrice ? (
              <>
                <Field name="listPrice" label="Precio de venta (RD$)" type="number" step="0.01" min={0} defaultValue="0" />
                <Field name="minPrice" label="Precio mínimo (RD$)" type="number" step="0.01" min={0} hint="Límite para negociar sin aprobación." />
              </>
            ) : (
              <p className="text-[13px] text-muted sm:col-span-2">El precio lo fija un usuario con permiso de precios.</p>
            )}
          </div>
          <p className="mt-3 text-[12.5px] text-muted">Los vehículos comprados a un proveedor se registran mejor desde Adquisiciones: así quedan el costo de compra y la cuenta por pagar.</p>
        </section>
      )}

      <section className="panel flex flex-wrap items-center gap-6 p-5">
        <Checkbox name="published" label="Publicar en la página web" defaultChecked={Boolean(values.published)} />
        <Checkbox name="featured" label="Destacar en la portada" defaultChecked={Boolean(values.featured)} />
        <p className="text-[12.5px] text-muted">Solo se muestran en la web los vehículos publicados y en estado disponible, en negociación o reservado.</p>
      </section>

      <div className="flex justify-end gap-2">
        <SubmitButton>{mode === "create" ? "Registrar vehículo" : "Guardar cambios"}</SubmitButton>
      </div>
    </ActionForm>
  );
}
