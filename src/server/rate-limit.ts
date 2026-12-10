import { db } from "./db";
import { AppError } from "./errors";

/**
 * Límite de peticiones por ventana fija, persistido en PostgreSQL
 * para que funcione igual con varias instancias del servidor.
 */
export async function rateLimit(key: string, limit: number, windowSeconds: number) {
  const now = new Date();
  const resetAt = new Date(now.getTime() + windowSeconds * 1000);
  const rows = await db.$queryRaw<{ count: number }[]>`
    INSERT INTO rate_limit_buckets ("key", "count", "resetAt") VALUES (${key}, 1, ${resetAt})
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN rate_limit_buckets."resetAt" < ${now} THEN 1 ELSE rate_limit_buckets."count" + 1 END,
      "resetAt" = CASE WHEN rate_limit_buckets."resetAt" < ${now} THEN ${resetAt} ELSE rate_limit_buckets."resetAt" END
    RETURNING "count"`;
  if ((rows[0]?.count ?? 0) > limit) {
    throw new AppError("Demasiadas solicitudes. Espera unos minutos e inténtalo de nuevo.", "RATE_LIMITED");
  }
}
