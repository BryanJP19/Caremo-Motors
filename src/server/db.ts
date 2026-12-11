import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, Prisma } from "@/generated/prisma/client";
import { databaseUrl } from "@/lib/database-url";

function createClient() {
  const connectionString = databaseUrl();
  if (!connectionString) throw new Error("DATABASE_URL no está configurada");
  const adapter = new PrismaPg({ connectionString });
  return new PrismaClient({
    adapter,
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });
}

const globalForPrisma = globalThis as unknown as { __caremoPrisma?: ReturnType<typeof createClient> };

export const db = globalForPrisma.__caremoPrisma ?? createClient();
if (process.env.NODE_ENV !== "production") globalForPrisma.__caremoPrisma = db;

export type Tx = Prisma.TransactionClient;
export type DbOrTx = typeof db | Tx;
export { Prisma };
