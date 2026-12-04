# OCR → Dashboard + Catálogo (especificación de Google Colab)

Recibido de Daniel, 2 dic 2026. Programa en Python que recibe la data del OCR
(Tesseract.js en el navegador) y la separa en el tracker de membresía y en el catálogo.

## Estructura del Payload JSON esperado por React

- `resumen_ticket`: metadatos de la compra actual (`fecha`, `ticket_id`, `subtotal`,
  `iva`, `total`) y la lista de `articulos` para renderizar en una tabla de detalles.
- `membresia_y_cashback`: datos acumulados ideales para componentes visuales de
  progreso (ej. barra de progreso del reembolso de la membresía, tarjetas de
  métricas con el cashback acumulado).
- `gastos_por_categoria_jerarquica`: estructura jerárquica lista para gráficos de
  pastel (Pie Charts), gráficos de barras o menús colapsables (Accordions).

## Componentes de React sugeridos para implementar

1. **Metric Cards (KPIs):** para mostrar `compras_totales_sin_iva`,
   `cashback_generado` y el `remanente_para_recuperar_membresia`.
2. **Progress Bar:** indicador visual del `progreso_reembolso_ejecutiva_porcentaje`
   (hasta llegar al 100%).
3. **Pie / Donut Chart:** usando librerías como Recharts, Chart.js o Tremor para
   mostrar la distribución de `gastos_por_categoria_jerarquica`.
4. **Data Table:** para listar de forma limpia los artículos comprados.

## Notas de integración (Toto, 2 dic 2026)

- El pipeline es: OCR en el navegador (Tesseract.js) → procesador Python (servicio en la VM socioplus-vm) → payload JSON → dashboard React + catálogo (3 niveles: Departamento / Categoría / Marca). Vision API de Google solo para casos difíciles (respaldo IA del plan $299).
- El backend actual de SocioPlus es Node/Express + MongoDB. El procesador Python
  correría como servicio aparte (Cloud Run / Cloud Function en el proyecto nuevo
  de Google Cloud) o como script en la VM.
- Pendiente: recibir el código Python real del notebook de Colab (Daniel solo
  compartió la especificación, no el código). No reescribir el parser sin verlo:
  las reglas de extracción del ticket de Costco y la clasificación por categoría
  viven en ese código.

## Implementación (Toto, 2 dic 2026)

- El archivo subido (`untitled7.py`) NO trae el procesador: solo la
  especificación en el docstring y una función que imprime el esquema. Al
  correrlo falla con `NameError: frontend_payload is not defined` (esa
  variable no existe en el archivo). No hay código de OCR, ni parsing,
  ni cálculo de membresía, ni clasificación por categoría.
- Procesador real construido: `~/workspace/costco-pwa/ocr-service/ocr_processor.py`.
  Recibe texto OCR, extrae fecha/ticket/artículos/subtotal/IVA/total,
  clasifica cada artículo en Departamento/Categoría/Marca por reglas de
  palabras clave, calcula membresía (2% sobre elegibles sin IVA, remanente
  vs $600, progreso vs $1,200) y genera el payload JSON exacto de la
  especificación. Verificado con 2 tickets demo: sin IVA $13,089.00,
  cashback $261.78, remanente $338.22, progreso 21.81%.

## Estado (4 dic 2026, corrección de Daniel)

- **El OCR (foto del ticket → texto) NO está implementado.** Lo único que existe es el programa Python (`ocr_processor.py`), que recibe el texto que el OCR produzca y lo convierte en el payload.
- En `Tickets.jsx` existe el llamado a Tesseract.js, pero el flujo se detiene en mostrar el texto crudo (TODO: extraer y guardar). No hay captura OCR de punta a punta.
- Orden correcto: (1) implementar la captura OCR en el navegador; (2) envolver el procesador Python como servicio en la VM socioplus-vm; (3) conectar ambos en Tickets.jsx con pantalla de revisión y guardado; (4) probar con tickets reales.

## Implementación del flujo OCR (4 dic 2026)

1. **Servicio HTTP Python** (`ocr-service/`): FastAPI que envuelve
   `ocr_processor.py` sin cambiar su lógica. `GET /health` y
   `POST /parse` (recibe `{"ocr_text": "...", "historial": [...]}` y
   devuelve `{"ticket": ..., "payload": ...}`). Archivos: `app.py`,
   `requirements.txt` (fastapi 0.165.1, uvicorn 0.55.0),
   `Dockerfile` (python:3.12-slim, puerto 8000) y `DEPLOY.md` con los
   comandos para socioplus-vm. Verificado en local con los 2 tickets
   demo: sin IVA $13,089.00, cashback $261.78, remanente $338.22,
   progreso 21.81%; TV clasificado Electrónicos/Televisores/Samsung.
   Docstring del procesador corregido: el OCR lo entrega Tesseract.js
   en el navegador (antes decía Google Cloud Vision).
2. **Flujo en `Tickets.jsx`**: tras el OCR (Tesseract.js), el texto se
   manda al servicio (`VITE_OCR_SERVICE_URL`, default
   `http://localhost:8000`) y lo extraído se muestra en pantalla de
   revisión editable: fecha, artículos (descripción, cantidad, importe,
   elegible, categoría), subtotal, IVA y total. Valida que los
   artículos sumen el subtotal y que subtotal + IVA dé el total (aviso,
   no bloqueo; botón "Ajustar totales"). Al guardar, el monto elegible
   es la suma de importes elegibles (sin IVA) y se manda con
   `api.post('/tickets')` y `source: 'foto'`. Si el servicio no
   responde, la revisión pasa a captura manual (fecha y total
   editables) y el ticket se guarda igual. En modo demo funciona sin
   backend (localStorage). La vía XML no se tocó.
3. **Backend (`routes/tickets.js`)**: TODO resuelto — en tickets de
   foto o PDF el servidor impone el `eligibleAmount` sumando solo los
   artículos elegibles (respeta la marca `elegible` del artículo si
   viene; si no, deduce por palabras clave: gasolina, seguros,
   membresía). La vía XML no se toca. Verificado con harness local:
   cliente que miente con $12,583 → servidor impone $12,083; ticket
   solo de gasolina → $0.00.
4. **Build del frontend**: `npm run build` compila sin errores; el
   flujo nuevo quedó en el bundle y el TODO viejo ya no aparece.

## Pendiente

- **Desplegar el servicio en la VM** (ver `ocr-service/DEPLOY.md`:
  Docker, puerto 8000, regla de firewall). **DESPLEGADO 4 dic 2026**:
  contenedor `socioplus-ocr` corriendo en socioplus-vm, /health y /parse
  verificados en vivo.
- **Probar con tickets reales**: primera prueba 4 dic 2026 con ticket
  real (Sucursal 6316 Santa Fe, 10/11/2026, 26 artículos, total
  $7,101.10; foto en `~/workspace/user/files/48454_4_jtbu.jpg`,
  texto OCR y notas en `ocr-service/test-real-ticket-1/`). El OCR lee
  el ticket con ruido (mejora mucho con preproceso: recorte +
  enderezar + contraste). **Adaptación al formato real HECHA 4 dic
  2026** (ver notas): el parser extrae **22 de 26 artículos**
  (15 correctos, 7 con precio mal leído por el OCR, 4 con precio
  ilegible en la foto), fecha 10/11/2026, ticket 7960, subtotal
  $7,264.20 (−0.01 por el OCR), descuento $163.11, total $7,101.10,
  IVA $696.27; los 2 demos siguen exactos y el servicio local
  devuelve lo mismo que el parser directo. Pendiente: diferencia
  de descuentos ($68.14: cupones 94.97 vs descuento total 163.11,
  sin forzar el cuadre), modelo sin IVA del payload (los precios
  reales ya incluyen IVA) y clasificación por subcadena
  (AGUACATE→Bebidas, PANTENE→Panadería).
- **Vía PDF con pdf.js**: fuera de alcance, su TODO sigue en
  `Tickets.jsx`.
- **Contenido mixto**: el sitio de pruebas es GitHub Pages (HTTPS) y
  el servicio en la VM sería HTTP; el navegador bloqueará la llamada
  hasta que la VM tenga HTTPS. Sin solución definida aún.
