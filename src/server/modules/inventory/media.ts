import "server-only";
import { db } from "../../db";
import { audit } from "../../audit";
import { assertBranch, assertCan, type Ctx } from "../../rbac/guard";
import { invalid, notFound } from "../../errors";
import { DOC_TYPES, IMAGE_TYPES, MAX_DOC_BYTES, MAX_IMAGE_BYTES, fileUrl, storeFile } from "../../storage";

async function vehicleFor(ctx: Ctx, vehicleId: string) {
  const v = await db.vehicle.findUnique({ where: { id: vehicleId }, select: { id: true, branchId: true } });
  if (!v) throw notFound("Vehículo");
  assertBranch(ctx, v.branchId);
  return v;
}

export async function uploadVehicleImages(ctx: Ctx, vehicleId: string, files: File[]) {
  assertCan(ctx, "vehicles.media");
  const v = await vehicleFor(ctx, vehicleId);
  const valid = files.filter((f) => f && f.size > 0);
  if (!valid.length) throw invalid("Selecciona al menos una foto.");
  if (valid.length > 30) throw invalid("Máximo 30 fotos por carga.");
  const existing = await db.vehicleImage.count({ where: { vehicleId } });
  const stored = [];
  for (const f of valid) stored.push(await storeFile(f, `vehicles/${vehicleId}/images`, IMAGE_TYPES, MAX_IMAGE_BYTES));
  await db.vehicleImage.createMany({
    data: stored.map((s, i) => ({ vehicleId, storageKey: s.key, url: fileUrl(s.key), sortOrder: existing + i, isCover: existing === 0 && i === 0 })),
  });
  await audit(db, ctx, { action: "upload_images", entity: "vehicle", entityId: vehicleId, branchId: v.branchId, summary: `${stored.length} foto(s)` });
  return stored.length;
}

export async function setCoverImage(ctx: Ctx, imageId: string) {
  assertCan(ctx, "vehicles.media");
  const img = await db.vehicleImage.findUnique({ where: { id: imageId } });
  if (!img) throw notFound("Foto");
  await vehicleFor(ctx, img.vehicleId);
  await db.$transaction([
    db.vehicleImage.updateMany({ where: { vehicleId: img.vehicleId }, data: { isCover: false } }),
    db.vehicleImage.update({ where: { id: imageId }, data: { isCover: true } }),
  ]);
}

export async function removeImage(ctx: Ctx, imageId: string) {
  assertCan(ctx, "vehicles.media");
  const img = await db.vehicleImage.findUnique({ where: { id: imageId } });
  if (!img) throw notFound("Foto");
  const v = await vehicleFor(ctx, img.vehicleId);
  // Las fotos no tienen valor contable: se quitan del expediente (el archivo se conserva en el almacenamiento).
  await db.vehicleImage.delete({ where: { id: imageId } });
  if (img.isCover) {
    const next = await db.vehicleImage.findFirst({ where: { vehicleId: img.vehicleId }, orderBy: { sortOrder: "asc" } });
    if (next) await db.vehicleImage.update({ where: { id: next.id }, data: { isCover: true } });
  }
  await audit(db, ctx, { action: "remove_image", entity: "vehicle", entityId: img.vehicleId, branchId: v.branchId, before: img });
}

export async function uploadVehicleDocument(ctx: Ctx, vehicleId: string, type: string, name: string, file: File) {
  assertCan(ctx, "vehicles.media");
  const v = await vehicleFor(ctx, vehicleId);
  const s = await storeFile(file, `vehicles/${vehicleId}/docs`, DOC_TYPES, MAX_DOC_BYTES);
  const doc = await db.vehicleDocument.create({
    data: { vehicleId, type, name: name || file.name, storageKey: s.key, mimeType: s.mime, sizeBytes: s.size, uploadedById: ctx.userId },
  });
  await audit(db, ctx, { action: "upload_document", entity: "vehicle", entityId: vehicleId, branchId: v.branchId, summary: `${type}: ${doc.name}` });
  return doc;
}
