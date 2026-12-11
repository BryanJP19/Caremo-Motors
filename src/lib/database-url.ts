/**
 * Cadena de conexión a PostgreSQL.
 * Orden: NEON_DATABASE_URL, CAREMO_DB_DATABASE_URL (variables que crea la integración de Neon en Vercel
 * con el prefijo "CAREMO_DB") y DATABASE_URL. Así la base Neon tiene prioridad aunque otra integración
 * haya ocupado DATABASE_URL en el mismo proyecto.
 * Para migraciones se prefiere la conexión directa (sin pooler).
 */
export function databaseUrl(kind: "pooled" | "direct" = "pooled"): string | undefined {
  const e = process.env;
  if (kind === "direct") {
    return e.NEON_DATABASE_URL_UNPOOLED || e.CAREMO_DB_DATABASE_URL_UNPOOLED || databaseUrl("pooled");
  }
  return e.NEON_DATABASE_URL || e.CAREMO_DB_DATABASE_URL || e.DATABASE_URL;
}
