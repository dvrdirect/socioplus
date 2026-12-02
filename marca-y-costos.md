# Propuesta de marca y costos — PWA de membresía (proyecto final de Daniel)

Fecha: 1 dic 2026. Fuentes: Informe Ejecutivo del proyecto, decisiones en `decisiones.md`, precios verificados en la conversación del 1 dic 2026 (Google Cloud Vision, Cloud Run, AWS) y tabla fiscal del informe (RESICO 2027, IVA 7%).
Tipo de cambio de referencia para conversiones USD→MXN: ~$18.50 MXN/USD (tasa observada en transferencias de nov 2026). **Las conversiones a MXN son estimadas.**

> Nota legal: ninguno de los nombres propuestos usa la palabra "Costco" ni imita su marca o logo. La app debe presentarse como independiente y no afiliada a Costco, con un aviso visible de "no afiliada a Costco".

---

## 1. Nombres de proyecto (6 opciones)

Todos funcionan como dominio (.mx / .com.mx) y como Gmail del proyecto. **Disponibilidad de dominio y de Gmail NO verificada: hay que comprobarla antes de comprar o crear nada.**

### 1. SocioPlus
- **Idea:** "Socio" es la palabra que los propios miembros usan para referirse a sí mismos; "Plus" = más valor por tu membresía.
- **Por qué funciona:** corto, fácil de decir y de recordar, suena a marca y no a descripción genérica. Funciona igual en México y en el extranjero.
- Dominio sugerido: `socioplus.mx` · Gmail sugerido: `socioplusmx@gmail.com`

### 2. MiRecompensa
- **Idea:** el 2% Ejecutivo es, literalmente, la recompensa anual del socio. El nombre vende el beneficio, no la herramienta.
- **Por qué funciona:** emocional y directo; el usuario entiende de inmediato que la app le ayuda a ganar algo.
- Dominio sugerido: `mirecompensa.mx` · Gmail sugerido: `mirecompensaapp@gmail.com`

### 3. PuntoDos
- **Idea:** guiño al 2% Ejecutivo sin decirlo de forma literal. Corto, moderno y con potencial de logo (el número 2 como marca).
- **Por qué funciona:** suena a app joven, es muy memorable y da para un isotipo fuerte. Riesgo: alguien puede leerlo como "versión 2.0".
- Dominio sugerido: `puntodos.mx` · Gmail sugerido: `puntodosapp@gmail.com`

### 4. ValeMás
- **Idea:** juego con la frase mexicana "vale más": tu membresía vale más cuando sabes cuánto te devuelve.
- **Por qué funciona:** frase hecha, pegajosa, con carácter mexicano. Comunica valor en dos sílabas.
- Dominio sugerido: `valemas.mx` · Gmail sugerido: `valemasapp@gmail.com`

### 5. CuentasClaras
- **Idea:** el problema que resuelve la app es la falta de visibilidad financiera del socio.
- **Por qué funciona:** transmite confianza y transparencia, justo lo que necesita una app que maneja dinero. Es el nombre más serio y el más largo.
- Dominio sugerido: `cuentasclaras.mx` · Gmail sugerido: `cuentasclarasapp@gmail.com`

### 6. ClubAhorro
- **Idea:** une "club de precios" (el modelo de negocio) con "ahorro" (el beneficio).
- **Por qué funciona:** descriptivo y directo para el público que compra en clubes de precio; se entiende sin explicación.
- Dominio sugerido: `clubahorro.mx` · Gmail sugerido: `clubahorroapp@gmail.com`

---

## 2. Concepto de diseño de marca

### Logo (idea descrita, sin imagen generada)
- **Isotipo:** un ticket de compra cuyas líneas se transforman, de abajo hacia arriba, en barras de una gráfica ascendente que terminan en una flecha hacia arriba con un check (✓). El ticket representa el insumo (lo que el usuario sube) y la gráfica, el resultado (su dinero de vuelta).
- **Logotipo:** el nombre en minúsculas con una tipografía geométrica, con el símbolo "+" o el "2" (según el nombre elegido) integrado en el isotipo, no como texto.
- **Versiones:** a color sobre fondo claro, en blanco sobre fondo verde oscuro, y un ícono cuadrado para la pantalla de inicio de la PWA (192 px y 512 px).
- **Lo que NO debe hacer el logo:** no usar rojo/azul de Costco, no usar su tipografía, no incluir la palabra Costco ni un carrito que imite su imagen.

### Tipografía sugerida (Google Fonts, gratuitas, licencia abierta)
- **Títulos y números grandes:** **Sora** o **Manrope** (geométrica, moderna, muy legible en cifras).
- **Texto y UI:** **Inter** (diseñada para pantallas; distingue bien 0/O y 1/l, clave en montos).
- **Números y montos:** usar siempre cifras tabulares (todas del mismo ancho) para que las columnas de dinero no bailen.

### Tono de la marca
- Claro, directo y sin jerga financiera. Tuteo. Español neutro mexicano.
- Frases tipo: "Tu membresía ya se pagó sola", "Te faltan $X para recuperar los $1,200", "Este mes llevas $X de regreso".
- Nunca promete ganancias ni rendimientos: la app mide lo que el usuario ya compró, no invierte nada.

---

## 3. Paleta de colores — opción C, "azul gobierna, rojo celebra" (plan v2, Claude, 1 dic 2026)

Reemplaza la paleta verde/dorado original. El azul es el color de acción y el rojo se reserva a la recompensa: en un producto de ahorro, el rojo como color principal se lee como pérdida o error. Contrastes verificados por cálculo (WCAG 2.1): todos los pares de texto/fondo cumplen AA (≥ 4.5:1). El verde de éxito del plan (#1B7F4B) daba 4.43:1 sobre su tinte, así que se ajustó a #17703F (5.40:1 sobre el tinte, 6.13:1 sobre blanco).

| Uso | Token | Hex |
|---|---|---|
| Acción primaria (botones, enlaces, navegación, barra de progreso) | --color-primary | `#005DAA` |
| Hover primario | --color-primary-hover | `#004578` |
| Pressed primario | --color-primary-pressed | `#003A66` |
| Tinte azul (chips, avisos info, pista de barra) | --color-primary-tint | `#E8F1FA` |
| Títulos y marca (wordmark) | --color-navy | `#0A2E5C` |
| Acento recompensa (monto, marcadores de meta, "Plus" del wordmark) | --color-reward | `#D3202F` |
| Hover acento | --color-reward-hover | `#A8151F` |
| Tinte rojo (fondo de tarjeta de recompensa) | --color-reward-tint | `#FDECEE` |
| Éxito | --color-success | `#17703F` |
| Tinte éxito | --color-success-tint | `#E6F4EC` |
| Error (siempre con icono y texto, nunca solo color) | --color-danger | `#B3261E` |
| Tinte error | --color-danger-tint | `#FBEAE8` |
| Texto de aviso | --color-warning-text | `#8A5A00` |
| Tinte aviso | --color-warning-tint | `#FFF4D6` |
| Fondo claro | --color-bg | `#F6F7F9` |
| Superficie clara (tarjetas) | --color-surface | `#FFFFFF` |
| Borde claro | --color-border | `#D8DFE8` |
| Texto principal (claro) | --color-text | `#12233D` |
| Texto secundario (claro) | --color-text-muted | `#5A6B80` |

Modo oscuro (prefers-color-scheme): fondo `#0B1B2E`, superficie `#122A44`, superficie elevada `#183452`, borde `#2A4566`, texto `#EAF1F8`, texto secundario `#A9BACD`, primario `#5EA8E8`, recompensa `#F0556A`, éxito `#4CC38A`, error `#FF8A80`, tintes: primario `#16385C`, recompensa `#3A1F2E`, éxito `#12372A`, error `#3B1E22`, aviso `#3A2E10`. Texto sobre botones azul y rojo en oscuro: azul noche `#0B1B2E`, no blanco. Sombras casi nulas en oscuro; la elevación se marca con borde y superficie más clara.

**Contrastes verificados (texto/fondo):**

| Par | Ratio |
|---|---|
| Texto principal `#12233D` / blanco `#FFFFFF` | 15.75:1 |
| Texto secundario `#5A6B80` / fondo `#F6F7F9` | 5.09:1 |
| Blanco / primario `#005DAA` | 6.67:1 |
| Blanco / recompensa `#D3202F` | 5.23:1 |
| Rojo `#D3202F` / tinte `#FDECEE` | 4.58:1 |
| Éxito `#17703F` / blanco | 6.13:1 |
| Éxito `#17703F` / tinte `#E6F4EC` | 5.40:1 |
| Error `#B3261E` / blanco | 6.54:1 |
| Aviso `#8A5A00` / tinte `#FFF4D6` | 5.41:1 |
| Texto `#EAF1F8` / superficie oscura `#122A44` | 12.80:1 |
| Texto secundario `#A9BACD` / superficie oscura `#122A44` | 7.35:1 |
| Azul claro `#5EA8E8` / fondo oscuro `#0B1B2E` | 6.81:1 |
| Rojo claro `#F0556A` / fondo oscuro `#0B1B2E` | 5.13:1 |

**Reglas de uso:** el rojo `#D3202F` solo para el monto de la recompensa, los marcadores de meta y el detalle del wordmark, nunca para botones principales ni para la barra de progreso (la barra va en azul). Los errores siempre llevan icono, texto y borde, nunca solo color. El wordmark es "Socio" en azul marino + "Plus" en rojo. El ícono de la PWA es un cuadrado redondeado azul `#005DAA` con una "S" blanca y un punto rojo en la esquina. Manifiesto: theme_color `#005DAA`, background_color `#F6F7F9`.

### 3.1 Tarjeta héroe de recompensa (rediseño, 2 dic 2026)

La tarjeta de recompensa es una superficie oscura propia, igual en modo claro y oscuro (no usa los tintes de la paleta C). La barra es solo gráfica —sin texto ni escala— y el estado vive en una lista de hitos con el mismo icono que su nodo (palomita = cumplido, bandera = pendiente).

| Uso | Token | Hex |
|---|---|---|
| Fondo de la tarjeta | --color-hero-bg | `#3A1D2D` |
| Acento rosa (cifra, relleno, nodos e importes cumplidos) | --color-hero-accent | `#FF6B86` |
| Texto principal sobre la tarjeta | --color-hero-text | `#FFFFFF` |
| Texto secundario sobre la tarjeta | --color-hero-muted | `#D6C3CD` |
| Riel de la barra | --color-hero-track | `#6B4A5D` |
| Línea / anillo de nodo pendiente | --color-hero-line | `#8A6677` |
| Fondo de la pastilla "Ejemplo ilustrativo" | --color-hero-chip-bg | `#5A2A40` |
| Texto de la pastilla | --color-hero-chip-text | `#FFD3DC` |

**Contrastes verificados (texto/fondo):** atenuado `#D6C3CD` / tarjeta `#3A1D2D` = 9.00:1; rosa `#FF6B86` / tarjeta = 5.52:1; blanco / tarjeta = 15.07:1; pastilla `#FFD3DC` / `#5A2A40` = 8.48:1. Todos cumplen AA (≥ 4.5:1).

---

## 4. Costos (MXN)

### 4.1 Costos fijos

| Concepto | Costo | Estado |
|---|---|---|
| Dominio propio (.mx / .com.mx) | ~$150–$250 MXN/año (~$13–$21/mes) | **Estimado**, por verificar en el registrador |
| VM e2-micro (Google Cloud, proyecto nuevo) | $0 USD/mes | **Verificado:** el nivel Always Free incluye 1 e2-micro por cuenta de facturación (regiones US). Como el proyecto usa Gmail y cuenta nuevos, aplica. Si se agotara: ~$6 USD/mes ≈ $111 MXN/mes (estimado) |
| IP pública de la VM | ~$3.65 USD/mes ≈ **$68 MXN/mes** | **Verificado** (precio de lista Google Cloud). La VM gratis no incluye la IP |
| Cloud Run (ruta de escalado futuro) | $0 USD/mes | **Verificado:** nivel gratuito de 2M peticiones/mes, 180,000 vCPU-segundos y 360,000 GB-segundos |
| MongoDB Atlas M0 | $0 USD/mes | **Verificado:** 512 MB gratis |
| Google OAuth + Facebook Developers | $0 | **Verificado:** sin costo |
| Servicio de correo (verificación, avisos) | $0 en nivel gratuito | **Estimado**, por elegir proveedor (p. ej. niveles gratuitos de 100–300 correos/día) |
| Apple Developer | No aplica | Apple quedó fuera de la autenticación (hubiera costado $99 USD/año) |
| **Total fijo mensual estimado, año 1** | **~$85 MXN/mes** (dominio ~$17 + IP ~$68). Si la VM saliera del nivel gratuito: ~$196/mes | Rango **$85–$200/mes** |

### 4.2 Costos variables

| Concepto | Costo | Estado |
|---|---|---|
| Pasarela por cobro (3.6% + $3 + IVA) | **$15.97 MXN por cada venta de $299** | Según el informe (corresponde a la tarifa estándar de Stripe México; confirmar al elegir proveedor) |
| IVA enterado al SAT por venta | **$18.04 MXN por venta de $299** | Según el informe (RESICO, IVA definitivo 7%) |
| ISR RESICO por venta | **$2.58 MXN por venta de $299** | Según el informe (ISR 1.0%) |
| Google Cloud Vision (tickets difíciles) | Primeras 1,000 unidades/mes gratis; luego $1.50 USD/1,000 unidades ≈ **$0.03 MXN por ticket** | **Verificado.** Con el presupuesto de $1,000 MXN/mes del informe se cubrirían ~36,000 tickets difíciles/mes además de los 1,000 gratis |
| Cloud Run por encima del nivel gratuito | $0.40 USD por millón de peticiones extra ≈ $7.40 MXN | **Verificado.** A ~10 peticiones/cliente/mes, 425 clientes ≈ 4,250 peticiones/mes: ni el 1% del nivel gratuito |
| Atlas por encima de 512 MB | Siguiente escalón de unos pocos USD/mes | **Estimado** (no se alcanza en el año 1 con el volumen previsto) |

**Ingreso neto libre por cliente (plan $299): $262.41 MXN** (según el informe: $299 − pasarela $15.97 − IVA $18.04 − ISR $2.58).

### 4.3 Qué cubren los niveles gratuitos (año 1)

| Servicio | Nivel gratuito | Uso previsto año 1 | ¿Alcanza? |
|---|---|---|---|
| VM e2-micro (cuenta nueva) | 1 VM 24/7, 30 GB disco, 1 GB salida | 1 VM para backend | Sí |
| Cloud Run | 2M peticiones/mes | ~4,250 peticiones/mes | Sí, de sobra |
| Vision API | 1,000 unidades/mes | Pocos cientos de tickets difíciles/mes (la mayoría se lee con Tesseract gratis en el navegador) | Sí |
| Atlas M0 | 512 MB | Usuarios + tickets de 425 clientes | Sí |
| Tesseract.js | 100% gratis (corre en el celular del usuario) | Todos los tickets legibles | Sí |
| Correo | 100–300 correos/día | Verificaciones y avisos | Sí |

### 4.4 Año 1 con 425 clientes (meta del informe)

| Concepto | Anual | Mensual |
|---|---|---|
| Ingresos (425 × $299) | $127,075 | $10,590 |
| Pasarela (425 × $15.97) | −$6,787 | −$566 |
| Impuestos IVA + ISR (425 × $20.62) | −$8,764 | −$730 |
| Operación ($3,500) + fondo IA ($12,000) | −$15,500 | −$1,292 |
| Infraestructura fija (dominio + IP) | −$1,020 | −$85 |
| Colegiatura ($6,000/mes) | −$72,000 | −$6,000 |
| **Colchón neto** | **≈ +$23,000** | **≈ +$1,917** |

El informe proyecta un colchón de +$24,026/año; la diferencia (~$1,000) es el dominio y la IP pública, que el informe no desglosa. El fondo de IA de $1,000/mes es una reserva: el gasto real de Vision en el año 1 se estima en $0–$50/mes porque la mayoría de los tickets se leen gratis con Tesseract.

**Costo mensual estimado del año 1 (operativo, sin colegiatura): ≈ $2,670–$2,790 MXN/mes** (infra ~$85–200 + pasarela ~$566 + impuestos ~$730 + operación/IA ~$1,292).
**Costo mensual total con colegiatura: ≈ $8,670–$8,790 MXN/mes.** Ingreso mensual: ~$10,590 MXN.

### 4.5 Punto de equilibrio

- **Equilibrio real (utilidad $0, cubriendo colegiatura + operación + IA + infra): ≈ 340 clientes/año ≈ 28–29 suscripciones/mes.**
- **Meta del informe (con colchón de ~$24,000/año): 425 clientes/año ≈ 36 suscripciones/mes.**
- Cada cliente de $299 deja $262.41 netos; cada cliente extra por encima de 340 es casi pura utilidad para el colchón (menos ~$20.62 de impuestos y pasarela, ya incluidos en el cálculo).

---

## 5. Recomendación final

**Nombre: SocioPlus** — `socioplus.mx` · Gmail `socioplusmx@gmail.com` (verificar disponibilidad de ambos antes de comprar o crear).

**Paleta (plan v2, 1 dic 2026):** opción C "azul gobierna, rojo celebra" — primario azul `#005DAA`, títulos azul marino `#0A2E5C`, acento de recompensa rojo `#D3202F`, fondo `#F6F7F9`; modo oscuro con primario `#5EA8E8` y texto sobre botones en azul noche `#0B1B2E`. Tipografía: Plus Jakarta Sans (títulos/wordmark) + Inter (cuerpo/números), autoalojadas con @fontsource-variable. Wordmark "Socio" marino + "Plus" rojo; ícono PWA: cuadrado azul con "S" blanca y punto rojo.

**Por qué:** es el nombre más corto, más fácil de recordar y el que mejor conecta con el público (los miembros se llaman a sí mismos "socios"); el azul transmite confianza y control financiero, y el rojo se reserva para celebrar la recompensa, sin copiar los colores de ninguna tienda.

**Costo mensual estimado del año 1:** ~$2,700 MXN/mes operativo (~$8,700 con colegiatura), frente a ~$10,590 MXN/mes de ingresos con 425 clientes.

## 6. Planes confirmados (informe nuevo, 1 dic 2026)

Escalera de valor de tres niveles (sección 4 del informe). El Plan Negocio $399 sigue como opción, pero no viene detallado en la tabla nueva.

| Característica | Gratis ($0) | $199 MXN/año | $299 MXN/año |
|---|---|---|---|
| Perfil objetivo | Prueba inicial y cálculo rápido de break-even | Socio individual con seguimiento continuo del 2% | Control profundo, respaldo de IA y uso familiar/negocio |
| Escaneo de tickets (OCR) | Hasta 3 tickets/mes (OCR local) | Ilimitados (OCR local) | Ilimitados + respaldo IA en tickets borrosos o largos |
| Cálculo de recompensa 2% | Estimación general rápida | Cálculo exacto excluyendo no elegibles e IVA | Cálculo exacto + alertas hacia el tope de $10,000 |
| Tickets internacionales | Conversión básica (1 moneda) | Conversión automática a MXN | Conversión automática a MXN + historial multi-moneda |
| Historial y exportación | Últimos 30 días (vista resumida) | Historial anual y gráficas por categoría | Historial multi-año + exportación a Excel / CSV |
| Tarjetas / perfiles | 1 tarjeta titular | 1 tarjeta titular | Hasta 2 tarjetas (titular + complementaria) |

Implicación para el código: el plan gratis debe limitarse a 3 tickets/mes y a estimación general del 2%; el respaldo IA (Vision) es solo para $299. El modelo de usuario ya usa los planes `free` / `199` / `299` / `399`.

---

## Pendiente de verificar antes de gastar

1. Disponibilidad del dominio `socioplus.mx` (o el nombre que se elija) y su precio real en el registrador.
2. Disponibilidad del Gmail del proyecto.
3. Confirmar la tarifa de la pasarela al elegir entre Stripe y Mercado Pago.
4. Elegir el proveedor de correo y su nivel gratuito.
5. Límites del plan gratis vs plan de $299 — **confirmado 1 dic 2026 (ver sección 6)**.
