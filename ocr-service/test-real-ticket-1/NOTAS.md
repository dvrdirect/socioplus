# Prueba con ticket real 1 — 4 dic 2026

Foto: `~/workspace/user/files/48454_4_jtbu.jpg` (ticket Costco real,
Sucursal 6316 Santa Fe, 10/11/2026 18:38, ticket 7960, 26 artículos,
Sub-total $7,264.21, Descuento $163.11, Total $7,101.10, IVA 16% $696.27).

## Resultado

- OCR (Tesseract.js 5.1.1, 'spa', con preproceso: recorte + enderezar
  -4° + 2x + autocontraste + umbral): texto legible, la mayoría de los
  26 artículos reconocibles, pero con ruido: puntos decimales leídos
  como espacios ("332 46" por 332.46), letras sustituidas en códigos,
  "Sub-tfotal".
- Sin preproceso el OCR es casi inutilizable; con preproceso mejora
  mucho. En la app hará falta guiar la foto (cerca, derecha) o
  preprocesar en el navegador antes de Tesseract.
- Parser (`ocr_processor.py`, reglas del formato demo): extrajo
  **0 de 26 artículos, subtotal/IVA/total en 0**. El servicio responde
  bien (HTTP 200, payload válido), el problema son las reglas.

## Adaptación al formato real (4 dic 2026)

Se adaptó `ocr_processor.py` al formato de este ticket (aprobado por
Daniel). Cambios, todos en el parser (la estructura del payload no
cambia, salvo dos campos aditivos en `resumen_ticket`: `descuento` y
`descuentos`):

1. `_normalizar_linea`: elimina `"` y `'` sueltos del OCR; quita la
   basura no alfanumérica al inicio de la línea (así `| Descuento
   163.11` ya se reconoce como total y no como artículo); junta
   decimales partidos ("332 46" → 332.46; "7.264 2" → 7,264.21) y la
   regla del "4" leído como "A" ("55 134" → "55.13 A").
2. Línea de artículo real: código 5–13 dígitos + 0–2 letras,
   descripción, precio, indicador "A" opcional, sin cantidad (cantidad
   = 1). Se mantiene compatibilidad con el formato demo (cantidad
   explícita al final de la descripción, se separa con
   `_separar_cantidad`).
3. Artículos por peso: la línea `X kg @ Y /kg` marca el contexto; si
   la línea se lee mal pero contiene "/kg", el peso se decodifica del
   código EAN de peso variable (código de 12–13 dígitos que empieza
   con "2": los dígitos 6–11 son los gramos — `260536000828` →
   0.828 kg). El importe es el total de la línea y `precio_unitario` =
   importe / cantidad.
4. Cupones: líneas `CUPON DE DESCUENTO N.NN-R` → lista `descuentos`
   con importes negativos; la línea `Descuento 163.11-` → campo
   `descuento` (si falta, se usa la suma de cupones).
5. Totales: aceptan `Sub-total` (incl. "Sub-tfotal" del OCR),
   `Descuento 163.11-`, `Total`, `IVA 16.00% 696.27`; fecha
   DD/MM/AA → 20AA.
6. `ticket_id` solo de líneas `TICKET:` (FOLIO/No. solo como
   respaldo al final); ya no toma el "NO NNNN" de la dirección.
7. Tres correcciones extra (halladas al depurar línea por línea):
   - Basura pegada al precio sin espacio (`!21.72`, `$36.56`,
     `'07.41`): el regex de artículo ahora permite 0–2 caracteres
     no alfanuméricos entre descripción y precio.
   - Basura al final (`A >: fi`, `A " f`, `a 1`): el patrón de
     terminación ahora permite cualquier texto sin dígitos y como
     mucho un dígito suelto, en vez de exigir solo letras.
   - La normalización de decimales partidos exige que después no
     haya más dígitos, para no tocar cupones ni fechas.
8. El cálculo de membresía y la clasificación por palabras clave NO
   se tocaron (decisión de la tarea).

### Resultado final (verificado 4 dic 2026)

Parser sobre `raw_ocr.txt` (mismo texto OCR, sin re-leer la foto):

| Campo | Obtenido | Real | Estado |
|---|---|---|---|
| fecha | 10/11/2026 | 10/11/2026 | ✓ |
| ticket_id | 7960 | 7960 | ✓ |
| subtotal | $7,264.20 | $7,264.21 | −0.01 (el OCR leyó "7.264 2", perdió el último "1") |
| descuento | $163.11 | $163.11 | ✓ |
| total | $7,101.10 | $7,101.10 | ✓ |
| IVA | $696.27 | $696.27 | ✓ |
| artículos | **22 de 26** | 26 | 15 correctos, 7 con precio mal leído, 4 faltan |
| cupones | 27.66 + 67.31 = 94.97 | 94.97 | ✓ (ver diferencia abajo) |

- **15 correctos** (descripción + precio): MERENGUES 168.79,
  TOALLITAS 332.46, ORG INDIA 357.02, QUESO PANELA 183.12,
  QUESO OAXACA 213.80, BLACK BOV CALZONES 305.85, PEREJIL 55.13,
  VITAMIN SEA 428.62, NOPAL 102.19, NEUTROGENA 551.38, ENSALADA
  PAL 160.08 (cantidad 0.828 por decodificación EAN, precio
  unitario 193.33), BAYMAR SARDINILLAS 172.88, PANTENE 189.24,
  SAZONADOR ITALIANO 56.16, MAYONESA 203.57.
- **7 con precio mal leído por el OCR** (error de lectura, no del
  parser; el usuario los corrige en la pantalla de revisión):
  PAPEL HIGIENICO 4417.08 (real 449.08), AGUACATE 21.72 (121.72),
  QUESO CHEDDAR 7.41 (107.41), KLEEN 7.08 (97.08), SECRET CLINICAL
  36.56 (336.56), GILLET VENUS 190.90 (490.00), DETERGENTE PODS
  159.31 (459.31). Patrón: el OCR pierde el primer dígito del
  precio ("1" → nada, "4" → nada).
- **4 faltan** (precio ilegible o tachado en la foto): PERA ANJOU
  (OCR "12198" sin decimal), PHILIPS RECORTADOR (precio tachado
  con marcador, $1,336.19 deducido del subtotal), ACEITE UVA (OCR
  "2 y '28"), SALMAS (OCR "!!t 59a").
- Suma de artículos extraídos: $8,320.35 vs subtotal $7,264.20
  (**diferencia +$1,056.15**): la pantalla de revisión la marca
  para corrección del usuario. El desglose cuadra exactamente:
  +$3,968.00 del error de PAPEL, −$1,189.10 de los otros seis
  precios mal leídos.
- Payload de membresía con lo extraído: sin_iva $8,320.35,
  cashback $166.41, progreso 13.87%. Con los valores reales exactos
  sería sin_iva $6,404.83, cashback $128.10, progreso 10.68%.
  **El cálculo del payload sigue tratando los importes de los
  artículos como sin IVA (modelo del demo); en el ticket real los
  precios ya incluyen IVA, así que el cashback sale inflado — queda
  pendiente afinar ese modelo, no se forzó el cuadre.**
- Los 2 tickets demo embebidos siguen dando los valores verificados
  (demo 1: sin IVA $13,089.00, cashback $261.78, remanente $338.22,
  progreso 21.81%; demo 1: 4 artículos, demo 2: 2 artículos).
- Servicio FastAPI en local (venv nuevo `/tmp/ocr-venv2`,
  `uvicorn app:app --port 8002`): POST /parse con el texto OCR real
  devuelve **exactamente lo mismo que el parser directo**
  (mismo ticket, mismos 22 artículos, misma membresía).

### Lo que sigue sin cuadrar / pendiente

- **Descuentos: 163.11 vs 94.97 (diferencia $68.14).** Los dos
  cupones suman 94.97 pero el ticket descuenta 163.11. NO se forzó
  el cuadre: el parser reporta `descuento` = 163.11 (línea del
  ticket) y `descuentos` = [27.66, 67.31] (cupones). La diferencia
  no está explicada por las líneas visibles del OCR.
- **7 precios mal leídos + 4 faltantes** (ver arriba): son errores
  del OCR, no del parser. La pantalla de revisión de la app existe
  para eso, pero conviene mejorar el preproceso de la foto (esta
  prueba usó recorte + enderezar −4° + 2x + autocontraste + umbral;
  sin preproceso el OCR es casi inutilizable).
- **Modelo sin IVA — RESUELTO 4 dic 2026** (regla de Daniel, ver
  sección "Regla de IVA/descuento" arriba): en tickets reales la
  base es subtotal − descuento − IVA (6,404.82, cashback 128.10);
  los demos no cambian.
- **Clasificación**: la clasificación por palabras clave NO se
  tocó en esta tarea, pero este ticket deja tres errores visibles:
  AGUACATE HASS → Alimentos/Bebidas (la regla "AGUA" casa con
  "AGUACATE"), PANTENE → Alimentos/Panadería (la regla "PAN" casa
  con "PANTENE"), TOALLITAS DESEC → General/Otros (la regla
  "TOALLA" no casa con "TOALLITAS"). Queda como mejora del
  clasificador (coincidencia por palabra completa, no subcadena).
- **Subtotal −0.01**: el OCR perdió el último dígito ("7.264 2" por
  7,264.21). Error de lectura, no del parser.

## Regla de IVA/descuento (4 dic 2026, decisión de Daniel)

**Base elegible sin IVA = subtotal − descuento − IVA**, con el
descuento de la línea "Descuento" del ticket (163.11), no la suma de
cupones. Implementada en `calcular_membresia` vía
`_base_elegible_ticket` (sin cambiar la estructura del payload):

- El formato demo y el real definen "subtotal" distinto. En el demo
  el subtotal es SIN IVA (subtotal + IVA = total) y la base sigue
  siendo la suma de importes elegibles. En el real el subtotal YA
  incluye IVA (subtotal − descuento = total) y la base es
  subtotal − descuento − IVA, repartida por la fracción elegible
  (importes elegibles / suma de importes). Si no cuadra ningún
  estilo, se usa el comportamiento original. Tolerancia de $1.00
  para el ruido del OCR en los totales. Si IVA es 0 o falta, la base
  es subtotal − descuento.

**Desviación respecto a la fórmula propuesta en la tarea (reportada,
no escondida):** la fórmula literal
`(elegibles − descuento × elegibles/suma) × factor` depende de la
suma de artículos, y con el OCR de este ticket esa suma está
corrompida (8,320.35 por los 7 precios mal leídos): daría base
7,357.46 y cashback 147.15, no los 6,404.83 / 128.10 verificados.
La forma implementada (`base_ticket × fracción_elegible`) es
algebraicamente idéntica cuando el OCR está limpio, pero no depende
de la suma de artículos, que es lo que pedía la verificación.

### Resultado (verificado 4 dic 2026)

| Campo | Obtenido | Esperado | Estado |
|---|---|---|---|
| base elegible sin IVA | $6,404.82 | $6,404.83 | −0.01 (el subtotal se leyó 7,264.20 en vez de 7,264.21; error del OCR, no de la fórmula) |
| cashback 2% | **$128.10** | $128.10 | ✓ exacto |
| remanente | $471.90 | — | — |
| progreso | 10.67% | 10.68% (estimado previo) | el cálculo exacto da 10.67 (128.10/1200 = 10.675%) |
| demos | sin IVA $13,089.00, cashback $261.78, remanente $338.22, progreso 21.81% | idem | ✓ sin cambios |

- Casos borde probados: ticket real + gasolina de $1,000 →
  base 5,717.63 (6,404.82 × 8320.35/9320.35, la parte de gasolina
  queda fuera); IVA = 0 → base 7,101.09 (= subtotal − descuento);
  sin total → comportamiento original (suma de elegibles 8,320.35);
  historial mixto real + demo 1 → sin IVA 18,965.82, cashback
  379.32 (cada ticket con su estilo).
- Servicio FastAPI en local (venv `/tmp/ocr-venv2`, puerto 8003):
  POST /parse con el texto OCR real devuelve base 6,404.82 y
  cashback 128.10, igual que el parser directo. Servidor detenido
  tras la prueba.
- NO desplegado a la VM ni push a GitHub (pendiente, lo hace Toto).

## Pendiente (después de la adaptación)

- Resolver la diferencia de descuentos ($68.14) y mejorar la
  clasificación por palabras clave (coincidencia por palabra
  completa). El modelo sin IVA ya está resuelto (regla de Daniel
  del 4 dic 2026, ver sección arriba): base = subtotal − descuento
  − IVA en tickets reales, demos sin cambios.
- Documentar el preproceso de la foto para la app (recorte,
  enderezar, contraste, umbral): sin preproceso el OCR es casi
  inutilizable.
- Probar con un segundo ticket real (otro formato / otra sucursal)
  antes de dar el parser por cerrado.
