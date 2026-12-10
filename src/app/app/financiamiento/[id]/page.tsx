import Link from "next/link";
import { erpPage } from "@/components/ui/page";
import { requirePage } from "@/server/auth/next";
import { can } from "@/server/rbac/guard";
import { getFinancing } from "@/server/modules/financing/service";
import { Badge, DL, PageHeader, Panel } from "@/components/ui/kit";
import { ActionForm, Field, Select, SubmitButton } from "@/components/ui/form";
import { date, money, phone } from "@/lib/format";
import { FINANCING_STATUS, FINANCING_STATUS_TONE } from "@/lib/labels";
import { financingStatusAction } from "../actions";

export const metadata = { title: "Solicitud de financiamiento" };

const NEXT: Record<string, string[]> = {
  DRAFT: ["SUBMITTED", "CANCELLED"], SUBMITTED: ["IN_REVIEW", "APPROVED", "REJECTED", "CANCELLED"],
  IN_REVIEW: ["APPROVED", "REJECTED", "CANCELLED"], APPROVED: ["DISBURSED", "CANCELLED"],
};

async function FinancingDetail(props: { params: Promise<{ id: string }> }) {
  const ctx = await requirePage("financing.read");
  const { id } = await props.params;
  const f = await getFinancing(ctx, id);
  const next = NEXT[f.status] ?? [];
  const name = f.customer.companyName || `${f.customer.firstName} ${f.customer.lastName ?? ""}`.trim();
  return (
    <>
      <PageHeader title={`Financiamiento de ${name}`} back={{ href: "/app/financiamiento", label: "Financiamiento" }}
        description={<span className="flex items-center gap-2"><Badge tone={FINANCING_STATUS_TONE[f.status]}>{FINANCING_STATUS[f.status]}</Badge>Creada el {date(f.createdAt)}</span>} />
      <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
        <div className="space-y-5">
          <Panel title="Condiciones simuladas">
            <DL cols={3} items={[
              ["Cliente", <Link key="c" className="link" href={`/app/clientes/${f.customerId}`}>{name}</Link>],
              ["Teléfono", phone(f.customer.phone)],
              ["Vehículo", <Link key="v" className="link" href={`/app/inventario/${f.vehicleId}`}>{f.vehicle.brand.name} {f.vehicle.model.name} {f.vehicle.year}</Link>],
              ["Precio", money(f.price)], ["Inicial", money(f.downPayment)], ["A financiar", money(f.amount)],
              ["Tasa anual", `${Number(f.annualRate)}%`], ["Plazo", `${f.termMonths} meses`], ["Tipo", f.method === "FRENCH" ? "Cuota fija" : "Capital constante"],
              ["Cuota estimada", <b key="q">{money(f.monthlyPayment)}</b>], ["Intereses estimados", money(f.schedule.totalInterest)], ["Entidad", f.institution?.name ?? "Por definir"],
              ["Enviada", date(f.submittedAt)], ["Decisión", date(f.decisionAt)], ["Venta", f.sale ? <Link key="s" className="link" href={`/app/ventas/${f.sale.id}`}>{f.sale.number}</Link> : "—"],
            ]} />
            <p className="mt-3 text-[12px] text-muted">Cifras estimadas. La entidad confirma tasa, seguros y cuota definitiva al aprobar.</p>
          </Panel>
          {f.notes && <Panel title="Notas del expediente"><p className="whitespace-pre-line text-[13.5px]">{f.notes}</p></Panel>}
          <Panel title="Tabla de amortización estimada" bodyClassName="p-0">
            <div className="max-h-[420px] overflow-auto"><table className="table">
              <thead><tr><th>#</th><th className="num">Cuota</th><th className="num">Interés</th><th className="num">Capital</th><th className="num">Saldo</th></tr></thead>
              <tbody>{f.schedule.rows.map((r) => <tr key={r.n}><td>{r.n}</td><td className="num">{money(r.payment)}</td><td className="num">{money(r.interest)}</td><td className="num">{money(r.principal)}</td><td className="num">{money(r.balance)}</td></tr>)}</tbody>
            </table></div>
          </Panel>
        </div>
        <aside className="space-y-5">
          {can(ctx, "financing.manage") && next.length > 0 && (
            <Panel title="Avanzar la solicitud">
              <ActionForm action={financingStatusAction} className="space-y-3">
                <input type="hidden" name="id" value={f.id} />
                <Select name="to" label="Nuevo estado" options={next.map((k) => ({ value: k, label: FINANCING_STATUS[k] }))} />
                <Field name="note" label="Nota" placeholder="Respuesta de la entidad, documentos pendientes…" />
                <Field name="nextActionAt" label="Próximo seguimiento" type="date" />
                <SubmitButton>Actualizar</SubmitButton>
              </ActionForm>
            </Panel>
          )}
          {f.nextActionAt && <Panel title="Próximo seguimiento"><p className="text-[14px] font-semibold">{date(f.nextActionAt)}</p></Panel>}
        </aside>
      </div>
    </>
  );
}
export default erpPage(FinancingDetail);
