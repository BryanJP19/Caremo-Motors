# Seguridad

## Autenticación y sesiones

- **Contraseñas:**
  - se guardan con Argon2id;
  - deben tener al menos 10 caracteres, con mayúsculas, minúsculas y números.
- **Sesión:**
  - es un token aleatorio en una cookie `cm_session` (`HttpOnly`, `SameSite=Lax`, `Secure` en producción);
  - en la base de datos solo se guarda su hash SHA-256;
  - expira tras 12 horas sin actividad y, en cualquier caso, a los 7 días.
- **Cambio de contraseña:** cierra las demás sesiones del usuario. Desde Perfil se pueden cerrar las otras sesiones y, desde Administración, las de cualquier usuario.
- **Recuperación de contraseña:** usa un token de un solo uso con vencimiento, enviado por correo. La respuesta no revela si el correo existe.
- **Ingresos:** cada intento queda registrado con IP y resultado (Administración → Usuarios → historial). Una cuenta se bloquea temporalmente tras varios intentos fallidos.

## Autorización (RBAC)

- **Permisos:** son granulares (`src/server/rbac/catalog.ts`) y se agrupan en 12 roles del sistema más roles personalizados. Se pueden conceder o revocar permisos individuales por usuario.
- **Dónde se comprueban:** en el **servidor**, dentro de cada servicio (`assertCan`). El `proxy.ts` solo redirige a quien no tiene cookie; no es la barrera de seguridad.
- **Sucursal:** cada usuario tiene sucursales asignadas o acceso a todas. Las consultas se filtran por sucursal (`branchScope`) y las escrituras lo verifican (`assertBranch`).
- **Registros propios:** los permisos `.own` limitan a los registros asignados al usuario, por ejemplo prospectos y ventas del vendedor.
- **Datos sensibles:** costos, márgenes y precio mínimo solo se envían a quien tiene `vehicles.costs.read`. No se ocultan en la interfaz: directamente no salen del servidor.
- **Sin escalada:**
  - nadie puede asignar un rol con permisos que no tiene;
  - nadie puede dar acceso a sucursales que no tiene;
  - nadie puede gestionar a un usuario con más privilegios.

## Protección contra ataques comunes

| Riesgo | Medida |
|---|---|
| Inyección SQL | Todas las consultas usan Prisma o `$queryRaw` con parámetros etiquetados; no se concatena SQL |
| XSS | React escapa todo el contenido; no se usa `dangerouslySetInnerHTML`. El blog y las descripciones se muestran como texto. Los videos solo se incrustan desde YouTube y Vimeo, con `sandbox` |
| CSRF | Las mutaciones son Server Actions: Next.js verifica que el `Origin` coincida con el host. La cookie es `SameSite=Lax`. Las rutas API que escriben requieren sesión o el secreto del cron |
| Clickjacking | `X-Frame-Options: DENY` y `frame-ancestors 'none'` |
| Fuerza bruta y abuso | Límites persistidos en PostgreSQL (funcionan con varias instancias): inicio de sesión (10 por correo y 30 por IP cada 15 minutos), formularios públicos (5 por IP cada 10 minutos) y exportaciones |
| Bots en formularios | Campo trampa invisible y límite por IP |
| Archivos | Se aceptan solo tipos permitidos (JPEG, PNG, WebP, AVIF, PDF) con tamaño máximo. Se sirven desde `/api/files`, que verifica permiso y sucursal. Solo las fotos de vehículos publicados son públicas. Se envían con `nosniff` y una CSP restrictiva |
| Inyección de fórmulas | El CSV y el XLSX anteponen `'` a valores que empiezan con `=`, `+`, `-` o `@` |
| Secretos | Las variables de entorno quedan fuera del repositorio (`.env*` ignorado). La auditoría oculta claves como `password`, `token` y `secret` |

Encabezados adicionales: `Strict-Transport-Security`, `Referrer-Policy`, `Permissions-Policy`, sin `X-Powered-By`.

## Integridad de los datos

- **Transacciones:**
  - las operaciones de varias tablas se hacen en una sola transacción: venta, cobro, reserva, recepción de compra, cierre de caja;
  - el dinero se calcula en centavos enteros.
- **Doble venta imposible:** el vehículo se bloquea con `SELECT … FOR UPDATE` y, además, un índice único parcial impide dos ventas activas del mismo vehículo. Lo mismo vale para las reservas. Hay pruebas automáticas de concurrencia (`tests/db`).
- **Sin borrado físico:** ventas, cobros, gastos, movimientos y costos se **anulan** con motivo; usuarios, proveedores y categorías se **desactivan**. La única excepción son las fotos de un vehículo, que se pueden retirar.
- **Auditoría:** cada cambio registra usuario, IP, entidad, acción, y valores anteriores y nuevos. Se consulta en Administración → Auditoría.

## Recomendaciones operativas

- Usa contraseñas únicas para el superadministrador y limita ese rol a una o dos personas.
- Asigna el rol mínimo necesario. Revisa los usuarios activos y la auditoría cada mes.
- Mantén `CRON_SECRET` largo y aleatorio. Rótalo si se expone.
- Configura copias de seguridad automáticas de PostgreSQL. Los proveedores gestionados (Neon, Supabase, RDS) las ofrecen.
