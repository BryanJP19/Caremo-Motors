import { erpPage } from "@/components/ui/page";
import { requirePage } from "@/server/auth/next";
import { can } from "@/server/rbac/guard";
import { sellers } from "@/server/modules/crm/service";
import { myBranches } from "@/server/lookups";
import { PageHeader } from "@/components/ui/kit";
import { CustomerForm } from "../customer-form";
import { createCustomerAction } from "../../crm/actions";

export const metadata = { title: "Nuevo cliente" };

async function NewCustomerPage() {
  const ctx = await requirePage("customers.manage");
  const [team, branches] = await Promise.all([can(ctx, "leads.assign") ? sellers(ctx) : Promise.resolve([]), myBranches(ctx)]);
  return (
    <>
      <PageHeader title="Nuevo cliente" back={{ href: "/app/clientes", label: "Clientes" }} description="Antes de crearlo se buscan clientes con el mismo documento, teléfono o correo para evitar duplicados." />
      <CustomerForm action={createCustomerAction} mode="create" showDocument owners={team.map((u) => ({ value: u.id, label: u.name }))} branches={branches.map((b) => ({ value: b.id, label: b.name }))} />
    </>
  );
}
export default erpPage(NewCustomerPage);
