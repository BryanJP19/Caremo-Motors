# Integraciones externas

**Estado actual: ninguna integración con plataformas externas está conectada.** Estas integraciones dependen de credenciales del dealer, que no existen en el repositorio. La plataforma no simula su funcionamiento: en **Marketing** aparecen como «No conectada».

## Lo que ya funciona sin integraciones

- **Atribución por enlace:**
  - cada campaña tiene un código;
  - los anuncios deben apuntar a `https://<dominio>/vehiculos?c=<código>` o a cualquier página del sitio con `?c=<código>`;
  - el código se recuerda durante la visita, y el prospecto que llena un formulario queda asociado a la campaña;
  - Marketing calcula el costo por prospecto, las ventas y los ingresos.
- **WhatsApp manual:** las fichas de vehículo, cotizaciones y clientes tienen enlaces `wa.me` que abren la conversación con un mensaje prellenado. Usan el teléfono configurado en la empresa o la sucursal.
- **Consentimiento:** el cliente lo marca en los formularios. El reporte «Segmento con consentimiento» exporta solo a esos clientes, por ejemplo para cargar audiencias a mano.

## Meta (Facebook e Instagram) Lead Ads

**Objetivo:** que los prospectos de los formularios de anuncios entren solos al CRM.

| Variable | Descripción |
|---|---|
| `META_APP_SECRET` | Secreto de la app de Meta; sirve para verificar la firma `X-Hub-Signature-256` del webhook |
| `META_PAGE_TOKEN` | Token de página con permiso `leads_retrieval`, para leer cada prospecto |

**Pasos para implementarla:**

1. Crear una ruta `POST /api/webhooks/meta`.
   - Debe verificar la firma con `META_APP_SECRET`.
   - Debe responder al desafío `GET` de suscripción.
2. Por cada `leadgen_id`, consultar el Graph API con `META_PAGE_TOKEN`.
3. Llamar a `createLead(null, { source: "SOCIAL", campaignCode, … })` en `src/server/modules/crm/service.ts`. Esa función ya:
   - deduplica clientes;
   - crea la oportunidad;
   - dispara la asignación.
4. Guardar el `leadgen_id` para no procesarlo dos veces.

## Google Ads

**Objetivo:** importar la inversión diaria por campaña y enviar conversiones (ventas).

| Variable | Descripción |
|---|---|
| `GOOGLE_ADS_DEVELOPER_TOKEN` | Token de desarrollador de Google Ads |

Además se necesitan un cliente OAuth y el ID de cliente de la cuenta.

**Mientras tanto:** la inversión se registra a mano en el campo «Invertido» de la campaña. Para atribuir, usa `?c=<código>` en la URL final del anuncio.

## WhatsApp Business (Cloud API)

**Objetivo:** enviar y recibir mensajes desde el CRM y registrar las conversaciones en Comunicaciones.

| Variable | Descripción |
|---|---|
| `WHATSAPP_TOKEN` | Token permanente del usuario de sistema |
| `WHATSAPP_PHONE_ID` | ID del número de teléfono en la Cloud API |

**Requisitos:**

- un número verificado en Meta Business;
- plantillas aprobadas para iniciar conversaciones fuera de la ventana de 24 horas.

El modelo `Communication` ya almacena canal, dirección y cliente, listo para conectarse.

## Correo (Resend), sí implementado

Con `RESEND_API_KEY` y `EMAIL_FROM` (de un dominio verificado en Resend), la plataforma envía:

- las notificaciones;
- los correos de recuperación de contraseña.

Sin esas variables no se envía nada y no hay error: las notificaciones siguen en el ERP.
