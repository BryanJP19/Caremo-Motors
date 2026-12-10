import Link from "next/link";
import { erpPage } from "@/components/ui/page";
import { requirePage } from "@/server/auth/next";
import { can } from "@/server/rbac/guard";
import { listFinancing } from "@/server/modules/financing/service";
import { db } from "@/server/db";
import { Badge, Empty, PageHeader, Panel, Tabs } from "@/components/ui/kit";
import { ActionForm, Field, Select, SubmitButton } from "@/components/ui/form";
import { FinancingSimulator } from "@/components/financing/simulator";
import { date, money } from "@/lib/format";
import { FINANCING_STATUS, FINANCING_STATUS_TONE } from "@/lib/labels";
import { createInstitutionAction } from "./actions";

export const metadata = { title: "Financiamiento" };

const INST_TYPE: Record<string, string> = { BANK: "Banco", COOPERATIVE: "Cooperativa", FINANCIERA: "Financiera" };

async function FinancingPage(props: { searchParams: Promise<{ estado?: string }> }) {
  const ctx = await requirePage("financing.read");
  const { estado = "" } = await props.searchParams;
  const [all, institutions] = await Promise.all([listFinancing(ctx), db.financialInstitution.findMany({ where: { active: true }, orderBy: { name: "asc" } })]);
  const rows = estado ? all.filter((f) => f.status === estado) : all;
  const manage = can(ctx, "financing.manage");
  return (
    <>
      <PageHeader title="Financiamiento" description="Solicitudes ante bancos, cooperativas y financieras. El dealer gestiona el expediente; la aprobación es de la entidad."
        actions={manage && <Link href="/app/financiamiento/nueva" className="btn btn-primary">Nueva solicitud</Link>} />
      <div className="grid gap-5 xl:grid-cols-[1fr_400px]">
        <div>
          <Tabs active={estado} tabs={[{ key: "", label: "Todas", href: "/app/financiamiento", count: all.length }, ...Object.entries(FINANCING_STATUS).map(([k, l]) => ({ key: k, label: l, href: `/app/financiamiento?estado=${k}`, count: all.filter((f) => f.status === k).length }))]} />
          {rows.length === 0 ? <Empty title="No hay solicitudes en esta vista" /> : (
            <div className="panel overflow-x-auto"><table className="table">
              <thead><tr><th>Fecha</th><th>Cliente</th><th>Vehículo</th><th>Entidad</th><th className="num">A financiar</th><th className="num">Cuota</th><th>Estado</th></tr></thead>
              <tbody>{rows.map((f) => (
                <tr key={f.id}>
                  <td><Link className="link" href={`/app/financiamiento/${f.id}`}>{date(f.createdAt)}</Link></td>
                  <td>{f.customer.firstName} {f.customer.lastName}</td>
                  <td>{f.vehicle.brand.name} {f.vehicle.model.name} {f.vehicle.year}</td>
                  <td>{f.institution?.name ?? "Sin asignar"}</td>
                  <td className="num">{money(f.amount)}</td>
                  <td className="num">{money(f.monthlyPayment)}<div className="text-[12px] text-muted">{f.termMonths} meses, {Number(f.annualRate)}%</div></td>
                  <td><Badge tone={FINANCING_STATUS_TONE[f.status]}>{FINANCING_STATUS[f.status]}</Badge></td>
                </tr>
              ))}</tbody>
            </table></div>
          )}
        </div>
        <aside className="space-y-5">
          <Panel title="Simulador"><FinancingSimulator compact /></Panel>
          <Panel title="Entidades financieras">
            {institutions.length === 0 ? <p className="text-[13px] text-muted">Aún no hay entidades registradas.</p> : (
              <ul className="divide-y divide-steel-100 text-[13.5px]">{institutions.map((i) => (
                <li key={i.id} className="flex justify-between gap-2 py-2"><span>{i.name}<span className="block text-[12px] text-muted">{INST_TYPE[i.type] ?? i.type}{i.contactName ? `, ${i.contactName}` : ""}</span></span>{i.defaultRate && <span className="figure">{Number(i.defaultRate)}%</span>}</li>
              ))}</ul>
            )}
            {manage && (
              <details className="mt-3"><summary className="cursor-pointer text-[13px] font-semibold text-brand">Agregar entidad</summary>
                <ActionForm action={createInstitutionAction} className="mt-3 space-y-3" resetOnSuccess>
                  <Field name="name" label="Nombre" required />
                  <Select name="type" label="Tipo" options={Object.entries(INST_TYPE).map(([value, label]) => ({ value, label }))} />
                  <Field name="contactName" label="Oficial de contacto" />
                  <Field name="phone" label="Teléfono" />
                  <Field name="email" label="Correo" type="email" />
                  <Field name="defaultRate" label="Tasa de referencia (%)" type="number" step="0.01" />
                  <SubmitButton>Registrar entidad</SubmitButton>
                </ActionForm>
              </details>
            )}
          </Panel>
        </aside>
      </div>
    </>
  );
}
export default erpPage(FinancingPage);
