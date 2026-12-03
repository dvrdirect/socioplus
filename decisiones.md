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
- **GitHub Pages (pruebas):** base `/socioplus/` configurada en Vite + basename del router; build subido a la rama `gh-pages` (commit `c2fae267`, 7 archivos) y config actualizada en `main` (`3e735f53`). **Repo ahora PÚBLICO** (1 dic 2026: Pages exige repo público en el plan gratis; Daniel lo aprobó). **Pages ACTIVO y verificado en vivo 1 dic 22:33:** https://dvrdirect.github.io/socioplus/ carga la página de login (redirige a /login, título "SocioPlus — ROI de tu membresía", botones Google/Facebook/correo). **El login real aún NO funciona** — falta configurar OAuth (Google/Facebook) y el backend. Al pasar al dominio propio, la base vuelve a `/`. **Pendiente:** generar los íconos PWA `pwa-192x192.png` y `pwa-512x512.png` (el manifiesto los referencia y aún no existen).
- **Modo demo (1 dic 2026):** botón "Entrar en modo demo" en el login — entra sin cuenta y recorre Panel, Tickets y Simulador con 6 tickets de ejemplo (total $48,250; elegible $41,750; recompensa 2% $835). Los datos viven solo en el navegador (localStorage); subir un XML en demo lo agrega a la lista. Botón "Salir" en el menú. Para quitarlo en producción, basta con quitar el botón de Login. **Verificado en vivo 1 dic 22:43:** panel con $835 / $41,750 / $48,250 / 6 tickets y 69.6% de avance; lista de tickets con los 6 de ejemplo; simulador con $5,000/mes → $1,200/año. (Nota: un primer reporte del navegador describió tickets distintos en esa página; se re-verificó y la lista real es la de ejemplo.)

## Plan de diseño v2 (Claude, 1 dic 2026) — IMPLEMENTADO

- **Paleta C, "azul gobierna, rojo celebra":** primario `#005DAA`, navy `#0A2E5C`, recompensa `#D3202F`, fondo `#F6F7F9`. Verde de éxito ajustado a `#17703F` (el del plan daba 4.43:1 sobre su tinte; ahora 5.40:1). Todos los pares verificados AA por cálculo. Tipografía Plus Jakarta Sans + Inter autoalojadas (@fontsource-variable). Wordmark "Socio" marino + "Plus" rojo. Íconos PWA nuevos (cuadrado azul, "S" blanca, punto rojo) en `frontend/public/icons/`.
- **Sin menciones del porcentaje en ningún copy visible:** "Simulador de recompensa", planes "estimación general de recompensa" / "cálculo exacto", campo del simulador "tu tienda de mayoreo". Verificado: 0 menciones de "2%" y 0 del nombre de la tienda en el bundle de producción. El 2% sigue solo en la lógica de cálculo (backend/frontend), no en el texto.
- **Rutas:** `/` landing, `/login`, `/terminos`, `/privacidad`, `/panel`, `/tickets`, `/simulador` (público, enlazado desde la landing), `/auth/callback` (recibe el token de Google/Facebook y lleva al panel). Manifiesto `start_url` = `/panel` (en Pages de pruebas `/socioplus/panel`; al pasar al dominio propio vuelve a `/panel`).
- **Landing completa** (11 secciones del plan: encabezado, hero con tarjeta de ejemplo "Ejemplo ilustrativo" y $835 fijos, 3 beneficios, punto de equilibrio $60,000 con barra y tabla Dorada/Ejecutiva, cómo funciona, qué cuenta y qué no, foto o XML, planes, FAQ, CTA final, pie con aviso de independencia). CTAs de $199/$299 en "Próximamente" (el cobro NO está activo).
- **Login rediseñado:** botones sociales secundarios con íconos de marca, divisor "o con tu correo", etiquetas visibles, mostrar/ocultar contraseña, línea de consentimiento legal, casilla de aceptación obligatoria en modo "Crear cuenta" (el login usa `/auth/register` y `/auth/login` del backend), paso MFA TOTP ("Verifica tu identidad", 6 dígitos), estados de error con el copy del plan.
- **Panel:** tarjeta héroe de recompensa (tinte rojo, monto en rojo, barra azul con marcadores en $600 y $1,200), mensaje de estado según tramo, 3 métricas, "Qué no cuenta" colapsable, chip "Estimación general" en demo, estados vacío/cargando/error y toast "Ticket agregado" al volver de subir un ticket.
- **Tickets:** control segmentado Foto/XML, "Tomar foto" (capture) + "Elegir de la galería", zona de arrastre, pasos de progreso con aria-live, errores con el copy del plan (lectura, XML inválido, archivo no permitido), aviso de éxito con "Ver mi panel", lista en tarjetas (móvil) y tabla (escritorio).
- **Términos y Privacidad:** pantallas públicas con resumen "En pocas palabras", índice, secciones numeradas y "Volver arriba". El texto legal es un **borrador de estructura** (los puntos que el plan indica cubrir) marcado visiblemente como pendiente de redacción y revisión por un abogado. Contacto: correo de soporte por definir. No hay modal de re-aceptación (el backend aún no guarda versiones de términos).
- **Modo demo solo para pruebas:** activado solo con `VITE_DEMO_MODE=true` en el build. El build de pruebas (GitHub Pages) lo lleva; el botón es de texto al final del login bajo "Solo pruebas" y el aviso es un banner ámbar ("Modo de pruebas: estás viendo datos de ejemplo."). **Verificado: el build de producción sin la variable no contiene ninguna cadena del demo (0 ocurrencias).** La landing no tiene botón "Ver demo"; la tarjeta de ejemplo no usa el modo demo.
- **Decisiones abiertas del plan (pendientes de Daniel):** (1) ¿cobro de $199/$299 activo? (hoy no — CTAs en "Próximamente"); (2) simulador público (sí, aplicado); (3) backend guarda versión de términos (no — sin re-aceptación); (4) registro vs login (resuelto: toggle en el login, casilla solo al crear cuenta); (5) ¿el respaldo de IA envía la imagen fuera? (pendiente — el aviso de privacidad lo marca como por confirmar); (6) ¿quién redacta/aprueba el texto legal? (bloquea el lanzamiento); (7) correo de contacto y fecha de entrada en vigor (pendientes).
- **Pendiente de la implementación (RESUELTO 1 dic 23:31):** los binarios se subieron por el navegador (sesión de dvrdirect, interfaz web de GitHub): a `gh-pages` los 4 woff2 latinos (`assets/`, commit 2e6fb97) y los 3 íconos PNG (`icons/`, commit 76d94c3); a `main` los 3 íconos PNG (`frontend/public/icons/`, commit e3e8cea). Verificado por el conector: los tres archivos descargados son binarios reales (PNG y woff2). Sin los woff2, las fuentes caen a system-ui; el resto del sitio funciona.

## Rediseño de la tarjeta de recompensa (2 dic 2026)

Daniel pidió rediseñar la tarjeta "Recompensa acumulada" con una especificación escrita completa (estructura, medidas, colores, textos exactos, lógica y accesibilidad) y compartió el artifact de Claude donde la había prototipado: https://claude.ai/artifact/3uU4kFEKL8ekHareyTSBJV

**El código del artifact NO fue accesible**: la página del artifact no tiene vista de código (solo vista previa y Exportar HTML/React) y la descarga de la exportación no se pudo leer desde el navegador. La implementación se hizo directamente desde la especificación escrita de Daniel; la vista previa del artifact confirmaba los mismos valores (pastilla, título, $835.00, hitos, pie). Si Daniel quiere el código exacto del artifact, puede exportarlo (HTML o React) y compartir el archivo.

**Qué cambió (RewardCard.jsx reescrito, CSS nuevo `.reward-card`):**
- Tarjeta oscura propia (`--color-hero-*`, igual en modo claro y oscuro), radio 20px, padding 28px, max-width 520px. La clase `.card-hero` (rosa claro) se conserva para el CTA final de la landing, que la sigue usando.
- Título "Tu recompensa" (22px, 700), cifra $835.00 (56px con clamp para 320px, 800, rosa #FF6B86, tabular), subtítulo "de $1,200 para la membresía Ejecutiva".
- Barra solo gráfica, sin texto ni escala: riel 12px #6B4A5D con borde interior 1px #8A6677, relleno rosa con ancho calculado (835/1200 = 69.58%), dos nodos de 28px con borde de 3px del fondo de la tarjeta (50% palomita rosa = cumplido; 100% bandera en riel con anillo = pendiente), margen lateral de 14px para que el nodo final no se salga. `role="progressbar"` con aria-valuemin/max/now y aria-valuetext "$835 de $1,200 acumulados"; nodos aria-hidden.
- Lista de 2 hitos debajo (28px de separación, 10px entre filas; fila 28px | 1fr | auto, fondo rgba(255,255,255,.06), radio 12px, padding 12×14px): Dorada / Desbloqueada / $600; Ejecutiva / Faltan $365 / $1,200. Cada fila usa el mismo icono que su nodo. El "Faltan $X" y el ancho del relleno se calculan desde el monto y la meta; al superar la meta el relleno se limita al 100% y el hito 2 pasa a "Recuperada". La posición del hito intermedio se calcula como umbral/meta (600/1200 = 50%).
- Pie "Máximo al año: $10,000". Se eliminaron el párrafo de estado largo (la información ya está en los hitos) y las etiquetas sobre la barra.
- Pastilla "Ejemplo ilustrativo" (morada #5A2A40 / #FFD3DC) solo con datos de demostración: la landing la pasa siempre (es un ejemplo) y el panel solo en modo demo — el texto del panel cambió de "Estimación general" a "Ejemplo ilustrativo" para unificar.
- La barra genérica `ProgressBar.jsx` (marcadores con etiqueta, relleno azul) NO se tocó: la siguen usando la landing (punto de equilibrio) y el simulador. La barra de la tarjeta vive dentro de RewardCard.jsx. La clase `.chip-reward` quedó sin uso y se eliminó del CSS.
- Contrastes verificados por cálculo: atenuado 9.00:1, rosa 5.52:1, blanco 15.07:1, pastilla 8.48:1 (todos ≥ 4.5:1).

## Rediseño aplicado al simulador (2 dic 2026)

Daniel: "solo falto modificarlo en el simulador". La barra del simulador usaba el ProgressBar viejo (etiquetas sobre la barra y escala "$0 – $60,000"). Se unificó el diseño:

- **ProgressBar.jsx reescrito**: una sola barra para todo el sitio, sin texto ni escala, con nodos de hito (palomita/bandera) y `tone` claro u héroe. `nodes: [{ value, achieved }]`, `label` (nombre accesible) y `valuetext`. Los iconos se comparten vía `MilestoneIcon.jsx` nuevo.
- **Tono claro** (tarjetas claras, relleno azul según la regla de la paleta C): riel azul pálido con borde, relleno azul #005DAA, nodo cumplido azul con palomita blanca, nodo pendiente riel claro con anillo y bandera azul. La lista de hitos usa filas con fondo del color de fondo de página, título en texto, estado en atenuado e importe cumplido en azul.
- **Tono héroe**: el mismo componente con los tokens oscuros; RewardCard.jsx ahora usa `<ProgressBar tone="hero">` y la lista genérica `.milestones.milestones--hero`. Se eliminaron las clases `.hero-progress*` y `.hero-milestone*` (duplicadas) y las viejas `.progress-marker*` / `.progress-scale`.
- **Simulador**: hitos $30,000 ("Cubres la diferencia de $600" / "Cubierta" o "Faltan $X al año") y $60,000 ("Recuperas los $1,200" / "Recuperada" o "Faltan $X al año"), con la lista debajo de la barra. El veredicto se acortó a lo que la lista no dice (el equivalente mensual: "Te faltan unos $X al mes…") y sigue siendo la región aria-live. La barra de punto de equilibrio de la landing usa el mismo componente, así que también quedó con nodos (dos palomitas, sin etiquetas); el párrafo que la acompaña sigue explicando los $30,000/$60,000.

## Logo final (2 dic 2026)

Claude corrigió el logo y dio la versión final; Daniel subió `logos-socioplus-svg.zip` (20 SVGs, sin notas). Diseño: "S" trazada a mano alzada + flecha roja hacia arriba a la derecha; wordmark "Socio" en azul marino + "Plus" en rojo.

- **Kit completo en `frontend/public/logos/`** (20 archivos, también en `dist/logos/`): horizontal color y reverso, horizontal blanco/negro/grises, vertical color y reverso/blanco/negro/grises, símbolo color y reverso/blanco/negro/grises, ícono de app azul y azul-rojo/blanco/gris/negro.
- **Componente `Logo.jsx`**: horizontal a color en modo claro y reverso en modo oscuro (sigue prefers-color-scheme), rutas con `import.meta.env.BASE_URL`, `alt="SocioPlus"`. Se usa en el header (AppShell), la landing (header y footer), Términos/Privacidad (LegalPage) y el login (vertical, 88 px de alto).
- **Íconos PWA PNG sin tocar** (existe `icono-app-azul.svg`; si se quiere, exportarlo a PNG y sustituirlos después).
- **Daniel confirmó 2 dic: los hex del logo se quedan como los dio Claude** (#0B2A5B, #D7191F, #0057B8), aunque difieren levemente de la paleta C. **Pendiente**: el wordmark en los SVG es `<text>` con Plus Jakarta Sans, pero como `<img>` el SVG no usa las fuentes de la página y cae al sans del sistema; para la Plus Jakarta Sans exacta habría que incrustar el SVG en el componente.

## Logo del nav expandible + enlaces de la landing + centrado en login (2 dic 2026)

- **Login: el logo estaba cargado a la izquierda** (medido en vivo: su centro quedaba 108 px a la izquierda del centro de la tarjeta; el símbolo y el wordmark están centrados entre sí dentro del SVG, el problema era la posición del logo en la tarjeta: `.logo` es inline-flex sin centrado y `.auth-card` no centra). Arreglo: `.auth-card .logo { display: flex; justify-content: center; }` — solo el logo se centra; el título y el formulario siguen a la izquierda.
- **Nav expandible**: en el header de la app (`App.jsx`, `<Logo expandable />`), el logo muestra solo el icono (simbolo-color, 28 px) y al pasar el cursor o enfocar el enlace despliega el logo horizontal completo con animación: el icono se desvanece al instante y el logo se despliega (max-width + opacidad, 0.35 s, con 0.1 s de retraso); al salir, el logo se repliega de inmediato y el icono vuelve con 0.15 s de retraso. El icono va en posición absoluta para no empujar el ancho durante la animación; la imagen del logo lleva `flex-shrink: 0` para no aplastarse mientras se despliega. En táctil (sin hover) queda solo el icono; el movimiento respeta `prefers-reduced-motion` (regla global). La landing keeps su logo completo fijo.
- **Enlaces del nav de la landing**: ahora son "Qué es SocioPlus" (#que-es, sección de beneficios, con id nuevo), "Cómo funciona" (#como-funciona), "Planes" (#planes) y "FAQ" (#preguntas, antes "Preguntas"). Solo se ven en escritorio (≥900 px); en móvil el nav sigue oculto.

## Botón flotante de WhatsApp (2 dic 2026)

Botón fijo a la derecha, a la altura del centro (56 px, círculo verde #25D366, glifo oficial de WhatsApp en blanco), visible en todas las páginas (se renderiza en `App.jsx` fuera de las rutas). **Por ahora es SOLO el icono, sin enlace**, a pedido de Daniel: se convertirá en enlace a wa.me con mensaje prellenado cuando confirme el número de contacto (ese número quedará público en el sitio). Componente `WhatsAppFloat.jsx`; el glifo es el path oficial de Simple Icons.

## Colisión de clases .hero-title / .hero-subtitle (2 dic 2026)

El titular del hero de la landing era blanco sobre fondo claro (ilegible): las clases `.hero-title` y `.hero-subtitle` se compartían entre la tarjeta de recompensa y el hero de la landing, y como las reglas de la landing venían después en el CSS, ganaban en ambos lados — el titular de la landing tomaba el color blanco de la tarjeta, y el título y subtítulo de la tarjeta tomaban el tamaño y el color apagado de la landing (título a tamaño display en vez de 22 px, subtítulo en #5A6B80 sobre vino oscuro, por debajo de 4.5:1). Corregido delimitando las reglas: las de la tarjeta ahora son `.reward-card .hero-title` / `.reward-card .hero-subtitle`, y las del hero son `.hero-grid > div:first-child .hero-title` (con `color: var(--color-text)`) / `.hero-subtitle`.

## Sección "El número que importa" reescrita (2 dic 2026, por especificación de Daniel)

Título "Gasta $60,000 al año y recupera tu membresía"; intro en dos líneas ("Ganas el 2% de tus compras elegibles netas." 16 px + "Compras elegibles netas: tus compras menos devoluciones y cancelaciones." 14 px, máx. 70ch). Tarjeta con barra solo gráfica (riel #3A5578 12 px, sin relleno; dos nodos bandera #5AA9E6 en 50% y 100%, sin palomitas), lista de dos metas ($30,000 "Cubres la diferencia con la Dorada" / $2,500 al mes; $60,000 "Recuperas los $1,200 de tu membresía" / $5,000 al mes) y tope en una sola línea ("Tope de recompensa: $10,000 al año, que equivale a $500,000 en compras."). Tabla reducida a Dorada $600 "Sin recompensa" y Ejecutiva $1,200 "2% de tus compras elegibles", sin mención del tope y sin scroll horizontal a 320 px (min-width eliminado). Botón "Calcula tu recompensa" relleno #5AA9E6 / texto #0D1B2E, mismo enlace a /simulador, foco 2 px #FFFFFF. **La sección es oscura (fondo #0D1B2E, tarjeta #122A44) porque los colores especificados solo cumplen 4.5:1 sobre fondo oscuro** (verificado por cálculo: #C5D3E6 9.60:1 sobre tarjeta y 11.40:1 sobre fondo; #5AA9E6 5.73:1; en fondo claro #C5D3E6 da 1.42:1 y #5AA9E6 2.54:1). Barra e iconos con aria-hidden; tabla con th scope="col". El componente ProgressBar ya no se usa en la landing (la barra de esta sección es propia, decorativa); sigue en uso en el simulador y la tarjeta de recompensa.

## Sección "Qué es SocioPlus" creada (2 dic 2026)

La landing no tenía una sección que explicara qué es SocioPlus: el enlace del nav "Qué es SocioPlus" saltaba a "Lo que obtienes". Se creó la sección 2.3 tras el hero, con id="que-es" (movido desde la sección de beneficios) y el texto aprobado por Daniel, con "membresía" en genérico (no "membresía Ejecutiva") porque hay varias membresías: "SocioPlus es una herramienta independiente que sigue tu recompensa y te dice si tu membresía se paga sola. Registra tus tickets por foto o con el XML de tu factura y ve, en tiempo real, cuánto llevas acumulado y cuánto te falta para recuperar tu membresía."

## Sección "Qué es SocioPlus" rediseñada (2 dic 2026, por especificación de Daniel)

Título "Qué es SocioPlus" (32 px/800, 26 px a ≤480 px); definición en una sola oración ("Una herramienta independiente que sigue tu recompensa y te dice si tu membresía se paga sola.") con solo la frase "si tu membresía se paga sola" resaltada (500, blanco), resto 400 #C5D3E6, máx. 60ch. Lista <ol> de 3 pasos en tarjetas (#12284A, borde #2D4A70, radio 14 px, padding 16 px): 1 "Registra tus compras" / "Sube la foto de tu ticket o el XML de tu factura."; 2 "Mira cuánto llevas" / "Tu recompensa acumulada se actualiza en tiempo real."; 3 "Sabe cuánto te falta" / "Te mostramos lo que falta para recuperar tu membresía."; círculos de 36 px con número en #5AA9E6/#0D1B2E. Botón "Registrar un ticket" relleno #5AA9E6. **El botón quedó con href="#" porque en la landing no existe ningún enlace de registro de tickets** (la ruta /tickets existe en la app, detrás de login, pero no hay enlace a ella en la landing); Daniel debe decidir el destino. Sección oscura (#0A1A2D, contenido máx. 720 px) porque los colores especificados solo cumplen 4.5:1 en oscuro (verificado por cálculo: #C5D3E6 11.54:1 sobre fondo y 9.69:1 sobre tarjeta; #0D1B2E sobre #5AA9E6 6.80:1).

## Animación del logo en la landing (2 dic 2026)

El logo del header de la landing era un `<Logo />` estático, sin enlace ni prop `expandable`, mientras que el dashboard usa `<Link className="logo"><Logo expandable /></Link>` (la animación se dispara con `.logo:hover`). Por eso la animación solo sucedía en el dashboard. Corregido: el header de la landing usa ahora el mismo enlace `.logo` con `<Logo expandable />` (icono solo en reposo, logo completo al hover/enfoque). El logo del footer sigue estático.

## Animación del icono flotante de WhatsApp (2 dic 2026)

En reposo el botón se ve más pequeño y tenue (escala 0.9, opacidad 0.7); al pasar el cursor (o enfocarlo con el teclado) vuelve a tamaño y opacidad plenos y se enciende un borde blanco brillante con resplandor verde alrededor (box-shadow: anillo blanco 3 px + resplandor #25D366). Transición suave de 0.25 s. Sigue siendo solo el icono, sin enlace.

## Pantalla Inicia sesión rediseñada (2 dic 2026, por especificación de Daniel)

Pantalla oscura (#0A1A2D) con contenedor de 400 px centrado. Orden: volver, logo vertical 150 px (siempre variante reverso, porque la clara no se lee sobre fondo oscuro), título "Inicia sesión" 28 px/800, subtítulo "Entra para llevar el control de tu membresía.", tarjeta #12284A (radio 18 px, padding 20 px) con botones sociales, separador "o con tu correo" (role="separator"), campos Correo (placeholder tu@correo.com, inputmode email) y Contraseña (toggle Mostrar/Ocultar con aria-pressed, padding-right 84 px), enlace nuevo "¿Olvidaste tu contraseña?" con href="#" (NO existe ruta de recuperación en la app), botón "Entrar con correo", "¿No tienes cuenta? Crea una" (solo "Crea una" es el botón). Aviso legal movido DEBAJO de la tarjeta; "Solo pruebas" y la línea blanca eliminados; demo ahora es el enlace de texto "Probar con datos de ejemplo" (sigue gated por VITE_DEMO_MODE, solo fuera de producción). Bordes de campos y botones en #55759E porque #4A6A94 no cumple 3:1 (2.65:1 sobre tarjeta, 2.91:1 sobre campo). **Punto sin cumplir: el acceso biométrico NO existe en la app — no hay icono, detección ni lógica de huella/rostro/passkey en ningún archivo — por lo que no había nada que conservar; el campo de correo quedó con padding-right 14 px (el estado "icono oculto" de la tarea). Si Daniel quiere el acceso biométrico, es una función nueva (WebAuthn), no un cambio de diseño.**

## Dashboard + catálogo (decisión 2 dic 2026, junta con el socio)

- La plataforma actual replica la funcionalidad que ya incluye la app de Costco. El diferenciador que hace que los clientes quieran contratar SocioPlus será:
  1. **Dashboard**: compras en tablas + gráficas dinámicas.
  2. **Catálogo de productos en 3 niveles**: Departamento / Categoría / Marca (ej. Electrónicos / Televisores / Samsung).
- Pendiente: origen de los datos del catálogo (¿se construye desde los tickets escaneados por OCR o se precarga un catálogo semilla?). También qué gráficas van primero.

## Panel + Catálogo implementados (2 dic 2026, 23:30 EST)

- **Adapter** `frontend/src/dashboardPayload.js`: normaliza los datos del panel (tickets, montos, categorías) para el dashboard y el catálogo. Verificado con node (37/37: sin IVA 13089.00, cashback 261.78, remanente 338.22, progreso 21.81%).
- **Panel** (`pages/Dashboard.jsx` reescrito + `components/DonutChart.jsx` nuevo con Recharts + `components/FilterBar.jsx` nuevo + `pages/panel.css` nuevo): gráficas dinámicas (dona por categoría), filtros y tablas de compras. `components/ProgressBar.jsx` ganó el tono `dark`; los tonos `light`/`hero` quedaron intactos.
- **Catálogo** (`pages/Catalogo.jsx`, `components/ProductSheet.jsx`, `pages/catalog.css` nuevos; ruta `/panel/catalogo` en `App.jsx`): 3 niveles Departamento / Categoría / Marca.
- **Recharts** instalado (`^3.11.3`): `frontend/package.json` y `frontend/package-lock.json` actualizados. Build de pruebas con `VITE_DEMO_MODE=true npm run build` pasó sin errores (783 módulos, JS `index-XgbIsXg2.js`, CSS `index-Bd3SDoNh.css`; solo avisos: chunk >500 kB y dynamic-import de `demo.js`/`api.js`).
- **Desviaciones conocidas**: "Periodo de mi membresía" sin restricción de fecha; KPIs en "—" sin resultados; RewardCard conserva su barra interna tono hero junto a la ProgressBar dark; mosaicos de tablet en 2 columnas; buscador fijo top 53 px; nodo sin artículos muestra "0 productos".
- **Pendiente**: verificación visual a 320/375/768/1024/1440; el filtro de tienda sigue fuera del alcance por no existir el campo en el payload.

## Correcciones del Panel por especificación de Daniel (2 dic 2026, 23:58 EST)

- **Fondo de página #F6F7F9** (antes oscuro cuando el sistema está en modo oscuro): `body:has(.panel)`; solo la sección "Tu membresía Ejecutiva" es oscura (#0A1A2D, radio 16, padding 20/32). Navegación en azul marino #0A2E5C con texto blanco y logo reverso, solo en la ruta del panel (`.app-shell:has(.panel)`).
- **Alineación**: encabezado, contenido y banner de pruebas en el mismo contenedor centrado de 1200 px, márgenes laterales 16/24/32 px.
- **Una sola meta**: el mensaje principal es "Te faltan $X.XX para recuperar tu membresía Ejecutiva" (remanente dinámico, 2 decimales); se quitó "de $1,200 para la membresía". Hitos únicos en toda la pantalla: Inicio $0, Membresía recuperada $600, Tope anual $1,200. "Membresía Dorada" ya no aparece en el panel.
- **Dinero con 2 decimales**: los estados de hito usan `formatMoney` ("Faltan $348.78", "Faltan $948.78"); las etiquetas de nodo $0/$600/$1,200 se quedan como están escritas.
- **Una sola ProgressBar**: `RewardCard` ganó la variante `variant="panel"` (sin mini barra, sin lista de hitos, sin subtítulo; conserva título, cifra de cashback y "Máximo al año: $10,000"). La variante por omisión (landing, vino/rosa) no cambia.
- **Paleta RewardCard en el panel**: tarjeta #12284A con borde izquierdo de 4 px #D3202F, cifra en blanco, chip "Ejemplo ilustrativo" en #E8F1FA/#0A2E5C, sin rosa ni vino.
- **Filtros**: 44 px de alto, texto 16 px, etiquetas Inter 600 12/16 #5A6B80; deshabilitado con texto #5A6B80 al 60% y borde #D8DFE8; botón "Filtros" con hoja inferior en móvil (ya existía, se verificó).
- **KPIs**: cifra Plus Jakarta Sans 700, 32/40; mismo alto en las tres tarjetas (grid stretch).
- **Banner de pruebas**: un solo estilo (fondo #E8F1FA, texto #0A2E5C); se eliminó la línea bajo el banner (era el borde inferior del encabezado, `.app-header:has(.demo-banner)` sin borde).
- **Sin tocar**: Catálogo, bug del filtro por árbol, 404.html. Pendiente: verificación visual a 1280 y 320 px.

## Corrección de 2 defectos visuales del Panel (3 dic 2026, madrugada)

Verificación en vivo de escritorio tras las 9 correcciones (panel con $13,089.00 / $261.78 / $338.22 / 21.81%):

- **Defecto A — relleno de la barra invisible en la sección oscura (REAL):** causa raíz: `.progress--dark` (panel.css) y `.progress` (index.css) tienen la misma especificidad (0,1,0) y panel.css se concatena ANTES que index.css en el bundle compilado (verificado en el CSS: `.progress--dark` en la posición 14679, `.progress` en 47235), así que el fondo claro `#E8F1FA` de `.progress` ganaba la cascada: la pista quedaba clara con relleno claro encima y el avance no se distinguía (el ancho sí se aplicaba: `max(21.81%, 6px)`). Corrección: selector duplicado `.progress.progress--dark` (0,2,0), que gana sin importar el orden del bundle. Sin cambios en JSX ni en los tonos light/hero; el globo y los nodos no se tocaron.
- **Defecto B — rosa sobre oscuro en el hito "Inicio" (REAL):** la lista de hitos del panel reutiliza `.milestones--hero` de index.css, cuyo "cumplido" es rosa `#FF6B86` (fondo del icono y color del importe "$0"); el pendiente usaba círculo vino `#6B4A5D` y el estado gris rosado `#D6C3CD`. Corrección en panel.css, solo bajo `.panel-dark` (la RewardCard de la landing no cambia): icono cumplido verde `#17703F` con palomita blanca, importe cumplido en blanco; icono pendiente `#1E3A63` con borde claro e icono `#E8F1FA`; estado en `#C5D3E6`. Contrastes ≥4.5:1 (verde/blanco 5.40:1; #C5D3E6 ~11:1 sobre #0A1A2D). El borde superior rojo del KPI "Cashback generado" no se tocó (intencional, spec §1).
- **Publicado:** main `93ba6be9` (panel.css) y gh-pages `4d975090` (build `index-6paxSTYk.css` / `index-CimTsFMl.js`); decisiones.md en main aparte. Verificado en vivo contra el bundle nuevo.

## Sistema de dos temas claro/oscuro — cierre (3 dic 2026, madrugada)

Cuarto y último equipo: tokenizó el chrome restante del Panel, calculó contrastes, compiló, publicó y verificó a nivel de bundle. Los tres equipos anteriores entregaron: temas (`theme.js` + tokens `--sp-*` en `index.css` + selector en el menú Cuenta), dona (rampas LIGHT/DARK + región dona de panel.css) y tabla (región tabla de panel.css).

**Hallazgo previo al push: los equipos 1–3 no habían subido su trabajo.** El head remoto de `main` seguía en `2b848c0c` (decisiones.md del arreglo de los 2 defectos) y `frontend/src/theme.js` no existía en remoto; `index.css`, `App.jsx`, `main.jsx`, `dashboardPayload.js`, `DonutChart.jsx` y `Landing.jsx` locales diferían del remoto. Verificado por comparación archivo por archivo contra el head remoto (script `/tmp/diff_remote.py`): todo lo demás estaba idéntico. Por eso el push a `main` incluye los archivos de los tres equipos además de los de este cierre — de lo contrario `main` quedaba inconsistente (panel.css referencia tokens `--sp-*` que no existirían en el `index.css` remoto, y `DonutChart.jsx` importa `theme.js` inexistente). `Landing.jsx` solo trae 3 líneas de copy ya aprobado (eyebrow "Seguimiento de tu recompensa", titular "…membresía Ejecutiva…", subtítulo con "por foto o con el XML de tu factura") que tampoco se habían subido. El build de `gh-pages` ya servía ese copy en vivo antes de este push, así que no es un cambio nuevo de cara al usuario.

### 1. Tokens aplicados (chrome del Panel, `pages/panel.css`, 48 reemplazos)

No se tocaron las regiones de dona ni de tabla, ni `index.css`, `App.jsx` ni `DonutChart.jsx`. Todos los valores llevan respaldo claro (`var(--sp-x, #valor-claro-original)`). La cascada `.card` (index.css, `--color-surface`/`--color-border`) vs `.panel-card` (panel.css, `--sp-surface`/`--sp-border`) ya no produce superficies oscuras con texto claro: ambas resuelven a los mismos valores por tema.

| Zona | Reglas | Tokens |
|---|---|---|
| Página y pie del panel | `body:has(.panel)`, `.app-footer` (color y borde) | `--sp-bg`, `--sp-text-2`, `--sp-border` |
| Encabezado | `.panel-title`, `.panel-subtitle` | `--sp-text`, `--sp-text-2` |
| Botones | `.panel-btn-primary` (+hover/active), `.panel-btn-secondary` (+hover/active), `.panel-btn-text`, `.panel-filters-count` | `--sp-primary`, `--sp-primary-hover`, `--sp-on-primary`, `--sp-surface`, `--sp-link`, `--sp-row-hover` |
| Estados | `.panel-offline` (fondo/texto), `.panel-error` (+h2, p) | `--sp-row-hover`, `--sp-text`, `--sp-surface`, `--sp-reward` (borde), `--sp-text-2` |
| Filtros | contenedor desktop, etiquetas, inputs/selects, foco, deshabilitado, `aria-invalid`, error, ruta, hoja móvil (fondo, título, pie), chips y su botón quitar | `--sp-surface`, `--sp-border`, `--sp-text-2`, `--sp-text`, `--sp-focus`, `--sp-bg`, `--sp-reward`, `--sp-primary`, `--sp-on-primary`, `--sp-row-hover` |
| KPIs | tarjeta (fondo/borde), icono, etiqueta, cifra, cifra cumplida, apoyo | `--sp-surface`, `--sp-border`, `--sp-row-hover`, `--sp-link`, `--sp-text-2`, `--sp-text`, `--sp-success` |
| KPI cashback | `.panel-kpi--reward` borde superior 4 px rojo | `--sp-reward` — CONSERVADO, intencional del spec §1 (acento, nunca texto) |
| Sección membresía | `.panel-dark` (ver decisión abajo) | borde en oscuro `--sp-border` |
| Tarjetas de sección | `.panel-card`, `.panel-card h2` | `--sp-surface`, `--sp-border`, `--sp-text` |
| Estado vacío | ilustración, párrafo | `--sp-text`, `--sp-text-2` |
| Esqueletos | `.panel-skeleton` (base + degradado shimmer), `.panel-skeleton-donut`, `.panel-skeleton-table` | `--sp-row-hover`, `--sp-bg`, `--sp-surface`, `--sp-border` |
| Aviso legal | `.panel-legal` | `--sp-text-2` |

**Intencionalmente SIN tokenizar (colores fijos, con comentario en el CSS):** cabecera navy `#0A2E5C` con texto blanco en ambos temas (el marino se lee igual sobre página clara y oscura; blanco 13.48:1); todo el interior de `.panel-dark` (RewardCard `#12284A` con borde rojo, textos `#FFFFFF`/`#C5D3E6`, chip `#E8F1FA`/`#0A2E5C`, ProgressBar dark `#1E3A63`/`#E8F1FA`, hitos con verde `#17703F`, globo blanco, etiquetas de nodo blancas) porque la sección es oscura por diseño en ambos temas; el anillo de foco `.panel-dark :focus-visible` sigue `#E8F1FA` fijo (`--sp-focus` en claro es `#005DAA`, invisible sobre `#0A1A2D`); sombras `rgba(10,46,92,0.06)` y scrim `rgba(10,26,45,0.5)` (efectos, no superficies). El toast vive en `index.css` (`.toast`, ya temático) y no tiene reglas en panel.css.

**Decisión — sección "Tu membresía Ejecutiva" en tema oscuro:** en tema claro queda EXACTAMENTE como Daniel la aprobó (fondo `#0A1A2D`, RewardCard `#12284A` con borde rojo, textos claros). En tema oscuro la página ya es `#0A1A2D`, así que la sección conserva su fondo aprobado y se distingue con un borde de 1 px en `--sp-border` (`#2A4670`), aplicado solo con `:root[data-theme='dark']` y con la media query para `[data-theme='auto']`. En claro NO lleva borde. El borde mide 1.84:1 contra la página (divisor sutil, ver §2); la distinción principal la dan el contenido y la RewardCard interior, igual que en claro la tarjeta `#12284A` se distingue de la sección `#0A1A2D` por solo 1.22:1 por diseño aprobado.

### 2. Contrastes calculados (script `contrast-check.js` en la raíz del repo, `node contrast-check.js`)

Mínimos: texto 4.5:1, gráfica/bordes/foco 3:1. **Todos los pares del contrato pasan**, salvo la rampa clara de la dona (ver desviación 1).

| Par | Claro | Oscuro |
|---|---|---|
| `--sp-text` sobre `--sp-bg` / `--sp-surface` | 14.69 / 15.75 | 16.35 / 13.72 |
| `--sp-text-2` sobre `--sp-bg` / `--sp-surface` | 5.09 / 5.46 | 8.69 / 7.29 |
| `--sp-link` sobre `--sp-bg` / `--sp-surface` | 6.23 / 6.67 | 7.62 / 6.40 |
| `--sp-success` sobre `--sp-bg` / `--sp-surface` | 5.72 / 6.13 | 7.91 / 6.64 |
| Blanco sobre `--sp-primary` | 6.67 | 6.67 |
| `--sp-focus` sobre `--sp-surface` / `--sp-bg` | 6.67 / 6.23 | 12.88 / 15.35 |
| Rampa dona 1–6 + Otros sobre `--sp-surface` | 6.67 / 13.48 / 3.98 / **2.30** / **1.72** / 5.46 / **1.34** | 12.88 / 6.40 / 3.70 / 8.53 / 4.90 / 4.47 / 5.18 |
| Banner (texto sobre fondo) | `#0A2E5C` sobre `#E8F1FA`: 11.80 | `--sp-text` sobre `--sp-row-hover`: 11.38 |

Extras medidos (informativos): `--sp-reward` sobre superficie 5.23 (claro) / **2.81** (oscuro); `--sp-border` sobre superficie 1.34 (claro) / 1.55 (oscuro); borde `.panel-dark` en oscuro 1.84; blanco sobre navy del header 13.48; fila seleccionada del catálogo con `--sp-link` sobre tinte 5.21 (con `--sp-border` habría sido 1.26); relleno ProgressBar tono por defecto en oscuro 1.79 (ver desviación 3).

### 3. Catálogo mínimo (`pages/catalog.css`, 5 reglas)

`--color-primary` como texto pasaba a `--sp-link`: migas `.catalogo-miga` (l. 163), monograma `.catalogo-monograma` (l. 387), enlace de ruta `.product-sheet-ruta-enlace` (l. 621). Bordes: foco del buscador (l. 64) a `--sp-focus` (es indicador de foco; `--sp-border` daría ~1.5:1 sobre la superficie oscura); borde izquierdo de fila seleccionada (l. 815) a `--sp-link` y NO a `--sp-border`: medido, `--sp-border` (`#2A4670`) sobre el tinte oscuro (`#16385C`) da 1.26:1, peor que el original, mientras `--sp-link` da 5.21:1. Queda como texto/fondo el uso de `--color-primary` en `.catalogo-vista-btn[aria-pressed='true']` (fondo `#005DAA` con texto blanco, 6.67:1 en ambos temas) y `--color-primary-tint` como fondos (ya temático). No se tocó el bug del filtro por árbol. Otros usos de `--color-primary` como texto fuera del panel: ninguno — en `index.css` solo aparece como fondo de relleno (`.progress-fill`, `.progress-node--done`, `.milestone-icon--done`), `accent-color` del checkbox y definición del token.

### 4. Script inline anti-flash (`frontend/index.html`)

Se añadió en `<head>` un script mínimo que fija `data-theme` desde `localStorage` (`socioplus-theme`, o `'auto'` si no hay valor válido) antes del primer pintado; `main.jsx` sigue aplicando `applyTheme()` antes del render. Sin valor guardado el tema es `'auto'`, igual que en `theme.js`.

### 5. Build y publicación

- Build: `VITE_DEMO_MODE=true npm run build` OK (7.10 s; solo el aviso habitual de chunk >500 kB). Bundle nuevo: `assets/index-5Dvi7Y5b.js` / `assets/index-DC4Se9Ei.css`. Verificado en el bundle compilado: `.panel-dark{border:1px solid var(--sp-border...)}` para oscuro, tokens `--sp-*` en el CSS, `socioplus-theme` y `Automático` en el JS, script inline en `dist/index.html`.
- **Publicado:** main `635d94cc86f2ae4b164eea7d16c624ed107076f2` (11 archivos: `frontend/index.html`, `frontend/src/App.jsx`, `main.jsx`, `index.css`, `theme.js` (nuevo), `dashboardPayload.js`, `components/DonutChart.jsx`, `pages/Landing.jsx`, `pages/catalog.css`, `pages/panel.css`, `contrast-check.js` (nuevo)); gh-pages `c00560691776551c8bd2d9f2ec7ecac058fd3c80` (7 archivos: `index.html`, `manifest.webmanifest`, `registerSW.js`, `sw.js`, `workbox-9c191d2f.js`, `assets/index-DC4Se9Ei.css`, `assets/index-5Dvi7Y5b.js`). SHAs registrados en `~/workspace/costco-pwa.muse-github-snapshot-sync.json` (40 entradas). Nota: las herramientas de lectura del conector ignoran el parámetro de rama (devuelven `main`), así que el head de `gh-pages` se verificó por el registro previo (`4d975090`) y por el sitio en vivo sirviendo ese build antes del push.
- **Verificación en vivo a nivel de bundle** (el service worker es persistente: nunca la primera carga): el CSS nuevo `assets/index-DC4Se9Ei.css` está servido en vivo (rastreado 05:54 UTC): `browser.find` confirma los bloques `:root[data-theme=light/auto/dark]` con todos los tokens `--sp-*`, la tokenización del chrome del panel (`--sp-bg`, `--sp-text`, `--sp-primary`, `--sp-link`, `--sp-focus`, `--sp-reward`, `--sp-success`…) y la regla `:root[data-theme=dark] .panel-dark{border:1px solid var(--sp-border…)}`. El JS nuevo (`index-5Dvi7Y5b.js`) dio 404 en un primer intento justo tras el push (despliegue de Pages aún propagando) y no se reintentó esa misma URL; 'Automático' y `socioplus-theme` están verificados en el JS del build local y el ref de `gh-pages` apunta al commit confirmado. La verificación visual a 320/1280 px queda para el agente principal con navegador en vivo.
- `decisiones.md` se subió a `main` aparte, como en entregas anteriores.

### 6. Desviaciones conocidas

1. **Rampa clara de la dona bajo 3:1 vs superficie:** `--sp-chart-4` `#7FB0DB` 2.30:1, `--sp-chart-5` `#A9C9E6` 1.72:1, `--sp-chart-other` `#D8DFE8` 1.34:1 (la rampa oscura pasa entera, mínimo 3.70:1). NO se ajustó el token: el contrato fija esos valores, `index.css` estaba fuera del alcance de este equipo, y la rampa renderizada vive en `dashboardPayload.js` (los tokens CSS solo la replican; nada los lee). Además, en la familia azul monocromo no hay 6 azules distintos que pasen 3:1 sobre blanco — oscurecer el extremo pálido colapsa la distinción entre segmentos (p. ej. `#4A90D9` 3.30:1 es casi indistinguible de `--sp-chart-3` `#3A84C4`). La dona sigue siendo legible porque cada segmento tiene su fila en la leyenda con nombre, importe y porcentaje en texto, y los segmentos se separan con trazo color superficie. Arreglo real pendiente de decisión de Daniel: paleta de matices diversos para la rampa clara, o aceptar la desviación.
2. **Rojo de error en oscuro 2.81:1:** `--sp-reward` `#D3202F` sobre superficie oscura `#12284A` no llega a 4.5:1 como texto de error (`.panel-filter-error`) ni a 3:1 como borde (`.panel-error`, `input[aria-invalid]`). El contrato fija `--sp-reward` igual en ambos temas y el borde rojo del KPI es intencional; no se cambió. Propuesta para aprobar: `--sp-reward` oscuro más claro (p. ej. `#FF8A80`, que ya es `--color-danger` en oscuro) o usar `--color-danger` solo para texto/borde de error.
3. **ProgressBar tono por defecto en oscuro 1.79:1:** relleno `#005DAA` sobre pista tinte `#16385C` en simulador/landing. Reportado, no rediseñado, por límite de la tarea.
4. **Bordes 1 px por debajo de 3:1:** `--sp-border` sobre superficie 1.34:1 (claro) / 1.55:1 (oscuro); son divisores finos de tarjeta, no controles, y el diseño los usa desde el plan v2. El borde de `.panel-dark` en oscuro (1.84:1) es un divisor sutil deliberado (ver §1).
5. **Rutas no tokenizadas por completo:** solo el Panel y el mínimo del Catálogo (§3) se tokenizaron con `--sp-*`. El resto del sitio sigue usando `--color-*` (ya temáticas en `index.css` desde el equipo de temas) y secciones oscuras fijas por diseño aprobado (login, "Qué es SocioPlus", "El número que importa", tarjeta héroe vino/rosa). Nada de eso se tocó.
