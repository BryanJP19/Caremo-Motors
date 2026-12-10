import { Field, Select, TextArea } from "@/components/ui/form";

type O = { value: string; label: string };
export type EmployeeValues = {
  firstName?: string; lastName?: string; documentId?: string | null; email?: string | null; phone?: string | null; branchId?: string;
  departmentId?: string | null; position?: string; hireDate?: string; contractType?: string | null; commissionPct?: string; userId?: string | null; notes?: string | null;
};

/** Campos compartidos por el alta y la edición de empleados. */
export function EmployeeFields({ v = {}, branches, departments, users }: { v?: EmployeeValues; branches: O[]; departments: O[]; users: O[] }) {
  return (
    <>
      <Field name="firstName" label="Nombre" defaultValue={v.firstName} required />
      <Field name="lastName" label="Apellido" defaultValue={v.lastName} required />
      <Field name="documentId" label="Cédula" defaultValue={v.documentId ?? ""} placeholder="001-0000000-0" />
      <Field name="position" label="Puesto" defaultValue={v.position} required />
      <Field name="email" label="Correo" type="email" defaultValue={v.email ?? ""} />
      <Field name="phone" label="Teléfono" defaultValue={v.phone ?? ""} />
      <Select name="branchId" label="Sucursal" options={branches} defaultValue={v.branchId} required />
      <Select name="departmentId" label="Departamento" options={departments} placeholder="Sin departamento" defaultValue={v.departmentId ?? ""} />
      <Field name="hireDate" label="Fecha de ingreso" type="date" defaultValue={v.hireDate} />
      <Select name="contractType" label="Contrato" options={[{ value: "Indefinido", label: "Indefinido" }, { value: "Temporal", label: "Temporal" }, { value: "Por obra", label: "Por obra" }]} placeholder="Sin especificar" defaultValue={v.contractType ?? ""} />
      <Field name="commissionPct" label="Comisión por venta (%)" type="number" step="0.01" min="0" max="50" defaultValue={v.commissionPct} hint="Vacío: se usa la comisión general de la configuración." />
      <Select name="userId" label="Usuario del sistema" options={users} placeholder="Sin acceso al sistema" defaultValue={v.userId ?? ""} hint="Vincula ventas y comisiones al empleado." />
      <TextArea name="notes" label="Notas" rows={3} defaultValue={v.notes ?? ""} className="sm:col-span-2" />
    </>
  );
}
