import Link from "next/link";
import { erpPage } from "@/components/ui/page";
import { requirePage } from "@/server/auth/next";
import { myBranches, supplierOptions } from "@/server/lookups";
import { db } from "@/server/db";
import { Empty, PageHeader } from "@/components/ui/kit";
import { PurchaseForm } from "./purchase-form";
import { createPurchaseAction } from "../actions";

export const metadata = { title: "Nueva adquisición" };

async function NewPurchasePage(props: { searchParams: Promise<{ proveedor?: string }> }) {
  const ctx = await requirePage("purchases.manage");
  const { proveedor } = await props.searchParams;
  const [suppliers, branches, brands] = await Promise.all([
    supplierOptions(["DEALER", "AUCTION", "INDIVIDUAL", "IMPORTER", "OTHER"]),
    myBranches(ctx),
    db.vehicleBrand.findMany({ orderBy: { name: "asc" }, select: { name: true } }),
  ]);
  return (
    <>
      <PageHeader title="Nueva adquisición" back={{ href: "/app/adquisiciones", label: "Adquisiciones" }}
        description="Se crea en borrador. Al enviarla, si el costo total supera el límite configurado, pasa a aprobación; si no, se aprueba y el vehículo entra al inventario." />
      {suppliers.length === 0 ? (
        <Empty title="Primero registra un proveedor" action={<Link href="/app/proveedores/nuevo" className="btn btn-primary">Nuevo proveedor</Link>}>
          Las adquisiciones se hacen a un proveedor (dealer, subasta, importador o particular).
        </Empty>
      ) : (
        <PurchaseForm action={createPurchaseAction} suppliers={suppliers} branches={branches.map((b) => ({ value: b.id, label: b.name }))} brands={brands.map((b) => b.name)} supplierId={proveedor} />
      )}
    </>
  );
}
export default erpPage(NewPurchasePage);
