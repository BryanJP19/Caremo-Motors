import "server-only";
import { unstable_rethrow } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { clientIp, getCtx } from "./auth/next";
import { rateLimit } from "./rate-limit";
import { AppError, normalizeError } from "./errors";
import type { Ctx } from "./rbac/guard";

export type ActionState = {
  ok?: boolean;
  error?: string;
  message?: string;
  fieldErrors?: Record<string, string[]>;
  data?: unknown;
  ts?: number;
} | null;

/** FormData → objeto plano. Campos vacíos pasan a undefined; claves repetidas a arreglo. */
export function formToObject(fd: FormData): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, raw] of fd.entries()) {
    if (k.startsWith("$ACTION")) continue;
    const v = typeof raw === "string" ? (raw.trim() === "" ? undefined : raw.trim()) : raw;
    if (k.endsWith("[]")) {
      const key = k.slice(0, -2);
      const arr = (out[key] as unknown[]) ?? [];
      if (v !== undefined) arr.push(v);
      out[key] = arr;
    } else {
      out[k] = v;
    }
  }
  return out;
}

export function zodFieldErrors(err: z.ZodError): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const issue of err.issues) {
    const key = issue.path.join(".") || "_";
    (out[key] ??= []).push(issue.message);
  }
  return out;
}

type Result = void | { message?: string; data?: unknown };

/**
 * Envoltorio estándar para Server Actions con useActionState:
 * autenticación obligatoria, validación Zod y errores de dominio legibles.
 * La autorización fina la hace cada servicio con assertCan().
 */
export function action<S extends z.ZodType>(schema: S, handler: (ctx: Ctx, data: z.infer<S>) => Promise<Result>) {
  return async (_prev: ActionState, formData: FormData): Promise<ActionState> => {
    try {
      const ctx = await getCtx();
      if (!ctx) throw new AppError("Tu sesión expiró. Vuelve a iniciar sesión.", "UNAUTHENTICATED");
      const parsed = schema.safeParse(formToObject(formData));
      if (!parsed.success) {
        return { error: "Revisa los campos marcados.", fieldErrors: zodFieldErrors(parsed.error), ts: Date.now() };
      }
      const res = await handler(ctx, parsed.data);
      // Todos los datos del ERP son dinámicos: tras una mutación se invalidan las vistas en caché del cliente.
      revalidatePath("/", "layout");
      return { ok: true, message: res?.message, data: res?.data, ts: Date.now() };
    } catch (err) {
      unstable_rethrow(err); // deja pasar redirect()/notFound()
      const e = normalizeError(err);
      return { error: e.message, fieldErrors: e.fieldErrors, ts: Date.now() };
    }
  };
}

// ── Esquemas reutilizables ──────────────────────────────────────
const req = "Este campo es obligatorio.";
export const zs = {
  id: z.string({ error: req }).min(1, req),
  optId: z.string().optional(),
  text: (max = 200) => z.string({ error: req }).min(1, req).max(max, `Máximo ${max} caracteres.`),
  optText: (max = 2000) => z.string().max(max, `Máximo ${max} caracteres.`).optional(),
  money: z.coerce.number({ error: "Introduce un importe válido." }).min(0, "No puede ser negativo.").max(999_999_999, "Importe demasiado alto."),
  positiveMoney: z.coerce.number({ error: "Introduce un importe válido." }).positive("Debe ser mayor que cero.").max(999_999_999, "Importe demasiado alto."),
  optMoney: z.coerce.number().min(0, "No puede ser negativo.").max(999_999_999).optional(),
  int: z.coerce.number({ error: "Introduce un número válido." }).int("Debe ser un número entero."),
  optInt: z.coerce.number().int().optional(),
  email: z.email("Correo no válido.").max(200),
  optEmail: z.email("Correo no válido.").max(200).optional(),
  phone: z.string().regex(/^[+\d\s()-]{7,20}$/, "Teléfono no válido.").optional(),
  date: z.string({ error: req }).regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha no válida."),
  optDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha no válida.").optional(),
  dateTime: z.string({ error: req }).regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/, "Fecha y hora no válidas."),
  bool: z.preprocess((v) => v === "on" || v === "true" || v === true, z.boolean()),
};

/**
 * Server Action para formularios públicos (sin sesión).
 * - Límite por IP y por formulario, persistido en PostgreSQL.
 * - Campo trampa `website`: las personas no lo ven; si llega con contenido, se responde
 *   como si todo hubiera ido bien y no se guarda nada (no se le da pista al bot).
 */
export function publicAction<S extends z.ZodType>(
  key: string,
  limit: { max: number; windowSeconds: number },
  schema: S,
  handler: (data: z.infer<S>, ip: string | null) => Promise<Result>,
) {
  return async (_prev: ActionState, formData: FormData): Promise<ActionState> => {
    try {
      const raw = formToObject(formData);
      if (raw.website) return { ok: true, message: "Recibimos tu solicitud. Te contactaremos pronto.", ts: Date.now() };
      const ip = await clientIp();
      await rateLimit(`public:${key}:${ip ?? "unknown"}`, limit.max, limit.windowSeconds);
      const parsed = schema.safeParse(raw);
      if (!parsed.success) {
        return { error: "Revisa los campos marcados.", fieldErrors: zodFieldErrors(parsed.error), ts: Date.now() };
      }
      const res = await handler(parsed.data, ip);
      return { ok: true, message: res?.message, data: res?.data, ts: Date.now() };
    } catch (err) {
      unstable_rethrow(err);
      const e = normalizeError(err);
      return { error: e.message, fieldErrors: e.fieldErrors, ts: Date.now() };
    }
  };
}
