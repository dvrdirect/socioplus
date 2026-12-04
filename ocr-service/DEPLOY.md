# Despliegue del servicio OCR en socioplus-vm

Servicio: FastAPI que envuelve `ocr_processor.py` (ver `app.py`).
VM: `socioplus-vm` (Debian 12, e2-micro, us-central1-a), IP externa
estática **34.56.126.3**, proyecto `socioplus-mx`. Puerto del servicio: **8000**.

> **Limitación conocida (no resuelta):** el sitio de pruebas es GitHub
> Pages (HTTPS) y este servicio en la VM es HTTP. El navegador bloquea
> la llamada por contenido mixto (página HTTPS → servicio HTTP), así
> que el flujo foto → servicio NO funcionará desde
> https://dvrdirect.github.io/socioplus/ hasta que la VM tenga HTTPS.
> En local (http://localhost:5173) y con el servicio en
> http://localhost:8000 sí funciona. El modo manual de la pantalla de
> revisión sigue disponible cuando el servicio no responde.

## 1. Copiar los archivos a la VM

Desde Cloud Shell (recomendado, no pide usuario SSH):

```bash
gcloud compute scp --recurse ocr-service socioplus-vm:~/ --project=socioplus-mx --zone=us-central1-a
```

O desde tu computadora con scp (sustituye `<USUARIO_SSH>` por el usuario
que muestra el botón SSH de la consola para esta VM):

```bash
scp -r ocr-service <USUARIO_SSH>@34.56.126.3:~/
```

## 2. Instalar Docker en la VM

Conectado a la VM por SSH (botón SSH de la consola o Cloud Shell):

```bash
sudo apt-get update
sudo apt-get install -y ca-certificates curl
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/debian/gpg -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/debian $(. /etc/os-release && echo "$VERSION_CODENAME") stable" | sudo tee /etc/apt/sources.list.d/docker.list > /dev/null
sudo apt-get update
sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
```

## 3. Construir y correr el contenedor

```bash
cd ~/ocr-service
sudo docker build -t socioplus-ocr .
sudo docker run -d --name socioplus-ocr --restart unless-stopped -p 8000:8000 socioplus-ocr
sudo docker logs socioplus-ocr
```

## 4. Abrir el puerto 8000 en el firewall

La VM solo tiene abiertos 80/443 (etiquetas `http-server`/`https-server`).
Crear la regla desde Cloud Shell:

```bash
gcloud compute firewall-rules create socioplus-ocr-8000 --project=socioplus-mx --allow=tcp:8000 --target-tags=http-server --description="Servicio OCR SocioPlus"
```

O en la consola: VPC network → Firewall → Create firewall rule, con
"Targets: Specified target tags", tag `http-server`, "Source IP ranges:
0.0.0.0/0", "Protocols and ports: tcp:8000".

## 5. Probar

```bash
curl http://34.56.126.3:8000/health
curl -X POST http://34.56.126.3:8000/parse -H 'Content-Type: application/json' -d '{"ocr_text": "TICKET: 881234\nFECHA: 02/12/2026\n7654321 SAMSUNG TELEVISOR 55 PULGADAS 1 11,999.00\nSUBTOTAL 11,999.00\nIVA 1,919.84\nTOTAL 13,918.84\n"}'
```

## 6. POST /ocr: Google Document AI (Enterprise Document OCR)

`POST /ocr` recibe una imagen (multipart/form-data, campo `file`,
jpg/png/webp, máx 10 MB) y la lee con Document AI. Devuelve el texto
completo y cada palabra con su confianza y su caja normalizada (0-1):

```json
{"text": "...", "words": [{"text": "...", "confidence": 0.98, "bbox": {"x_min": 0.1, "y_min": 0.1, "x_max": 0.3, "y_max": 0.2}}], "pages": 1}
```

La imagen se procesa en memoria y se descarta; nunca se guarda en
disco. Sin autenticación, igual que `/parse`. Sin configuración,
`/ocr` responde 503 con un mensaje claro y `/health` + `/parse`
siguen funcionando.

### 6.1 Habilitar la API y crear el procesador (una sola vez)

```bash
# Habilitar Document AI en el proyecto socioplus-mx
gcloud services enable documentai.googleapis.com --project=socioplus-mx
```

Crear el procesador en la consola: **Document AI → Processors →
Create Processor → tipo "Enterprise Document OCR"** (tipo
`OCR_PROCESSOR`), ubicación `us` (o la que se elija). El **Processor
ID** aparece en la página de detalles del procesador creado; ese es
el valor de `DOCUMENT_AI_PROCESSOR_ID`.

### 6.2 Cuenta de servicio (credenciales SOLO por variables de entorno)

```bash
# Crear la cuenta de servicio
gcloud iam service-accounts create socioplus-docai \
  --display-name="SocioPlus Document AI" --project=socioplus-mx

# Permiso para usar Document AI
gcloud projects add-iam-policy-binding socioplus-mx \
  --member="serviceAccount:socioplus-docai@socioplus-mx.iam.gserviceaccount.com" \
  --role="roles/documentai.apiUser"

# Crear la llave JSON (guardarla fuera del repo; nunca subirla a GitHub)
gcloud iam service-accounts keys create ~/documentai-sa.json \
  --iam-account=socioplus-docai@socioplus-mx.iam.gserviceaccount.com \
  --project=socioplus-mx

# Copiarla a la VM (si se generó en otra máquina)
gcloud compute scp ~/documentai-sa.json socioplus-vm:~/documentai-sa.json \
  --project=socioplus-mx --zone=us-central1-a
```

### 6.3 Variables de entorno y arranque del contenedor

Crear `~/ocr-service/.env` en la VM (fuera del repo, nunca en Git):

```bash
cat > ~/ocr-service/.env <<'EOF'
DOCUMENT_AI_PROJECT_ID=socioplus-mx
DOCUMENT_AI_LOCATION=us
DOCUMENT_AI_PROCESSOR_ID=<id-del-procesador>
GOOGLE_APPLICATION_CREDENTIALS=/app/documentai-sa.json
EOF
```

`GOOGLE_APPLICATION_CREDENTIALS` es la ruta **dentro del contenedor**;
el JSON se monta solo-lectura con `-v`. Correr el contenedor así:

```bash
cd ~/ocr-service
sudo docker stop socioplus-ocr && sudo docker rm socioplus-ocr
sudo docker build -t socioplus-ocr .
sudo docker run -d --name socioplus-ocr --restart unless-stopped -p 8000:8000 \
  --env-file ~/ocr-service/.env \
  -v ~/documentai-sa.json:/app/documentai-sa.json:ro \
  socioplus-ocr
```

Sin el `--env-file` y el `-v`, el contenedor arranca igual pero
`/ocr` responde 503 (el resto del servicio no se ve afectado).

### 6.4 Probar /ocr

```bash
curl -X POST http://34.56.126.3:8000/ocr -F "file=@ticket.jpg"
# Sin configuración: {"detail": "Document AI no configurado: faltan ..."} (HTTP 503)
```

## Actualizar el servicio

```bash
cd ~/ocr-service
sudo docker stop socioplus-ocr && sudo docker rm socioplus-ocr
sudo docker build -t socioplus-ocr .
# Sin Document AI configurado (solo /health y /parse):
sudo docker run -d --name socioplus-ocr --restart unless-stopped -p 8000:8000 socioplus-ocr
# Con Document AI configurado (ver sección 6.3), agregar:
#   --env-file ~/ocr-service/.env -v ~/documentai-sa.json:/app/documentai-sa.json:ro
```
