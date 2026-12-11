import "server-only";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { get as blobGet, put as blobPut } from "@vercel/blob";
import { invalid } from "./errors";

/**
 * Almacenamiento de archivos.
 * - STORAGE_DRIVER=local (desarrollo): disco en ./uploads. NO usar en Vercel (disco efímero).
 * - STORAGE_DRIVER=blob (Vercel): Vercel Blob en un almacén PRIVADO, con BLOB_READ_WRITE_TOKEN
 *   (Vercel la crea al conectar el almacén al proyecto).
 * - STORAGE_DRIVER=supabase (producción): Supabase Storage, con SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY.
 *   Bucket privado "caremo" (SUPABASE_BUCKET).
 * En todos los casos el archivo se sirve a través de /api/files,
 *   que comprueba permisos para documentos; las fotos de vehículos publicados son públicas.
 */

export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif"];
export const DOC_TYPES = [...IMAGE_TYPES, "application/pdf"];
export const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
export const MAX_DOC_BYTES = 15 * 1024 * 1024;

const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/avif": "avif", "application/pdf": "pdf" };

const LOCAL_ROOT = path.join(process.cwd(), "uploads");
const driver = () => (process.env.STORAGE_DRIVER ?? "local") as "local" | "supabase" | "blob";

function supabase() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const bucket = process.env.SUPABASE_BUCKET ?? "caremo";
  if (!url || !key) throw new Error("Supabase Storage no está configurado (SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY).");
  return { url: url.replace(/\/$/, ""), key, bucket };
}

/** Comprueba la firma real del archivo, no solo el tipo que declara el navegador. */
function sniff(buf: Buffer): string | null {
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (buf.subarray(0, 4).toString() === "RIFF" && buf.subarray(8, 12).toString() === "WEBP") return "image/webp";
  if (buf.subarray(4, 12).toString() === "ftypavif") return "image/avif";
  if (buf.subarray(0, 5).toString() === "%PDF-") return "application/pdf";
  return null;
}

export async function storeFile(file: File, folder: string, allowed: string[], maxBytes: number) {
  if (!file || file.size === 0) throw invalid("Selecciona un archivo.");
  if (file.size > maxBytes) throw invalid(`El archivo supera ${Math.round(maxBytes / 1024 / 1024)} MB.`);
  const buf = Buffer.from(await file.arrayBuffer());
  const mime = sniff(buf);
  if (!mime || !allowed.includes(mime)) throw invalid("Tipo de archivo no permitido.");
  const key = `${folder}/${Date.now()}-${randomBytes(8).toString("hex")}.${EXT[mime]}`;
  if (driver() === "blob") {
    await blobPut(key, buf, { access: "private", contentType: mime, addRandomSuffix: false, allowOverwrite: false });
  } else if (driver() === "supabase") {
    const s = supabase();
    const res = await fetch(`${s.url}/storage/v1/object/${s.bucket}/${key}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${s.key}`, "Content-Type": mime, "x-upsert": "false" },
      body: buf,
    });
    if (!res.ok) throw new Error(`Error al subir a Supabase Storage: ${res.status}`);
  } else {
    const full = path.join(LOCAL_ROOT, key);
    await mkdir(path.dirname(full), { recursive: true });
    await writeFile(full, buf);
  }
  return { key, mime, size: buf.length };
}

export async function readStoredFile(key: string): Promise<{ body: Buffer; mime: string } | null> {
  if (key.includes("..")) return null;
  const ext = key.split(".").pop() ?? "";
  const mime = Object.entries(EXT).find(([, e]) => e === ext)?.[0] ?? "application/octet-stream";
  if (driver() === "blob") {
    const res = await blobGet(key, { access: "private" });
    if (!res || res.statusCode !== 200) return null;
    return { body: Buffer.from(await new Response(res.stream).arrayBuffer()), mime };
  }
  if (driver() === "supabase") {
    const s = supabase();
    const res = await fetch(`${s.url}/storage/v1/object/authenticated/${s.bucket}/${key}`, { headers: { Authorization: `Bearer ${s.key}` } });
    if (!res.ok) return null;
    return { body: Buffer.from(await res.arrayBuffer()), mime };
  }
  try {
    const full = path.join(LOCAL_ROOT, key);
    if (!full.startsWith(LOCAL_ROOT)) return null;
    return { body: await readFile(full), mime };
  } catch {
    return null;
  }
}

export const fileUrl = (key: string) => `/api/files/${key}`;
