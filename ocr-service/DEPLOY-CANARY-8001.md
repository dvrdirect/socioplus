# Runbook — Despliegue canario del OCR (puerto 8001 → 8000) con rollback

Rama: `fix/ocr-reporte-5-tickets` (HEAD de código a desplegar `3bf3006`, incluye C5b y PASO 2–5; el commit del runbook mismo es posterior y solo añade este archivo).
Servicio: `socioplus-ocr` (FastAPI, `ocr-service/`, contenedor Docker).
VM: `socioplus-vm` (Debian 12, e2-micro, 1 GB RAM + 1 GB swap), IP `34.56.126.3`, proyecto `socioplus-mx`, zona `us-central1-a`.

> **Acceso a la VM:** el sandbox de Muse no tiene `gcloud` y su proxy de salida bloquea SSH (puerto 22). Los comandos de esta guía se ejecutan en **Cloud Shell** (proyecto `socioplus-mx`) o por SSH directo desde una máquina con `gcloud` instalado. Las pruebas por `curl` a los puertos 8000/8001 sí se pueden hacer desde el sandbox.
> **No ejecutar sin antes hacer push de la rama a GitHub** (lo hace el agente principal, no este runbook).
> **Nada de esto toca el frontend ni el backend Node**: solo cambia el servicio Python del puerto 8000. No hace falta rebuild del frontend.

## Estado actual (antes de empezar)

- Contenedor en producción: `socioplus-ocr`, imagen `socioplus-ocr:latest`, puerto `8000`, con `--restart unless-stopped`, mounts y variables efectivas según `docker inspect` (verificado 9 dic 2026): `-v /home/socioplusmx/document-ai-key.json:/app/document-ai-key.json:ro`, `-e DOCUMENT_AI_PROJECT_ID=socioplus-mx -e DOCUMENT_AI_LOCATION=us -e DOCUMENT_AI_PROCESSOR_ID=caebc07944066c21 -e GOOGLE_APPLICATION_CREDENTIALS=/app/document-ai-key.json`. OJO: el runbook decía antes `-v ~/documentai-sa.json:/app/documentai-sa.json:ro`, pero ese archivo NO existe en el host (Docker crea un directorio vacío al montar una ruta inexistente); la clave real es `~/document-ai-key.json` (2360 bytes, 4 dic). No usar el mount viejo.
- Código en la VM: copia por `scp` en `~/ocr-service` (no es un checkout git; el repo clonado vive en `~/socioplus`, rama `main`).
- Firewall: regla `socioplus-ocr-8000` (tcp:8000, tag `http-server`).
- Commit en producción (puerto 8000): el código es el baseline pre-fix (equivalente a `ffbfcb0` local; el `main` clonado en la VM está en `5e8711e6`, `ffbfcb0` es un commit solo local). Verificado por comportamiento: las respuestas frescas del :8000 el 9 dic 2026 coinciden con el parser viejo. **Reversa real: imagen `socioplus-ocr:prev-ffbfcb0`, ID `ad4bf2607b26`, creada en el Paso 0 y confirmada con `docker images` el 9 dic 2026.** El tag local `pre-ocr-fix` vive solo en local (el conector de GitHub no empuja tags).
- GitHub: rama `fix/ocr-reporte-5-tickets` subida como snapshots; el snapshot actual incluye el código `3bf3006` + este runbook.

## Paso 0 — Fijar el punto de rollback (en la VM)

```bash
# Etiquetar la imagen actual para poder volver atrás aunque se re-etiquete :latest
sudo docker tag socioplus-ocr:latest socioplus-ocr:prev-ffbfcb0
# Registrar cómo corre hoy el contenedor (por si hay que replicarlo a mano)
sudo docker inspect socioplus-ocr --format 'imagen={{.Config.Image}} restart={{.HostConfig.RestartPolicy.Name}} puertos={{.HostConfig.PortBindings}}'
sudo docker ps --filter name=socioplus-ocr
# Registrar el commit desplegado hoy
git -C ~/socioplus rev-parse HEAD   # se espera ffbfcb0 (main)
free -m   # la VM tiene 1 GB RAM + 1 GB swap; dos contenedores a la vez deben caber
```

## Paso 1 — Llevar el código nuevo a la VM y construir la imagen

Opción A (recomendada, usa el repo ya clonado):

```bash
cd ~/socioplus && git fetch origin && git checkout fix/ocr-reporte-5-tickets
git rev-parse --short HEAD   # debe dar 3bf3006 (o un HEAD posterior que solo añada este runbook)
cp -r ocr-service ~/ocr-service-new
```

Opción B (si el repo no está al día): desde la máquina local,
`gcloud compute scp --recurse ocr-service socioplus-vm:~/ocr-service-new --project=socioplus-mx --zone=us-central1-a`.

Construir (el contenedor viejo sigue corriendo en el 8000 mientras tanto):

```bash
cd ~/ocr-service-new && sudo docker build -t socioplus-ocr:fix-ocr .
```

## Paso 2 — Levantar el canario en el 8001

```bash
# Comando CORREGIDO 9 dic 2026 (ver "Resultado del canary" abajo): mismos mounts y
# variables efectivas que producción (docker inspect), solo cambian nombre, puerto e imagen.
# NO usar el mount viejo ~/documentai-sa.json (no existe; Docker crea un directorio vacío).
sudo docker run -d --name socioplus-ocr-canary --restart unless-stopped \
  -p 8001:8000 \
  -v /home/socioplusmx/document-ai-key.json:/app/document-ai-key.json:ro \
  -e DOCUMENT_AI_PROJECT_ID=socioplus-mx -e DOCUMENT_AI_LOCATION=us \
  -e DOCUMENT_AI_PROCESSOR_ID=caebc07944066c21 \
  -e GOOGLE_APPLICATION_CREDENTIALS=/app/document-ai-key.json \
  socioplus-ocr:fix-ocr
curl -s http://localhost:8001/health        # {"ok": true, "service": "socioplus-ocr"}
sudo docker logs socioplus-ocr-canary --tail 20
docker stats --no-stream --format '{{.Name}} {{.MemUsage}}'   # vigilar RAM (1 GB)
```

## Paso 3 — Probar el canario con 2–3 fotos reales

Solo si las pruebas se hacen desde fuera de la VM (p. ej. desde el sandbox),
abrir el puerto temporalmente (desde Cloud Shell):

```bash
gcloud compute firewall-rules create socioplus-ocr-8001 --project=socioplus-mx \
  --allow=tcp:8001 --target-tags=http-server \
  --description="Canary OCR SocioPlus (temporal, borrar tras el despliegue)"
```

Desde el sandbox, con las fotos de `~/workspace/user/files/`:

```bash
for f in 48823_1_hviu 48830_2_uxiq 48844_4_s9go; do
  curl -s -F "file=@$HOME/workspace/user/files/${f}.jpg" \
    http://34.56.126.3:8001/ocr-parse -o /tmp/canary-$f.json
done
```

Criterios de aceptación (comparar contra los mismos tickets en el :8000 actual):

| Foto | Esperado en el canario |
|---|---|
| `48823_1_hviu` (T2) | 7 artículos, 4 cupones, diferencia +100.00, descuento 60.75, total 2643.00, estado `revisar_lectura`, `correcciones` con descuento y total, `membresia_y_cashback.provisional: true` |
| `48830_2_uxiq` (T3) | 14 artículos, cuadra `true`, estado `cuadra`, diferencia 0.00, `provisional: false` |
| `48844_4_s9go` (T5) | JUEGO DE CAMA MAT marcado `revisar: true` con `sugerencia_importe: 1185.63`, estado `revisar_lectura` |
| General | HTTP 200 en las 3, sin errores 5xx, tiempo de respuesta parecido al :8000 |

Si algo no cuadra: NO seguir al paso 4. Parar el canario y revisar.

## Paso 4 — Cambio al 8000 (solo si el paso 3 salió bien)

```bash
sudo docker stop socioplus-ocr && sudo docker rm socioplus-ocr
sudo docker run -d --name socioplus-ocr --restart unless-stopped \
  -p 8000:8000 \
  -v /home/socioplusmx/document-ai-key.json:/app/document-ai-key.json:ro \
  -e DOCUMENT_AI_PROJECT_ID=socioplus-mx -e DOCUMENT_AI_LOCATION=us \
  -e DOCUMENT_AI_PROCESSOR_ID=caebc07944066c21 \
  -e GOOGLE_APPLICATION_CREDENTIALS=/app/document-ai-key.json \
  socioplus-ocr:fix-ocr
curl -s http://34.56.126.3:8000/health
curl -s -F "file=@$HOME/workspace/user/files/48830_2_uxiq.jpg" \
  http://34.56.126.3:8000/ocr-parse | python3 -c "import json,sys; d=json.load(sys.stdin); print(d['ticket']['cuadra'], d['ticket']['estado_cuadre'])"
# Opcional: dejar :latest apuntando a lo nuevo
sudo docker tag socioplus-ocr:fix-ocr socioplus-ocr:latest
```

## Paso 5 — Limpieza

```bash
sudo docker stop socioplus-ocr-canary && sudo docker rm socioplus-ocr-canary
gcloud compute firewall-rules delete socioplus-ocr-8001 --project=socioplus-mx --quiet
rm -rf ~/ocr-service-new
```

## Rollback (en cualquier momento, si el 8000 nuevo falla)

```bash
# 1. Detener y eliminar el canario (si sigue corriendo)
sudo docker stop socioplus-ocr-canary && sudo docker rm socioplus-ocr-canary
# 2. Volver el 8000 a la imagen previa (etiquetada en el Paso 0)
sudo docker stop socioplus-ocr && sudo docker rm socioplus-ocr
sudo docker run -d --name socioplus-ocr --restart unless-stopped \
  -p 8000:8000 \
  -v /home/socioplusmx/document-ai-key.json:/app/document-ai-key.json:ro \
  -e DOCUMENT_AI_PROJECT_ID=socioplus-mx -e DOCUMENT_AI_LOCATION=us \
  -e DOCUMENT_AI_PROCESSOR_ID=caebc07944066c21 \
  -e GOOGLE_APPLICATION_CREDENTIALS=/app/document-ai-key.json \
  socioplus-ocr:prev-ffbfcb0
curl -s http://34.56.126.3:8000/health
# 3. Cerrar el puerto del canario (si se abrió)
gcloud compute firewall-rules delete socioplus-ocr-8001 --project=socioplus-mx --quiet
# 4. (Opcional) volver a apuntar :latest a lo previo
sudo docker tag socioplus-ocr:prev-ffbfcb0 socioplus-ocr:latest
```

Comando de reversa completo (copiar y pegar en Cloud Shell, proyecto `socioplus-mx`):

```bash
sudo docker stop socioplus-ocr-canary 2>/dev/null; sudo docker rm socioplus-ocr-canary 2>/dev/null; sudo docker stop socioplus-ocr; sudo docker rm socioplus-ocr; sudo docker run -d --name socioplus-ocr --restart unless-stopped -p 8000:8000 -v /home/socioplusmx/document-ai-key.json:/app/document-ai-key.json:ro -e DOCUMENT_AI_PROJECT_ID=socioplus-mx -e DOCUMENT_AI_LOCATION=us -e DOCUMENT_AI_PROCESSOR_ID=caebc07944066c21 -e GOOGLE_APPLICATION_CREDENTIALS=/app/document-ai-key.json socioplus-ocr:prev-ffbfcb0; curl -s http://34.56.126.3:8000/health; gcloud compute firewall-rules delete socioplus-ocr-8001 --project=socioplus-mx --quiet
```

La imagen `prev-ffbfcb0` corresponde al código pre-fix (equivalente a `ffbfcb0` local, tag local `pre-ocr-fix`). ID `ad4bf2607b26`, existencia confirmada con `docker images` el 9 dic 2026 antes de cualquier cambio en el 8000.

Si el directorio `~/ocr-service` se sobrescribió con el código nuevo, restaurarlo
desde el repo: `cd ~/socioplus && git checkout main -- ocr-service` (o re-hacer el
`scp` desde el estado de `main`). La imagen `prev-ffbfcb0` ya lleva el código viejo
dentro, así que el rollback del contenedor funciona aunque el directorio esté
cambiado; restaurar el directorio solo importa para el siguiente build.

## Preguntas a verificar en la VM antes del paso 4 (no documentadas en el repo)

1. **Config de nginx — RESUELTO 9 dic 2026 (solo lectura en la VM)**: el frontend llama al OCR **vía nginx, no directo al :8000**. `/etc/nginx/sites-enabled/socioplus` tiene 3 bloques: (1) `listen 80; server_name 34.56.126.3;` con `location /api/ → 127.0.0.1:4000/api/` y `location = /ocr-parse, /parse, /ocr, /health → 127.0.0.1:8000`; (2) `server_name 34.56.126.3.sslip.io; listen 443 ssl;` con las mismas locations (certificados Let's Encrypt en `/etc/letsencrypt/live/34.56.126.3.sslip.io/`); (3) redirección http→https para sslip.io. Por eso el canary en 8001 no recibe tráfico del frontend hasta que se cambie nginx (cambio que NO se hizo). El build del frontend se hizo con `VITE_OCR_SERVICE_URL=http://34.56.126.3:8000`, pero la llamada real va por nginx. **Propuesta para probar el canary por HTTPS (texto solamente, NO aplicada)**: añadir en ambos bloques server una location paralela que apunte al 8001, sin tocar las existentes:
   ```nginx
   # Canary OCR (temporal, solo pruebas): mismo proxy que /ocr-parse pero al 8001
   location = /ocr-parse-canary {
       proxy_pass http://127.0.0.1:8001;
       proxy_set_header Host $host;
       proxy_set_header X-Real-IP $remote_addr;
       proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
       proxy_set_header X-Forwarded-Proto $scheme;
   }
   ```
   Con eso el frontend puede llamar a `/ocr-parse-canary` en pruebas sin tocar el `/ocr-parse` de producción.
2. **Service worker**: no afecta a este despliegue (no hay cambio de frontend).
3. **RAM**: si `free -m` muestra poca memoria libre antes de construir, parar
   primero el contenedor viejo NO es opción (dejaría el servicio caído); mejor
   construir con el viejo corriendo y vigilar `docker stats`.

## Resultado del canary (9 dic 2026) — VEREDICTO: canary sano, listo para el paso 3

### Hipótesis confirmada: (c) desajuste del nombre del archivo
- Producción monta `/home/socioplusmx/document-ai-key.json → /app/document-ai-key.json` (verificado con `docker inspect socioplus-ocr`, 9 dic). El `.env` (`~/ocr-service/.env`) apunta a `/app/document-ai-key.json` y coincide con el env efectivo de producción — la hipótesis (a) quedó descartada.
- El primer arranque del canary usó el mount del runbook (`~/documentai-sa.json → /app/documentai-sa.json`), que NO existe en el host: Docker creó un directorio vacío y dentro del contenedor no existía `/app/document-ai-key.json`. Por eso `/ocr-parse` devolvía 503 ("Document AI no configurado: GOOGLE_APPLICATION_CREDENTIALS apunta a un archivo que no existe: /app/document-ai-key.json") en las 3 fotos. La (b) describe el mecanismo, la causa raíz es la (c).
- Corrección: se eliminó solo el canary (`docker rm -f socioplus-ocr-canary`) y se recreó con el comando corregido del Paso 2 (mismos mounts y variables efectivas que producción; solo cambian nombre, puerto e imagen). Nuevo contenedor `2e5102d2b8d2`. Producción no se detuvo, reinició ni reconfiguró (Up 5 días). `.env` sin editar. Verificación: `/health` 8001 y 8000 OK, logs del canary sin errores de credenciales, POST vacío a `/ocr-parse` en 8001 ya devuelve 422 (no 503).
- Incidencia menor: el primer etiquetado se tecleó `sociplus-ocr:prev-ffbfcb0` (sin una o); se eliminó solo la etiqueta, sin borrar la imagen.

### Tabla comparativa 8001 vs 8000 (mediciones reales, fotos T2/T3/T5, 9 dic 13:48–13:50 CST)
JSON guardados en `ocr-service/test-canary-2026-12-09/` (`8001-*.json`, `8000-round2-*.json`, `8001-warm-*.json`, `8001-grande-*.json`).

| | T2 (27 dic 2025) | T3 (4 abr 2026) | T5 (4 abr 2026) |
|---|---|---|---|
| Artículos | 7/7 ambos | 14/14 ambos | 4/4 ambos |
| Precios correctos (vs impreso) | 6/7 ambos (COPPER & OAK $600.25 vs $500.25) | 14/14 ambos | 3/4 ambos (JUEGO DE CAMA MAT $11,185.65) |
| Descripciones arregladas vs 8000 | 5 (PANTALON, BUFFALO, COOFER & OAK, COPPER & DAK, BLUSA) | 4 (KS ×2, MOLIDA DE WA, ENSALADA PAL) | 3 (WELSPUN ×2, JUEGO DE CAMA MAT) |
| Descuento | 8001: 60.75 (reparado, flag) \| 8000: 60075.0 | 61.56 ambos | 56.42 ambos |
| Total | 8001: 2643.00 (reparado, flag) \| 8000: 2615.0 | 2680.60 ambos | 2456.00 ambos |
| Cupones | 8001: 4/4 \| 8000: 3/4 | — | — |
| Diferencia | 8001: +100.00 \| 8000: +498.96 | 0.00 ambos | +10000.02 ambos |
| Cuadra | false ambos | true ambos | false ambos |
| estado_cuadre | 8001: revisar_lectura \| 8000: (no existe) | 8001: cuadra \| 8000: (no existe) | 8001: revisar_lectura \| 8000: (no existe) |
| Correcciones | 8001: descuento + total, con motivo y testigo Pagos 2643.0 | 8001: [] | 8001: [] |
| Sugerencia | — | — | JUEGO DE CAMA MAT: sugerencia_importe 1185.63, revisar=true (8000: revisar=false, sin sugerencia) |
| Cashback | 8001: provisional=true, base 2278.46 excluida, cashback 0.0 \| 8000: cashback 64.05 sin aviso, con números malos | 52.29 ambos, provisional=false | 8001 y 8000: 42.34, provisional=false (ver nota) |
| Tiempos (HTTP 200) | 8001: 35.0 s (frío), 6.0 s (caliente) \| 8000: 2.2 s | 8001: 22.2 s, 43.1 s, 5.2 s \| 8000: 1.4 s, 9.4 s | 8001: 7.4 s, 6.2 s \| 8000: 1.6 s |

- **Todo coincide con lo que predecían los 62 tests locales.** Ningún resultado del 8001 es peor que el del 8000 en contenido. Las 2 corridas del 8001 (fría y caliente) dan el mismo ticket, salvo una confianza (CALCETAS 0.9267 vs 0.927): el parser es determinista y Document AI es estable entre corridas.
- **Tiempos**: la latencia la domina Document AI y varía mucho corrida a corrida (el mismo T3 en 8001: 22.2 s, 43.1 s y 5.2 s; en 8000: 1.4 s y 9.4 s — el 8000 también fue más lento que el 8001 en la última sonda). No es el código nuevo (el parseo local son operaciones de texto de milisegundos) ni el contenedor (45.61 MiB). El primer llamado en frío del canary fue lento (35.0 s, import perezoso de la librería + cliente Document AI). Todas las llamadas quedaron dentro del abort del frontend (90 s).
- **Nota para el paso 3 (backend)**: T5 queda `provisional=false` en el payload del OCR (base $2,117.23 contada, cashback $42.34) aunque `estado_cuadre=revisar_lectura` y la diferencia sea +$10,000.02. La regla C5b del parser solo marca provisional por correcciones sin confirmar o `validacion_cruzada.ok=false`; T5 no tiene ninguna de las dos. El backend del paso 3 debe tratar `estado_cuadre=revisar_lectura` / `ticket_no_cuadra_solo` (y artículos en `revisar`) como provisional, como ya se definió.
- **Foto grande**: T3 escalada a 4.79 MB (2534×4505, JPEG calidad 100, mismo contenido) → HTTP 200 en 9.79 s, resultado idéntico a la foto de 0.5 MB (14/14, cuadra=true). No choca con el límite de 10 MB.
- **Timeout largo**: el 503 de credenciales es instantáneo en código (`os.path.isfile`, sin red); el reintento que tardó 104 s fue transporte/arranque, no el timeout de Document AI. El llamado real a Document AI tiene `timeout=120` (`app.py:282`) y el frontend aborta a los 90 s (`Tickets.jsx`, `AbortController`). Si Document AI falla de verdad, el usuario puede esperar hasta 90 s (lo que aborte el frontend) sin mensaje claro. Conviene valorar un timeout de backend más corto (p. ej. 60 s) con mensaje claro; no implementado.
- **HEIC**: el frontend NO convierte nada: `Tickets.jsx` usa `<input type="file" accept="image/*">` y manda el archivo tal cual en `FormData` (`ocrParse`, sin canvas ni toBlob). El backend solo acepta jpeg/jpg/png/webp (con detección por bytes mágicos) y devuelve 415 para HEIC. En iOS Safari el selector de fotos normalmente transcodifica HEIC→JPEG al subir, así que la mayoría no choca; pero si el archivo llega como HEIC crudo (app Archivos, "mantener originales", otros navegadores), el backend devuelve 415 y el frontend lo trata como fallo genérico (`ocrParse` devuelve null). Solución propuesta (sin implementar): convertir a JPEG en el cliente antes de subir (canvas → toBlob) — mejor UX y el backend no cambia; alternativa: aceptar HEIC en `app.py` con conversión en servidor (pillow-heif).
- **Firewall**: regla `socioplus-ocr-8001` creada para las pruebas; cerrarla al terminar la ronda: `gcloud compute firewall-rules delete socioplus-ocr-8001 --project=socioplus-mx --quiet`. Recrearla: ver Paso 3.
- **Foto `philips_precio_tapado.jpg`**: sigue solo en local (`ocr-service/test-real-ticket-1/`); el conector de GitHub rechaza binarios. Subirla solo por la web de GitHub a la rama `fix/ocr-reporte-5-tickets`, no insistir con el conector.

