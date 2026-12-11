import { config } from "dotenv";

config({ path: ".env.test", override: true, quiet: true });
// Solo DATABASE_URL de .env.test: se descartan las variables de Neon para no tocar otra base.
for (const k of ["NEON_DATABASE_URL", "NEON_DATABASE_URL_UNPOOLED", "CAREMO_DB_DATABASE_URL", "CAREMO_DB_DATABASE_URL_UNPOOLED"]) delete process.env[k];
const name = new URL(process.env.DATABASE_URL ?? "postgres://x/none").pathname.slice(1);
if (!name.endsWith("_test")) throw new Error(`Las pruebas de base de datos solo corren sobre una base *_test (actual: ${name}).`);
process.env.SEED_ADMIN_EMAIL = "admin@test.caremo.local";
