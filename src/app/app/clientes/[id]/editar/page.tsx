import { erpPage } from "@/components/ui/page";
import { requirePage } from "@/server/auth/next";
import { can } from "@/server/rbac/guard";
import { getCustomer360, sellers } from "@/server/modules/crm/service";
import { PageHeader } from "@/components/ui/kit";
import { CustomerForm } from "../../customer-form";
import { updateCustomerAction } from "../../../crm/actions";

export const metadata = { title: "Editar cliente" };

async function EditCustomerPage(props: { params: Promise<{ id: string }> }) {
  const ctx = await requirePage("customers.manage");
  const { id } = await props.params;
  const [c, team] = await Promise.all([getCustomer360(ctx, id), can(ctx, "leads.assign") ? sellers(ctx) : Promise.resolve([])]);
  return (
    <>
      <PageHeader title={`Editar ${c.firstName} ${c.lastName ?? ""}`} back={{ href: `/app/clientes/${id}`, label: "Perfil del cliente" }} />
      <CustomerForm action={updateCustomerAction} mode="edit" showDocument={c.showPii} owners={team.map((u) => ({ value: u.id, label: u.name }))} branches={[]}
        values={{
          id: c.id, type: c.type, firstName: c.firstName, lastName: c.lastName, companyName: c.companyName, documentType: c.documentType,
          documentNumber: c.showPii ? c.documentNumber : null, phone: c.phone, phoneAlt: c.phoneAlt, email: c.email, address: c.address, city: c.city,
          province: c.province, preferredContact: c.preferredContact, source: c.source, ownerId: c.ownerId, notes: c.notes, marketingConsent: c.marketingConsent,
        }} />
    </>
  );
}
export default erpPage(EditCustomerPage);
