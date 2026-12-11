import { execSync } from "node:child_process";
import { config } from "dotenv";

/**
 * Prepara la base de pruebas: aplica migraciones pendientes y el seed base (idempotente).
 * No borra datos: cada prueba crea sus propios registros con identificadores únicos.
 * Protección: se niega a correr si el nombre de la base no termina en "_test".
 */
export default function setup() {
  const env = { ...process.env };
  config({ path: ".env.test", override: true, processEnv: env, quiet: true });
  for (const k of ["NEON_DATABASE_URL", "NEON_DATABASE_URL_UNPOOLED", "CAREMO_DB_DATABASE_URL", "CAREMO_DB_DATABASE_URL_UNPOOLED"]) delete env[k];
  const name = new URL(env.DATABASE_URL ?? "postgres://x/none").pathname.slice(1);
  if (!name.endsWith("_test")) throw new Error(`Base de pruebas no válida: "${name}". Debe terminar en _test.`);
  env.SEED_ADMIN_EMAIL = "admin@test.caremo.local";
  env.SEED_ADMIN_PASSWORD = "PruebaAdmin2026";
  const run = (cmd: string) => execSync(cmd, { env, stdio: "pipe" });
  run("npx prisma migrate deploy");
  run("npx tsx --conditions=react-server prisma/seed.ts");
}
