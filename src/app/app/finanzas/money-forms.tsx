"use client";

import { useState } from "react";
import { ActionForm, Field, Select, SubmitButton } from "@/components/ui/form";
import type { ActionState } from "@/server/action";
import { COST_CATEGORY, opts } from "@/lib/labels";

type O = { value: string; label: string };
type A = (s: ActionState, fd: FormData) => Promise<ActionState>;

function Target({ via, registers, banks, prefix = "" }: { via: "CASH" | "BANK"; registers: O[]; banks: O[]; prefix?: string }) {
  const cr = prefix ? `${prefix}CashRegisterId` : "cashRegisterId";
  const ba = prefix ? `${prefix}BankAccountId` : "bankAccountId";
  if (via === "CASH") return registers.length ? <Select name={cr} label="Caja" options={registers} required /> : <p className="text-[12.5px] text-signal">No hay cajas en tus sucursales.</p>;
  return banks.length ? <Select name={ba} label="Cuenta bancaria" options={banks} required /> : <p className="text-[12.5px] text-signal">Registra primero una cuenta bancaria.</p>;
}

const VIA = [{ value: "CASH", label: "Caja (efectivo)" }, { value: "BANK", label: "Cuenta bancaria" }];

export function MovementForm({ action, registers, banks }: { action: A; registers: O[]; banks: O[] }) {
  const [via, setVia] = useState<"CASH" | "BANK">(registers.length ? "CASH" : "BANK");
  return (
    <ActionForm action={action} className="space-y-3" resetOnSuccess>
      <div className="grid grid-cols-2 gap-3">
        <Select name="direction" label="Tipo" options={[{ value: "IN", label: "Entrada" }, { value: "OUT", label: "Salida" }]} />
        <Select name="kind" label="Naturaleza" options={[{ value: "INCOME", label: "Ingreso o egreso" }, { value: "ADJUSTMENT", label: "Ajuste" }]} />
      </div>
      <Select name="_via" label="Afecta a" options={VIA} value={via} onChange={(e) => setVia(e.target.value as "CASH" | "BANK")} />
      <Target via={via} registers={registers} banks={banks} />
      <Field name="amount" label="Monto (RD$)" type="number" step="0.01" min="0.01" required />
      <Field name="description" label="Descripción" required />
      <Field name="reference" label="Referencia" hint="Número de recibo, cheque o transferencia." />
      <SubmitButton>Registrar movimiento</SubmitButton>
    </ActionForm>
  );
}

export function TransferForm({ action, registers, banks }: { action: A; registers: O[]; banks: O[] }) {
  const [from, setFrom] = useState<"CASH" | "BANK">(registers.length ? "CASH" : "BANK");
  const [to, setTo] = useState<"CASH" | "BANK">("BANK");
  return (
    <ActionForm action={action} className="space-y-3" resetOnSuccess>
      <Select name="_from" label="Origen" options={VIA} value={from} onChange={(e) => setFrom(e.target.value as "CASH" | "BANK")} />
      <Target via={from} registers={registers} banks={banks} prefix="from" />
      <Select name="_to" label="Destino" options={VIA} value={to} onChange={(e) => setTo(e.target.value as "CASH" | "BANK")} />
      <Target via={to} registers={registers} banks={banks} prefix="to" />
      <Field name="amount" label="Monto (RD$)" type="number" step="0.01" min="0.01" required />
      <Field name="description" label="Descripción" placeholder="Depósito del efectivo del día" />
      <SubmitButton>Registrar transferencia</SubmitButton>
    </ActionForm>
  );
}

export function ExpenseForm({ action, registers, banks, categories, costCenters, suppliers, branches, vehicles, today }: {
  action: A; registers: O[]; banks: O[]; categories: O[]; costCenters: O[]; suppliers: O[]; branches: O[]; vehicles: O[]; today: string;
}) {
  const [pay, setPay] = useState("BANK");
  const [vehicle, setVehicle] = useState("");
  return (
    <ActionForm action={action} className="grid gap-3 sm:grid-cols-2" resetOnSuccess>
      <Field name="description" label="Descripción" required className="sm:col-span-2" />
      <Field name="amount" label="Monto (RD$)" type="number" step="0.01" min="0.01" required />
      <Field name="date" label="Fecha" type="date" defaultValue={today} required />
      <Select name="categoryId" label="Categoría" options={categories} placeholder="Selecciona" required />
      <Select name="costCenterId" label="Centro de costo" options={costCenters} placeholder="Sin centro de costo" />
      <Select name="branchId" label="Sucursal" options={branches} required />
      <Select name="supplierId" label="Proveedor" options={suppliers} placeholder={pay === "LATER" ? "Selecciona" : "Sin proveedor"} required={pay === "LATER"} />
      <Select name="vehicleId" label="Imputar a un vehículo" options={vehicles} placeholder="No es de un vehículo" value={vehicle} onChange={(e) => setVehicle(e.target.value)} hint="Suma el gasto al costo real del vehículo." />
      {vehicle && <Select name="vehicleCostCategory" label="Tipo de costo" options={opts(COST_CATEGORY)} />}
      <Select name="payNow" label="Pago" value={pay} onChange={(e) => setPay(e.target.value)} options={[{ value: "BANK", label: "Pagado desde banco" }, { value: "CASH", label: "Pagado en efectivo" }, { value: "LATER", label: "Por pagar (crea cuenta por pagar)" }]} />
      {pay === "LATER" ? <Field name="dueDate" label="Vence" type="date" /> : <Target via={pay === "CASH" ? "CASH" : "BANK"} registers={registers} banks={banks} />}
      <Field name="reference" label="Referencia o NCF del proveedor" />
      <div className="sm:col-span-2"><SubmitButton>Registrar gasto</SubmitButton></div>
    </ActionForm>
  );
}

export function PayPayableForm({ action, payableId, balance, registers, banks }: { action: A; payableId: string; balance: number; registers: O[]; banks: O[] }) {
  const [method, setMethod] = useState("TRANSFER");
  return (
    <ActionForm action={action} className="grid gap-2 sm:grid-cols-[repeat(4,minmax(0,1fr))_auto] sm:items-end">
      <input type="hidden" name="payableId" value={payableId} />
      <Field name="amount" label="Monto (RD$)" type="number" step="0.01" min="0.01" max={balance} defaultValue={balance} required />
      <Select name="method" label="Método" value={method} onChange={(e) => setMethod(e.target.value)} options={[{ value: "TRANSFER", label: "Transferencia" }, { value: "CHECK", label: "Cheque" }, { value: "CARD", label: "Tarjeta" }, { value: "CASH", label: "Efectivo" }]} />
      <Target via={method === "CASH" ? "CASH" : "BANK"} registers={registers} banks={banks} />
      <Field name="reference" label="Referencia" />
      <SubmitButton>Pagar</SubmitButton>
    </ActionForm>
  );
}
