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

## 3. Paleta de colores

Pensada para una app financiera: verde de dinero y crecimiento como protagonista, azul marino para dar seriedad, dorado solo como acento de "recompensa". Contrastes verificados por cálculo (WCAG 2.1): todos los pares de texto/fondo cumplen AA (≥ 4.5:1).

| Uso | Nombre | Hex |
|---|---|---|
| Primario (botones, enlaces, marca) | Verde profundo | `#0E6B4F` |
| Primario claro (hover, modo oscuro) | Verde menta | `#3ECF9A` |
| Primario hover (modo claro) | Verde medio | `#128A66` |
| Secundario (encabezados, navegación) | Azul marino | `#14324A` |
| Acento (recompensa, badges, 2%) | Dorado | `#E8A100` |
| Fondo claro | Gris verdoso claro | `#F6F8F7` |
| Superficie clara (tarjetas) | Blanco | `#FFFFFF` |
| Fondo oscuro | Verde casi negro | `#0E1A15` |
| Superficie oscura (tarjetas) | Verde oscuro | `#16241D` |
| Texto principal (claro) | Verde casi negro | `#16241D` |
| Texto secundario (claro) | Gris verdoso | `#4A5A51` |
| Texto principal (oscuro) | Blanco verdoso | `#EAF2ED` |
| Texto secundario (oscuro) | Gris verdoso claro | `#A9BDB2` |
| Éxito | Verde éxito | `#1E8E5A` |
| Advertencia | Ámbar oscuro | `#B7791F` |
| Error | Rojo | `#C0392B` |
| Info | Azul | `#2563EB` |
| Borde claro | Gris borde | `#DCE5DF` |
| Borde oscuro | Gris borde oscuro | `#2A3D33` |

**Contrastes verificados (texto/fondo):**

| Par | Ratio |
|---|---|
| Texto principal `#16241D` / blanco `#FFFFFF` | 16.10:1 |
| Texto principal `#16241D` / fondo claro `#F6F8F7` | 15.10:1 |
| Texto secundario `#4A5A51` / blanco | 7.31:1 |
| Primario `#0E6B4F` / blanco (o blanco sobre primario) | 6.49:1 |
| Blanco / secundario marino `#14324A` | 13.25:1 |
| Texto `#EAF2ED` / fondo oscuro `#0E1A15` | 15.65:1 |
| Texto secundario `#A9BDB2` / fondo oscuro | 9.01:1 |
| Texto oscuro `#1A1A1A` / acento dorado `#E8A100` | 7.90:1 |
| Error `#C0392B` / blanco | 5.44:1 |

**Reglas de uso:** el dorado `#E8A100` solo para acentos, badges y cifras destacadas, nunca para texto de cuerpo (sobre blanco no contrasta); sobre dorado va texto oscuro `#1A1A1A`. Los botones principales son verde `#0E6B4F` con texto blanco. En modo oscuro, el primario pasa a menta `#3ECF9A`.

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

**Paleta:** primario verde profundo `#0E6B4F`, secundario azul marino `#14324A`, acento dorado `#E8A100`, fondo claro `#F6F8F7`, fondo oscuro `#0E1A15`, texto principal `#16241D` en claro y `#EAF2ED` en oscuro.

**Por qué:** es el nombre más corto, más fácil de recordar y el que mejor conecta con el público (los miembros se llaman a sí mismos "socios"); el verde comunica dinero y crecimiento, el marino da la seriedad que necesita una app financiera y el dorado representa la recompensa del 2% sin copiar los colores de ninguna tienda.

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
