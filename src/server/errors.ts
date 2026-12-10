/** Errores de dominio: su mensaje es seguro para mostrar al usuario. */
export class AppError extends Error {
  constructor(
    message: string,
    public readonly code: "FORBIDDEN" | "NOT_FOUND" | "VALIDATION" | "CONFLICT" | "UNAUTHENTICATED" | "RATE_LIMITED" = "VALIDATION",
    public readonly fieldErrors?: Record<string, string[]>,
  ) {
    super(message);
    this.name = "AppError";
  }
}

export const forbidden = (msg = "No tienes permiso para realizar esta acción.") => new AppError(msg, "FORBIDDEN");
export const notFound = (what = "Registro") => new AppError(`${what} no encontrado.`, "NOT_FOUND");
export const conflict = (msg: string) => new AppError(msg, "CONFLICT");
export const invalid = (msg: string, fieldErrors?: Record<string, string[]>) => new AppError(msg, "VALIDATION", fieldErrors);

/** Traduce errores conocidos de Prisma/Postgres a errores de dominio. */
export function normalizeError(err: unknown): AppError {
  if (err instanceof AppError) return err;
  const e = err as { code?: string; meta?: { target?: unknown; constraint?: unknown; driverAdapterError?: { cause?: { constraint?: unknown; originalMessage?: string } } }; message?: string };
  // Solo metadatos de la restricción: el mensaje de Prisma cita la llamada (p.ej. findUniqueOrThrow)
  // y no sirve para decidir si fue un duplicado.
  const constraint = String(e?.meta?.constraint ?? e?.meta?.driverAdapterError?.cause?.constraint ?? e?.meta?.target ?? "");
  const pgCode = (e?.meta?.driverAdapterError?.cause as { originalCode?: string } | undefined)?.originalCode;
  if (e?.code === "P2002" || pgCode === "23505") {
    console.warn("[unique]", constraint || e?.message);
    if (constraint.includes("sales_one_active_per_vehicle")) return conflict("Este vehículo ya tiene una venta activa.");
    if (constraint.includes("reservations_one_active_per_vehicle")) return conflict("Este vehículo ya tiene una reserva activa.");
    if (constraint.includes("cash_sessions_one_open")) return conflict("Esta caja ya tiene una sesión abierta.");
    if (/vin/i.test(constraint)) return conflict("Ya existe un vehículo con ese VIN o chasis.");
    if (/email/i.test(constraint)) return conflict("Ese correo ya está registrado.");
    if (/document/i.test(constraint)) return conflict("Ya existe un registro con ese documento de identidad.");
    if (/taxId/i.test(constraint)) return conflict("Ya existe un proveedor con ese RNC/cédula.");
    return conflict("Ya existe un registro con esos datos.");
  }
  if (e?.code === "P2025") return new AppError("Registro no encontrado.", "NOT_FOUND");
  if (/balance_non_negative|amount_positive/.test(constraint)) return invalid("El importe no es válido para esta operación.");
  console.error("[unexpected]", err);
  return new AppError("Ocurrió un error inesperado. Inténtalo de nuevo.", "VALIDATION");
}
