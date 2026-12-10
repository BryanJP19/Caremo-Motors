import { erpPage } from "@/components/ui/page";
import { requirePage } from "@/server/auth/next";
import { getVehicle } from "@/server/modules/inventory/vehicles";
import { brandNames } from "@/server/lookups";
import { PageHeader } from "@/components/ui/kit";
import { VehicleForm } from "../../vehicle-form";
import { updateVehicleAction } from "../../actions";

export const metadata = { title: "Editar vehículo" };

async function EditVehiclePage(props: { params: Promise<{ id: string }> }) {
  const ctx = await requirePage("vehicles.update");
  const { id } = await props.params;
  const [v, brands] = await Promise.all([getVehicle(ctx, id), brandNames()]);
  return (
    <>
      <PageHeader title={`Editar ${v.brand.name} ${v.model.name} ${v.year}`} back={{ href: `/app/inventario/${id}`, label: v.code }} description="El precio, el estado y la sucursal se cambian desde el expediente para que quede su historial." />
      <VehicleForm
        action={updateVehicleAction}
        brands={brands}
        branches={[]}
        mode="edit"
        canPrice={false}
        values={{
          id: v.id, vin: v.vin, brandName: v.brand.name, modelName: v.model.name, year: v.year, version: v.version, condition: v.condition,
          bodyType: v.bodyType, mileage: v.mileage, fuel: v.fuel, transmission: v.transmission, drivetrain: v.drivetrain, engineCc: v.engineCc,
          doors: v.doors, colorExt: v.colorExt, colorInt: v.colorInt, description: v.description, videoUrl: v.videoUrl, published: v.published, featured: v.featured,
        }}
      />
    </>
  );
}

export default erpPage(EditVehiclePage);
