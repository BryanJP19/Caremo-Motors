import { config } from "dotenv";

config({ path: ".env.test", override: true, quiet: true });
const name = new URL(process.env.DATABASE_URL ?? "postgres://x/none").pathname.slice(1);
if (!name.endsWith("_test")) throw new Error(`Las pruebas de base de datos solo corren sobre una base *_test (actual: ${name}).`);
process.env.SEED_ADMIN_EMAIL = "admin@test.caremo.local";
