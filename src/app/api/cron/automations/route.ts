import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { runScheduled } from "@/server/automation/engine";

/**
 * Ejecuta las revisiones programadas. Lo llama el programador del hosting (p. ej. Vercel Schedules)
 * con el encabezado Authorization: Bearer <CRON_SECRET>. ?solo=SCHEDULE_X,SCHEDULE_Y limita las reglas.
 */
function authorized(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 16) return false;
  const got = Buffer.from(req.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret}`);
  return got.length === want.length && timingSafeEqual(got, want);
}

async function handle(req: NextRequest) {
  if (!authorized(req)) return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  const only = req.nextUrl.searchParams.get("solo")?.split(",").filter((s) => /^SCHEDULE_[A-Z_]+$/.test(s));
  const started = Date.now();
  const rules = await runScheduled(only?.length ? only : undefined);
  return NextResponse.json({ ok: true, rules, ms: Date.now() - started });
}

export const GET = handle;
export const POST = handle;
