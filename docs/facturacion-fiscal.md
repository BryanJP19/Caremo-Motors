# Facturación fiscal (NCF / e-CF)

## Estado actual

**La plataforma NO emite comprobantes fiscales y no está certificada ante la DGII.**

- **Qué genera:** las cotizaciones, ventas y recibos son **documentos comerciales internos**. Así lo indica cada documento impreso.
- **Cómo se distinguen en el modelo:** cada factura tiene un tipo:
  - `INTERNAL` es el único que se usa hoy;
  - `FISCAL` existe como **reservado** y no se emite.
- **Qué está preparado:** el campo `ncf` (único) para guardar el número de comprobante cuando exista una integración real.
- **Impuestos:** la tasa (Configuración → «Tasa de impuesto») está en **0 %** por defecto. Antes de activarla, confirma con tu asesor fiscal cómo aplica el ITBIS a cada tipo de operación con vehículos.

Mientras tanto, los comprobantes fiscales se emiten en el sistema autorizado que use hoy el dealer. Su número puede anotarse en las notas de la venta.

## Qué haría falta para emitir e-CF

1. **Autorización de la DGII** como emisor electrónico. Incluye pruebas de certificación con un software certificado o con un proveedor de servicios de facturación electrónica autorizado.
2. **Integración técnica:**
   - lo habitual es conectar con un **proveedor autorizado** por API, en lugar de certificar este software directamente;
   - el proveedor firma el XML, lo envía a la DGII y devuelve el e-NCF y el código de seguridad.
3. **Cambios en la plataforma:**
   - un servicio `issueFiscalInvoice(saleId)` que llame al proveedor y, solo con una respuesta aceptada, cree el `Invoice` con `kind = FISCAL` y el `ncf` recibido;
   - secuencias por tipo de comprobante (consumidor final, crédito fiscal, etc.), según el proveedor;
   - notas de crédito para anulaciones, en lugar de anular el comprobante;
   - el formato de impresión exigido, con QR y código de seguridad;
   - credenciales del proveedor como variables de entorno, documentadas en `.env.example`.
4. **Validación con el contador** de las reglas de impuestos antes de habilitar el cambio en producción.

> No marques ningún documento como fiscal ni muestres un NCF en la plataforma hasta completar los pasos anteriores.
