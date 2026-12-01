# Plataforma Costco — Decisiones (1 dic 2026)

Fuente: Informe Ejecutivo (PDF) + decisiones de Daniel en chat.

## Decidido
- **Stack:** React + Vite (PWA con vite-plugin-pwa), Tesseract.js en navegador.
- **Hosting:** Google Cloud, proyecto NUEVO con Gmail dedicado del proyecto (no el personal), VM NUEVA (no mezclar con YareLoto). Migración futura a Cloud Run con el mismo contenedor Docker cuando crezca el tráfico.
- **Dominio:** propio en producción; pruebas en GitHub Pages.
- **Backend:** Node + Express en Docker; MongoDB Atlas (colecciones usuarios + tickets).
- **Auth:** Google y Facebook primero; correo + MFA (TOTP) como última opción. Apple fuera (cuesta $99 USD/año la cuenta de desarrollador).
- **Tickets (en orden):** 1) XML de la factura CFDI (sin OCR), 2) captura del recibo digital de la app de Costco, 3) foto del ticket de papel con OCR (Vision API solo casos difíciles, presupuesto $1,000 MXN/mes).
- **Relación con Costco:** ninguna. Sin API ni convenio; el usuario sube sus propios tickets. No usar logo ni presentarse como app oficial.
- **Precio:** $299 MXN/año (Plan Negocio $399). RESICO 2027, IVA al 7%.
- **Pagos:** Stripe o Mercado Pago por webhooks (pendiente elegir).

## Pendiente
- Nombre del proyecto y del Gmail dedicado (el Gmail lo crea Daniel, requiere verificación por teléfono).
- Dominio propio (cuál).
- Proveedor de pagos: Mercado Pago o Stripe.
- Servicio de correo para códigos de verificación.
- **Planes confirmados (informe nuevo 1 dic 2026, sección 4):** escalera de tres niveles — Gratis ($0), $199/año, $299/año. Gratis: hasta 3 tickets/mes (OCR local), estimación general del 2%, conversión básica 1 moneda, historial últimos 30 días, 1 tarjeta. $199: tickets ilimitados (OCR local), cálculo exacto excluyendo no elegibles e IVA, conversión automática a MXN, historial anual + gráficas por categoría, 1 tarjeta. $299: ilimitados + respaldo IA en tickets borrosos/largos, cálculo exacto + alertas al tope de $10,000, conversión a MXN + historial multi-moneda, historial multi-año + exportación Excel/CSV, hasta 2 tarjetas (titular + complementaria). El Plan Negocio $399 sigue como opción pero no viene detallado en la tabla nueva.
- Nombre del proyecto y del Gmail dedicado (el Gmail lo crea Daniel, requiere verificación por teléfono).
- Crear app en Facebook Developers (gratis).
- **Repo local:** `~/workspace/costco-pwa/` con scaffold completo (frontend React+Vite PWA + backend Express/Mongo). **Build verificado 1 dic:** frontend compila y genera service worker + manifest; backend instala y pasa chequeo de sintaxis. Multer actualizado a 2.5.0 (1.x tenía vulnerabilidades).
- **Repo en GitHub pendiente:** crear repo falla con 403 desde el conector (el token de la app no puede crear repos). Hay que crearlo en github.com (navegador) o que Daniel lo cree vacío; luego se sube el scaffold. Nombre provisional: `plataforma-costco` (se renombra al elegir marca).
- **Marca elegida 1 dic: SocioPlus.** Paleta aplicada al código (verde `#0E6B4F`, marino `#14324A`, dorado `#E8A100`; manifiesto, título, logo y MFA). Build del frontend re-verificado OK. **Dominio: verificación no concluyente** — RDAP devuelve 404 (sugiere libre) pero el DNS local responde IPs de marcador; la comprobación definitiva es en el registrador al comprar. Gmail `socioplusmx@gmail.com` por comprobar al crearlo.
- **Repo en GitHub:** tarea de navegador en curso (navegador del celular) para crear el repo privado vacío `socioplus`; al terminar se sube el scaffold.
