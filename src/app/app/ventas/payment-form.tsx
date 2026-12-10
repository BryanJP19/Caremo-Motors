"use client";

import { useState } from "react";
import { ActionForm, Checkbox, Field, Select, SubmitButton } from "@/components/ui/form";
import type { ActionState } from "@/server/action";
import { PAYMENT_METHOD, opts } from "@/lib/labels";

type O = { value: string; label: string };

export function PaymentForm({ action, saleId, balance, registers, banks }: {
  action: (s: ActionState, fd: FormData) => Promise<ActionState>; saleId: string; balance: number; registers: O[]; banks: O[];
}) {
  const [method, setMethod] = useState("TRANSFER");
  return (
    <ActionForm action={action} className="space-y-3" resetOnSuccess>
      <input type="hidden" name="saleId" value={saleId} />
      <div className="grid grid-cols-2 gap-3">
        <Field name="amount" label="Monto (RD$)" type="number" step="0.01" min={0} max={balance} required defaultValue={String(balance)} />
        <Select name="method" label="Método" options={opts(PAYMENT_METHOD)} value={method} onChange={(e) => setMethod(e.target.value)} />
      </div>
      {method === "CASH" && (registers.length ? <Select name="cashRegisterId" label="Caja" options={registers} required /> : <p className="text-[12.5px] text-signal">No hay cajas disponibles en tu sucursal.</p>)}
      {!["CASH", "TRADE_IN"].includes(method) && (banks.length ? <Select name="bankAccountId" label="Cuenta bancaria de destino" options={banks} required /> : <p className="text-[12.5px] text-signal">Registra una cuenta bancaria en Finanzas.</p>)}
      {method === "TRADE_IN" && <p className="text-[12.5px] text-muted">El vehículo recibido no mueve dinero: regístralo luego en inventario como adquisición.</p>}
      <Field name="reference" label="Referencia" placeholder="Nº de transferencia, cheque, aprobación…" />
      <Checkbox name="isDownPayment" label="Es el pago inicial" />
      <SubmitButton>Registrar pago</SubmitButton>
    </ActionForm>
  );
}
