# Despliegue

La guía usa **Vercel** para la aplicación y un **PostgreSQL gestionado** (Neon, Supabase o similar). Funciona igual en cualquier hosting de Node.js 22 o superior con `npm run build` y `npm start`.

## 1. Base de datos

1. Crea una base PostgreSQL 15 o superior y copia la cadena de conexión.
   - Con un pooler (Neon, Supabase), usa la URL **directa** para las migraciones y la del pooler para la aplicación, si el proveedor lo recomienda.
2. Desde tu equipo, con `DATABASE_URL` apuntando a esa base:

```bash
npm run db:migrate
SEED_ADMIN_EMAIL="tu-correo@dealer.do" SEED_ADMIN_PASSWORD="UnaClaveLarga2026" npm run db:seed
```

El seed base es idempotente: se puede repetir sin duplicar datos. **No ejecutes `db:seed:demo` en producción.**

## 2. Variables de entorno

| Variable | Obligatoria | Uso |
|---|---|---|
| `DATABASE_URL` | Sí | Conexión a PostgreSQL. Si existen `NEON_DATABASE_URL` o `CAREMO_DB_DATABASE_URL` (integración de Neon en Vercel con prefijo `CAREMO_DB`), tienen prioridad; para migraciones se usa su variante `_UNPOOLED` |
| `CRON_SECRET` | Sí | Protege `/api/cron/automations`; al menos 16 caracteres (`openssl rand -base64 48`) |
| `APP_URL` | Sí | URL pública, por ejemplo `https://caremomotors.do`. Se usa en correos y en el sitemap |
| `STORAGE_DRIVER` | Sí en Vercel | `blob` (Vercel Blob) o `supabase`. El disco de Vercel es efímero, así que `local` **perdería las fotos** |
| `BLOB_READ_WRITE_TOKEN` | Con `blob` | La crea Vercel al conectar un almacén Blob **privado** al proyecto |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_BUCKET` | Con `supabase` | Almacenamiento de fotos y documentos |
| `RESEND_API_KEY`, `EMAIL_FROM` | No | Correos de notificación y recuperación de contraseña. Sin ellas, las notificaciones siguen apareciendo en el ERP |
| `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD` | Solo para el seed | Superadministrador inicial |
| `DEMO_SEED_ALLOW` | No | `1` carga los datos de demostración en el primer build de producción (una sola vez). Quítala cuando el dealer cargue datos reales |

En Vercel se configuran en *Project → Settings → Environment Variables*.

## 3. Almacenamiento de archivos

**Vercel Blob (recomendado en Vercel):** en *Storage*, crea un almacén Blob con acceso **privado**, conéctalo al proyecto y define `STORAGE_DRIVER=blob`.

**Supabase Storage:**

1. En Supabase, crea un bucket **privado** llamado `caremo` (o el nombre de `SUPABASE_BUCKET`).
2. Copia la URL del proyecto y la *service role key* en las variables.
   - La clave solo se usa en el servidor; nunca llega al navegador.
3. Los archivos se sirven a través de `/api/files`, que aplica permisos. No hace falta hacer público el bucket.

## 4. Desplegar en Vercel

1. Importa el repositorio en Vercel. El framework se detecta como Next.js.
2. `npm install` ejecuta `prisma generate` (`postinstall`). `vercel.json` usa `scripts/vercel-build.sh` como comando de build:
   - en **producción** aplica `prisma migrate deploy` y el seed base (idempotente), y el seed de demostración solo si `DEMO_SEED_ALLOW=1`;
   - en las **vistas previas** solo compila, para no migrar la base de producción desde una rama.
3. Configura las variables y despliega.
4. Entra a `/login` con el superadministrador y completa los datos en **Administración → Configuración**:
   - empresa, teléfono, correo y dirección, que aparecen en el sitio web;
   - parámetros del negocio y numeración de documentos.
5. Crea sucursales, usuarios y entidades financieras.

En Vercel las migraciones se aplican en cada build de producción. En otro hosting, ejecuta `npm run db:migrate` **antes** de publicar una versión con cambios de esquema.

## Tareas programadas

Las revisiones automáticas (seguimientos, inventario estancado, citas, reservas vencidas, cuentas vencidas) se ejecutan al llamar:

```
GET /api/cron/automations
Authorization: Bearer <CRON_SECRET>
```

`vercel.json` programa una ejecución **diaria** a las 10:00 UTC (6:00 en República Dominicana), compatible con todos los planes. Vercel envía el encabezado automáticamente cuando `CRON_SECRET` está definido.

Con un plan que permita ejecuciones cada hora, agrega una segunda entrada para las reglas horarias:

```json
{ "path": "/api/cron/automations?solo=SCHEDULE_APPOINTMENT_REMINDER,SCHEDULE_RESERVATION_EXPIRY", "schedule": "0 * * * *" }
```

En otro hosting, usa cualquier programador (cron del sistema, GitHub Actions, un servicio externo) con el mismo encabezado. Cada ejecución queda en **Automatizaciones → Historial**.

## Comprobación previa a producción

- [ ] `npm run typecheck`, `npm run lint` y `npm test` sin errores; `npm run test:db` contra una base `*_test`.
- [ ] Migraciones aplicadas y seed base ejecutado.
- [ ] `STORAGE_DRIVER=blob` (o `supabase`) y una foto de prueba visible en el sitio.
- [ ] `CRON_SECRET` definido y una ejecución manual exitosa en **Automatizaciones**.
- [ ] Datos de la empresa y de las sucursales completos (se muestran en el sitio).
- [ ] Copias de seguridad automáticas activadas en el proveedor de la base de datos.
- [ ] Dominio con HTTPS y `APP_URL` con ese dominio.
