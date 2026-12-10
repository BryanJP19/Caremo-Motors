# Módulos del ERP + CRM

Cada módulo vive en `src/app/app/<módulo>`, que contiene las pantallas y las Server Actions, y en `src/server/modules/<módulo>`, que contiene las reglas de negocio. Las pantallas no escriben en la base de datos directamente; siempre pasan por un servicio que:

1. comprueba el permiso (`assertCan`) y la sucursal (`assertBranch`);
2. valida los datos con Zod;
3. escribe en una transacción;
4. registra la auditoría;
5. dispara la automatización que corresponda.

Los parámetros del negocio se editan en **Administración → Configuración**:

- límite de aprobación de compras;
- descuento máximo sin autorización;
- horas de reserva;
- días para considerar un vehículo estancado;
- días sin seguimiento;
- comisión por defecto;
- tasa de impuesto.

---

## 1. Dashboard (`/app`)

Indicadores del periodo elegido (hoy, semana, mes, trimestre o año) calculados con datos reales:

- ventas, ingresos y margen bruto;
- inventario disponible y su valor;
- prospectos nuevos y conversión;
- cuentas por cobrar y vencidas;
- gráficos: ventas mensuales, ingresos contra egresos, marcas, vendedores, antigüedad del inventario, embudo y crecimiento de clientes.

Los indicadores financieros requieren `dashboard.finance`. Si se cargó el seed de demostración, aparece la etiqueta **Demo**.

## 2. Inventario (`/app/inventario`)

Ficha completa del vehículo:

- VIN único;
- marca, modelo, versión y características;
- fotos y documentos;
- costos (adquisición, transporte, aduanas, reparaciones, preparación);
- historial de precios, movimientos y traslados entre sucursales.

**Los 13 estados:** en adquisición, adquirido, en tránsito, recibido, en inspección, en reparación, listo para la venta, disponible, reservado, en negociación, vendido, entregado y retirado. Cada cambio de estado queda registrado como movimiento de inventario.

**Reglas:**

- **Costos y precio mínimo:** solo los ve quien tiene `vehicles.costs.read`. El vendedor no ve márgenes.
- **Cambios de precio:** se registran con el precio anterior, el nuevo y el motivo.
- **Sitio web:** un vehículo aparece en la web solo si está **publicado** y en estado disponible, reservado o en negociación.
- **Reservas:**
  - bloquean el vehículo durante las horas configuradas;
  - una reserva vencida se libera automáticamente;
  - dos reservas simultáneas no pueden ganar ambas, porque el vehículo se bloquea con `SELECT … FOR UPDATE`.

## 3. Adquisiciones (`/app/adquisiciones`) y proveedores (`/app/proveedores`)

Expediente de compra: proveedor, vehículo, precio pactado y costos adicionales.

- **Límite de aprobación:** si el total supera el límite configurado, la compra pasa a «pendiente de aprobación» y solo quien tiene `purchases.approve` puede aprobarla.
- **Recepción:** al recibir la compra se crea el vehículo en inventario con sus costos.

Proveedores: ficha, contactos, tipo (dealer, subasta, taller…), calificación e historial de compras y gastos.

## 4. CRM (`/app/crm`, `/app/crm/prospectos`)

**Prospectos.** Llegan del sitio web, de WhatsApp, llamadas, visitas, referidos o campañas. Al registrar un prospecto:

- se busca un cliente existente por documento, teléfono o correo;
- si no existe, se crea;
- se abre una **oportunidad**.

**Pipeline kanban con 10 etapas:** nuevo, contactado, calificado, interesado, visita agendada, prueba de manejo, cotización enviada, negociación, ganada y perdida. Cada etapa tiene una probabilidad por defecto, y el historial de etapas queda guardado.

**Reglas:**

- **Ganar una oportunidad:** solo es posible con una venta registrada.
- **Actividades:** llamadas, reuniones, WhatsApp, visitas y pruebas de manejo, con vencimiento y responsable.
- **Alcance:** el vendedor ve solo sus prospectos y oportunidades (`*.read.own`); gerencia ve todos los de sus sucursales (`*.read.all`).
- **Asignación:** la regla «Asignar vendedor a prospectos nuevos» reparte los prospectos entre los vendedores de la sucursal.

## 5. Clientes (`/app/clientes`)

Vista 360 del cliente:

- datos y documentos (el número de documento se muestra enmascarado);
- prospectos, oportunidades, cotizaciones, ventas y pagos;
- financiamientos, citas y comunicaciones.

El sistema detecta duplicados antes de crear un cliente. El consentimiento de marketing solo se marca cuando el cliente lo da, por ejemplo con la casilla del sitio web.

## 6. Ventas y facturación (`/app/ventas`)

El flujo completo:

1. La **cotización** tiene vigencia en días y estados: borrador, enviada, aceptada, rechazada y vencida. Se imprime o se comparte por WhatsApp.
2. La **venta** se crea desde la cotización o directamente. Bloquea el vehículo y lo pasa a «vendido». Un índice único parcial en la base de datos impide **dos ventas activas del mismo vehículo**, incluso si llegan al mismo tiempo.
3. Los **cobros** pueden ser en efectivo (caja), por transferencia, cheque o tarjeta (banco), por financiamiento o con un vehículo en parte de pago. No se acepta un cobro mayor que el saldo. Cada cobro actualiza la cuenta por cobrar.
4. La **entrega** pasa el vehículo a «entregado».
5. La **anulación** no borra la venta: la marca como anulada y libera el vehículo.

**Descuentos:**

- un descuento por encima del porcentaje configurado requiere `sales.discount.approve`;
- lo mismo ocurre si el precio neto queda bajo el precio mínimo.

**Comisiones** (`/app/ventas/comisiones`):

- se calculan sobre el precio neto con la tasa del vendedor o la tasa por defecto;
- estados: pendiente, aprobada y pagada.

**Documentos:**

- `/documentos/cotizacion/[id]` y `/documentos/venta/[id]` son **documentos comerciales internos**, no comprobantes fiscales;
- ver [facturación fiscal](facturacion-fiscal.md).

## 7. Financiamiento (`/app/financiamiento`)

- **Simulador:** cuota fija (francés) o capital constante (alemán), con tabla de amortización.
- **Entidades financieras:** se registran con su tasa de referencia.
- **Solicitudes:** estados borrador, enviada, en evaluación, aprobada, rechazada, desembolsada y cancelada. Muestran la tabla de pagos estimada.

Los resultados son **estimados**: la entidad define la tasa final, los seguros y la aprobación. La plataforma no simula ni ejecuta operaciones financieras reales.

## 8. Finanzas operativas (`/app/finanzas`)

- **Caja:**
  - apertura con fondo inicial y movimientos de la sesión;
  - cierre con arqueo, que muestra la diferencia entre lo esperado y lo contado.
- **Bancos:** cuentas, saldos y conciliación de movimientos.
- **Ingresos y egresos:** movimientos manuales con categoría, transferencias entre caja y banco (no se permite sacar más de lo disponible) y anulación con motivo.
- **Gastos:** categoría, centro de costo y sucursal; opcionalmente se asocian a un vehículo, y entonces suman a su costo. Se pagan al momento o quedan como cuenta por pagar.
- **Cuentas por cobrar:** con antigüedad de 0–30, 31–60, 61–90 y más de 90 días.
- **Cuentas por pagar:** con abonos parciales.

## 9. Mantenimiento (`/app/mantenimiento`)

Órdenes de preparación, inspección, reparación o mantenimiento preventivo, con partidas de repuestos y mano de obra. Al completar una orden:

- su costo se suma al vehículo;
- opcionalmente se genera la cuenta por pagar al taller.

## 10. Recursos humanos (`/app/empleados`)

- fichas de empleados vinculadas, si aplica, a un usuario del sistema;
- departamentos;
- metas de venta comparadas con el desempeño real;
- solicitudes de vacaciones y permisos, con aprobación.

No incluye nómina.

## 11. Marketing (`/app/marketing`)

**Campañas y promociones:**

- presupuesto e inversión;
- un **enlace de seguimiento** `?c=<código>`;
- los prospectos que llegan por ese enlace se atribuyen a la campaña;
- se mide el costo por prospecto, las ventas y los ingresos.

**Blog** (`/app/marketing/blog`): borradores, publicación y retiro. El contenido es texto plano y se muestra como texto, nunca como HTML.

Las integraciones con Meta, Google Ads y WhatsApp están documentadas pero **no conectadas**. Ver [integraciones](integraciones.md).

## 12. Agenda (`/app/agenda`)

Citas de visita, prueba de manejo, entrega, mantenimiento y reuniones, con responsable y estado. Las tareas de seguimiento aparecen en **Mi actividad**.

## 13. Reportes (`/app/reportes`)

Reportes disponibles:

- ventas, rentabilidad por vehículo, marcas y vendedores;
- prospectos, inventario y antigüedad;
- gastos, flujo de caja, cuentas por cobrar y por pagar;
- clientes, segmento con consentimiento y campañas.

Cada reporte declara los permisos que necesita y se puede:

- ver en pantalla;
- imprimir o guardar como PDF desde `/documentos/reporte/[key]`;
- exportar a **Excel (XLSX)** o **CSV**. La exportación requiere `reports.export`, tiene límite de frecuencia y queda auditada. El CSV neutraliza fórmulas para evitar inyecciones en Excel.

## 14. Administración (`/app/admin`)

- **Usuarios:** alta, edición, bloqueo, roles, sucursales, permisos individuales, sesiones activas e historial de ingresos.
  - Nadie puede asignar permisos que no tiene.
  - Nadie puede gestionar a un usuario con más privilegios que él.
- **Roles y permisos:** 12 roles del sistema (superadministrador, director general, gerente, administrador, encargado financiero, vendedor, encargado de inventario, marketing, recursos humanos, servicio técnico, auditor y consulta) y roles personalizados. El superadministrador no se puede editar.
- **Auditoría:** quién hizo qué, cuándo, desde qué IP, con los valores anteriores y nuevos (los secretos se ocultan).
- **Configuración:** datos de la empresa, parámetros del negocio, numeración de documentos, categorías de gasto, centros de costo y departamentos.
- **Sucursales** (`/app/sucursales`): datos, existencias por sucursal y traslados.

## Automatizaciones (`/app/automatizaciones`)

Las reglas se disparan por eventos: prospecto creado, vehículo reservado, venta completada, pago registrado, entrega, compra aprobada y gasto registrado. Pueden hacer tres cosas:

- asignar vendedor;
- crear tareas;
- notificar al responsable o a quienes tengan un permiso.

Además hay revisiones programadas:

- prospectos sin seguimiento;
- inventario estancado;
- citas próximas;
- reservas vencidas;
- cuentas por cobrar vencidas.

Cada ejecución queda en el historial con su resultado. Las reglas se activan, se desactivan o se ejecutan a mano desde la pantalla. Las revisiones programadas las dispara `/api/cron/automations`; ver [despliegue](despliegue.md#tareas-programadas).

Las notificaciones aparecen en `/app/notificaciones` y, si el correo está configurado, también se envían por email.

## Sitio web público

| Ruta | Contenido |
|---|---|
| `/` | Buscador, vehículos destacados, accesos por tipo, simulador y formulario |
| `/vehiculos` | Inventario publicado con filtros (marca, tipo, precio, año, combustible, transmisión) y orden |
| `/vehiculos/[slug]` | Fotos, ficha técnica, precio, cuota estimada, WhatsApp, formulario y similares |
| `/financiamiento` | Simulador y solicitud de precalificación |
| `/servicios`, `/nosotros`, `/contacto` | Información y formularios; teléfonos y sucursales salen de la configuración |
| `/blog`, `/blog/[slug]` | Artículos publicados desde Marketing |

**Formularios del sitio:**

- crean prospecto, cliente y oportunidad en el CRM;
- atribuyen la campaña del enlace `?c=`, que se recuerda durante la visita;
- tienen límite de 5 envíos por IP cada 10 minutos;
- incluyen un campo trampa para bots;
- piden el consentimiento de marketing con una casilla que no viene marcada.

El sitio nunca expone costos, precio mínimo ni datos internos.
