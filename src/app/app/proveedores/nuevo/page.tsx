import { erpPage } from "@/components/ui/page";
import { requirePage } from "@/server/auth/next";
import { PageHeader, Panel } from "@/components/ui/kit";
import { SupplierForm } from "../supplier-form";
import { createSupplierAction } from "../actions";

export const metadata = { title: "Nuevo proveedor" };

async function NewSupplierPage() {
  await requirePage("suppliers.manage");
  return (
    <>
      <PageHeader title="Nuevo proveedor" back={{ href: "/app/proveedores", label: "Proveedores" }} />
      <Panel><SupplierForm action={createSupplierAction} submit="Crear proveedor" /></Panel>
    </>
  );
}
export default erpPage(NewSupplierPage);
