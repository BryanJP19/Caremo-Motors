import { defineConfig } from "vitest/config";
import path from "node:path";

/**
 * Dos proyectos:
 * - unit: lógica pura (dinero, amortización, precios, exportaciones, permisos). Sin base de datos.
 * - db:   reglas de negocio contra PostgreSQL real (doble venta, reservas, alcance por rol).
 *         Usa DATABASE_URL de .env.test y SOLO acepta una base cuyo nombre termine en "_test".
 */
export default defineConfig({
  resolve: {
    alias: { "@": path.resolve(import.meta.dirname, "src") },
    conditions: ["react-server"],
  },
  ssr: { resolve: { conditions: ["react-server"] } },
  test: {
    projects: [
      { extends: true, test: { name: "unit", include: ["tests/unit/**/*.test.ts"], environment: "node" } },
      {
        extends: true,
        test: {
          name: "db", include: ["tests/db/**/*.test.ts"], environment: "node",
          globalSetup: ["tests/db/global-setup.ts"], setupFiles: ["tests/db/env.ts"],
          fileParallelism: false, testTimeout: 30_000, hookTimeout: 120_000,
        },
      },
    ],
  },
});
