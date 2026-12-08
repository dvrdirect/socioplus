# Verificación en fotos — 8 dic 2026

Constancia de lo verificado visualmente en las fotos originales antes de
implementar las correcciones C1–C7 (el reporte ya lo afirmaba por lectura
manual; aquí se re-verificó con recortes ampliados).

## T1 — `~/workspace/user/files/48816_0_k2j7.jpg` (27 dic 2025, 12 artículos)

Recorte: `/tmp/ticket-crops2/t1_items.png` (bloque de artículos + totales).

- **No hay ninguna línea de cupón en este ticket.** Los 12 artículos están
  visibles y ninguno es un cupón; no hay descuento instantáneo impreso.
- Suma de las 12 líneas impresas: **$3,517.64**; subtotal impreso:
  **$3,462.64**. Diferencia exacta: **$55.00**. El ticket impreso no suma
  por sí mismo (no es error del OCR).
- CORDON BLEU impreso: código **643887**, precio **299.49** (el OCR leyó
  693887 / 299.99: confusión 4→9).
- PRETZEL impreso: **737G** (el OCR leyó 7376: G→6).
- KS TOMATE impreso: código **8993** (4 dígitos).
- `1454442KS PECHUGAS POLLO`: el "KS" va pegado al código y con espacio
  antes de la descripción (caso que la regla C1 debe conservar como
  "PECHUGAS POLLO").
- Pagos: VALE ELECTRONICO 400.00 + DEBITO 2,993.75 = 3,393.75 = total.

## T3 — `~/workspace/user/files/48830_2_uxiq.jpg` (04 abr 2026, 14 artículos)

Recorte: `/tmp/ticket-crops2/t3_peso.png` (líneas de peso de ENSALADA PAL).

- La línea de peso imprime `0.875 kg @ 169.16 / kg MAN WT` (con espacio
  entre `/` y `kg`).
- **El número tras `@` (169.16) coincide con el importe del artículo
  (169.16), NO es el precio por kg**: 0.875 × 169.16 = 148.02 ≠ 169.16.
  Lo mismo en MOLIDA DE WA: 1.360 kg @ 415.99, importe 415.99
  (1.360 × 415.99 = 565.75 ≠ 415.99).
- EAN de peso variable (verificado en los dos casos de T3 y en el ticket
  de referencia 10/11/2026):
  - `2683256013604` → 1.360 kg; `2605360008758` → 0.875 kg;
    `2605360008284` → 0.828 kg.
  - Layout: `2` + 6 dígitos de artículo + 5 dígitos de peso en gramos +
    dígito verificador. El peso está en `codigo[7:12]` (`01360`,
    `00875`, `00828`); el slice anterior `codigo[6:12]` daba 601360 g
    (601 kg, absurdo).
- Semántica adoptada (documentada en el código): en pesables,
  `cantidad` = peso en kg y `precio_unitario` = importe / cantidad
  ($/kg); el número tras `@` se ignora.
