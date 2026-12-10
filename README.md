# CAREMO MOTORS: ERP + CRM

Plataforma de gestión para un dealer de vehículos en República Dominicana. Incluye un sitio web público con inventario y formularios que alimentan el CRM, y un ERP interno con 14 módulos: inventario, adquisiciones, CRM, clientes, ventas, financiamiento, finanzas, proveedores, mantenimiento, RRHH, marketing, agenda, reportes y administración.

- **Moneda y formato:** pesos dominicanos (RD$, DOP), español (es-DO), zona America/Santo_Domingo, fechas DD/MM/AAAA.
- **Stack:** Next.js 16 (App Router, Server Actions), React 19, TypeScript, Tailwind CSS 4, PostgreSQL con Prisma 7, Zod, Argon2, Recharts y Vitest.

## Puesta en marcha (desarrollo)

Requisitos: Node.js 22 o superior y PostgreSQL 15 o superior.

```bash
npm install                 # también genera el cliente de Prisma
cp .env.example .env        # completa DATABASE_URL y CRON_SECRET
npm run db:migrate          # aplica las migraciones
npm run db:seed             # permisos, 12 roles, configuración RD, sucursal y superadministrador
npm run dev                 # http://localhost:3000 (sitio) y http://localhost:3000/app (ERP)
```

`db:seed` crea el superadministrador con `SEED_ADMIN_EMAIL` y `SEED_ADMIN_PASSWORD`. Si no están definidas, usa `admin@caremo.local` con una contraseña aleatoria que se imprime una sola vez.

### Datos de demostración

```bash
npm run db:seed:demo
```

Carga 12 vehículos publicados, 10 prospectos con su embudo, 3 ventas con cobros, gastos, una campaña, un artículo del blog y dos vendedores de prueba. Todo queda marcado:

- clientes y proveedores con «(Demo)»;
- VIN que empiezan por `DEMO`;
- correos `@demo.caremo.local`;
- la etiqueta **Demo** en el dashboard.

No se ejecuta con `NODE_ENV=production`. **Úsalo solo en una base de prueba.**

## Scripts

| Comando | Qué hace |
|---|---|
| `npm run dev` / `build` / `start` | Desarrollo, compilación y servidor de producción |
| `npm run typecheck` / `lint` | TypeScript y ESLint |
| `npm test` | Pruebas unitarias, sin base de datos |
| `npm run test:db` | Pruebas de reglas de negocio sobre PostgreSQL. Usan `.env.test` y solo aceptan bases cuyo nombre termine en `_test` |
| `npm run db:migrate` | Aplica migraciones (producción) |
| `npm run db:migrate:dev` | Crea y aplica migraciones (desarrollo) |
| `npm run db:seed` / `db:seed:demo` | Seed base / datos de demostración |

## Estructura

```
prisma/              esquema, migraciones, seed base y seed de demostración
src/app/(public)/    sitio web: /, /vehiculos, /vehiculos/[slug], /financiamiento, /servicios, /nosotros, /contacto, /blog
src/app/app/         ERP (requiere sesión); un directorio por módulo
src/app/documentos/  documentos imprimibles (cotización, venta, reportes)
src/app/api/         archivos protegidos, exportación de reportes, cron de automatizaciones
src/server/          lógica de negocio: servicios por módulo, RBAC, auditoría, automatizaciones
src/lib/             utilidades puras: dinero, formato, amortización, exportación
tests/               pruebas unitarias y de base de datos
docs/                documentación funcional y técnica
```

Cada pantalla llama a un **servicio** en `src/server/modules/*`. El servicio valida permisos (`assertCan`), sucursal (`assertBranch`) y datos (Zod), escribe en una transacción y deja registro de auditoría.

## Documentación

- [Módulos](docs/modulos.md): qué hace cada módulo, sus reglas y permisos.
- [Seguridad](docs/seguridad.md): autenticación, roles, auditoría y protecciones.
- [Despliegue](docs/despliegue.md): Vercel y PostgreSQL, variables de entorno, tareas programadas y almacenamiento.
- [Integraciones](docs/integraciones.md): Meta, Google Ads y WhatsApp (preparadas, no conectadas).
- [Facturación fiscal](docs/facturacion-fiscal.md): estado de NCF/e-CF; la plataforma **no** emite comprobantes fiscales.

## Lo que la plataforma no hace (todavía)

- **No emite comprobantes fiscales (NCF / e-CF).** Las facturas son documentos comerciales internos. Ver [facturación fiscal](docs/facturacion-fiscal.md).
- **No conecta con Meta, Google Ads ni WhatsApp.** Los enlaces de campaña (`?c=`) y la atribución de prospectos sí funcionan.
- **No calcula nómina.** El módulo de RRHH gestiona fichas, metas y permisos, y la nómina se registra como gasto.
- **No decide créditos.** El simulador es informativo; la entidad financiera aprueba y fija las condiciones.
