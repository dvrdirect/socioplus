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

## Actualizar el servicio

```bash
cd ~/ocr-service
sudo docker stop socioplus-ocr && sudo docker rm socioplus-ocr
sudo docker build -t socioplus-ocr .
sudo docker run -d --name socioplus-ocr --restart unless-stopped -p 8000:8000 socioplus-ocr
```
