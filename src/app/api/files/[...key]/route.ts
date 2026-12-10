import { db } from "@/server/db";
import { getCtx } from "@/server/auth/next";
import { can, type Ctx } from "@/server/rbac/guard";
import { readStoredFile } from "@/server/storage";
import { PUBLIC_STATUSES } from "@/server/modules/inventory/vehicles";

/**
 * Sirve archivos almacenados. Solo entrega archivos registrados en la base de datos:
 * - Foto de un vehículo publicado y visible en la web: pública.
 * - Cualquier otra foto o documento: requiere sesión, permiso de inventario y acceso a la sucursal.
 */
export async function GET(_req: Request, ctxArg: { params: Promise<{ key: string[] }> }) {
  const { key: parts } = await ctxArg.params;
  const key = parts.map(decodeURIComponent).join("/");
  if (!key || key.includes("..")) return notFound();

  const image = await db.vehicleImage.findFirst({ where: { storageKey: key }, select: { vehicle: { select: { branchId: true, published: true, status: true } } } });
  const doc = image ? null : await db.vehicleDocument.findFirst({ where: { storageKey: key }, select: { vehicle: { select: { branchId: true } } } });
  if (!image && !doc) return notFound();

  const isPublic = !!image && image.vehicle.published && PUBLIC_STATUSES.includes(image.vehicle.status);
  if (!isPublic) {
    const ctx = await getCtx();
    const branchId = (image ?? doc)!.vehicle.branchId;
    if (!ctx || !can(ctx, "vehicles.read") || !inBranch(ctx, branchId)) return notFound();
  }

  const file = await readStoredFile(key);
  if (!file) return notFound();
  return new Response(new Uint8Array(file.body), {
    headers: {
      "Content-Type": file.mime,
      "Content-Length": String(file.body.length),
      "X-Content-Type-Options": "nosniff",
      "Content-Disposition": "inline",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'",
      "Cache-Control": isPublic ? "public, max-age=3600" : "private, max-age=300",
    },
  });
}

function inBranch(ctx: Ctx, branchId: string) {
  return ctx.allBranches || ctx.branchIds.includes(branchId);
}

function notFound() {
  return new Response("No encontrado", { status: 404 });
}
