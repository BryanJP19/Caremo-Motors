#!/usr/bin/env bash
# Build en Vercel. En producción aplica migraciones y el seed base (idempotente) antes de compilar.
# El seed de demostración solo corre si DEMO_SEED_ALLOW=1 (y es de una sola vez).
# Las vistas previas (preview) NO tocan la base: comparten conexión con producción.
set -euo pipefail
if [ "${VERCEL_ENV:-}" = "production" ]; then
  npx prisma migrate deploy
  npm run db:seed
  if [ "${DEMO_SEED_ALLOW:-}" = "1" ]; then npm run db:seed:demo; fi
fi
npx next build
