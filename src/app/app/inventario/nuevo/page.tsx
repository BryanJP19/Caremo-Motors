import { erpPage } from "@/components/ui/page";
import { requirePage } from "@/server/auth/next";
import { can } from "@/server/rbac/guard";
import { brandNames, myBranches } from "@/server/lookups";
import { PageHeader } from "@/components/ui/kit";
import { VehicleForm } from "../vehicle-form";
import { createVehicleAction } from "../actions";

export const metadata = { title: "Registrar vehículo" };

async function NewVehiclePage() {
  const ctx = await requirePage("vehicles.create");
  const [brands, branches] = await Promise.all([brandNames(), myBranches(ctx)]);
  return (
    <>
      <PageHeader title="Registrar vehículo" back={{ href: "/app/inventario", label: "Inventario" }} description="Crea el expediente del vehículo. Después podrás agregar costos, fotos y documentos." />
      <VehicleForm action={createVehicleAction} brands={brands} branches={branches} mode="create" canPrice={can(ctx, "vehicles.price")} />
    </>
  );
}

export default erpPage(NewVehiclePage);
