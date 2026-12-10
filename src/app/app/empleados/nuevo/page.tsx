import { erpPage } from "@/components/ui/page";
import { requirePage } from "@/server/auth/next";
import { PageHeader, Panel } from "@/components/ui/kit";
import { ActionForm, SubmitButton } from "@/components/ui/form";
import { EmployeeFields } from "../employee-fields";
import { employeeLookups } from "../lookups";
import { createEmployeeAction } from "../actions";

export const metadata = { title: "Nuevo empleado" };

async function NewEmployeePage() {
  const ctx = await requirePage("hr.manage");
  const lk = await employeeLookups(ctx);
  return (
    <>
      <PageHeader title="Nuevo empleado" back={{ href: "/app/empleados", label: "Empleados" }} />
      <Panel className="max-w-3xl">
        <ActionForm action={createEmployeeAction} className="grid gap-3 sm:grid-cols-2">
          <EmployeeFields {...lk} v={{ branchId: lk.branches[0]?.value }} />
          <div className="sm:col-span-2"><SubmitButton>Registrar empleado</SubmitButton></div>
        </ActionForm>
      </Panel>
    </>
  );
}
export default erpPage(NewEmployeePage);
