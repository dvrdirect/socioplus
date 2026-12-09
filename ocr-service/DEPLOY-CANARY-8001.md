# Runbook — Despliegue canario del OCR (puerto 8001 → 8000) con rollback

Rama: `fix/ocr-reporte-5-tickets` (HEAD de código a desplegar `3bf3006`, incluye C5b y PASO 2–5; el commit del runbook mismo es posterior y solo añade este archivo).
Servicio: `socioplus-ocr` (FastAPI, `ocr-service/`, contenedor Docker).
VM: `socioplus-vm` (Debian 12, e2-micro, 1 GB RAM + 1 GB swap), IP `34.56.126.3`, proyecto `socioplus-mx`, zona `us-central1-a`.

> **Acceso a la VM:** el sandbox de Muse no tiene `gcloud` y su proxy de salida bloquea SSH (puerto 22). Los comandos de esta guía se ejecutan en **Cloud Shell** (proyecto `socioplus-mx`) o por SSH directo desde una máquina con `gcloud` instalado. Las pruebas por `curl` a los puertos 8000/8001 sí se pueden hacer desde el sandbox.
> **No ejecutar sin antes hacer push de la rama a GitHub** (lo hace el agente principal, no este runbook).
> **Nada de esto toca el frontend ni el backend Node**: solo cambia el servicio Python del puerto 8000. No hace falta rebuild del frontend.

## Estado actual (antes de empezar)

- Contenedor en producción: `socioplus-ocr`, imagen `socioplus-ocr:latest`, puerto `8000`, con `--restart unless-stopped`, `--env-file ~/ocr-service/.env`, `-v ~/documentai-sa.json:/app/documentai-sa.json:ro`.
- Código en la VM: copia por `scp` en `~/ocr-service` (no es un checkout git; el repo clonado vive en `~/socioplus`, rama `main`).
- Firewall: regla `socioplus-ocr-8000` (tcp:8000, tag `http-server`).
- Commit en producción (puerto 8000): `ffbfcb0` (baseline pre-fix; etiqueta LOCAL `pre-ocr-fix` en ese commit — el conector de GitHub no empuja tags, el tag vive solo en local). Verificado por comportamiento: las respuestas frescas del :8000 el 9 dic 2026 coinciden con el parser viejo (ver reporte canary 2026-12-09). Confirmación por `docker inspect` pendiente de hacer en la VM (Cloud Shell).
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
sudo docker run -d --name socioplus-ocr-canary --restart unless-stopped \
  -p 8001:8000 --env-file ~/ocr-service/.env \
  -v ~/documentai-sa.json:/app/documentai-sa.json:ro \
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
  -p 8000:8000 --env-file ~/ocr-service/.env \
  -v ~/documentai-sa.json:/app/documentai-sa.json:ro \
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
  -p 8000:8000 --env-file ~/ocr-service/.env \
  -v ~/documentai-sa.json:/app/documentai-sa.json:ro \
  socioplus-ocr:prev-ffbfcb0
curl -s http://34.56.126.3:8000/health
# 3. Cerrar el puerto del canario (si se abrió)
gcloud compute firewall-rules delete socioplus-ocr-8001 --project=socioplus-mx --quiet
# 4. (Opcional) volver a apuntar :latest a lo previo
sudo docker tag socioplus-ocr:prev-ffbfcb0 socioplus-ocr:latest
```

Comando de reversa completo (copiar y pegar en Cloud Shell, proyecto `socioplus-mx`):

```bash
sudo docker stop socioplus-ocr-canary 2>/dev/null; sudo docker rm socioplus-ocr-canary 2>/dev/null; sudo docker stop socioplus-ocr; sudo docker rm socioplus-ocr; sudo docker run -d --name socioplus-ocr --restart unless-stopped -p 8000:8000 --env-file ~/ocr-service/.env -v ~/documentai-sa.json:/app/documentai-sa.json:ro socioplus-ocr:prev-ffbfcb0; curl -s http://34.56.126.3:8000/health; gcloud compute firewall-rules delete socioplus-ocr-8001 --project=socioplus-mx --quiet
```

La imagen `prev-ffbfcb0` corresponde al commit `ffbfcb0` (tag local `pre-ocr-fix`).

Si el directorio `~/ocr-service` se sobrescribió con el código nuevo, restaurarlo
desde el repo: `cd ~/socioplus && git checkout main -- ocr-service` (o re-hacer el
`scp` desde el estado de `main`). La imagen `prev-ffbfcb0` ya lleva el código viejo
dentro, así que el rollback del contenedor funciona aunque el directorio esté
cambiado; restaurar el directorio solo importa para el siguiente build.

## Preguntas a verificar en la VM antes del paso 4 (no documentadas en el repo)

1. **Config de nginx**: el repo no trae el `sites-available/socioplus` actual.
   Verificar en la VM: `cat /etc/nginx/sites-enabled/socioplus`. Según la memoria
   del 4 dic, nginx proxea `/ocr-parse,/parse,/ocr,/health → 8000` (para el sitio
   HTTPS `https://34.56.126.3.sslip.io/`). El `DEPLOY.md` del backend, en cambio,
   muestra un nginx que solo sirve archivos estáticos, y el build del frontend se
   hizo con `VITE_OCR_SERVICE_URL=http://34.56.126.3:8000` (el frontend llamaría
   directo al :8000, no por nginx). **Para este despliegue da igual**: el cambio
   es solo el contenedor del 8000 y la URL no cambia, así que no hace falta rebuild
   del frontend en ningún caso. Pero conviene aclararlo en la VM antes de probar
   el canario desde el navegador (por nginx, el navegador seguiría pegando al
   8000; el canario solo se prueba por `curl` directo al :8001).
2. **Service worker**: no afecta a este despliegue (no hay cambio de frontend).
3. **RAM**: si `free -m` muestra poca memoria libre antes de construir, parar
   primero el contenedor viejo NO es opción (dejaría el servicio caído); mejor
   construir con el viejo corriendo y vigilar `docker stats`.
