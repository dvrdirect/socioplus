# Despliegue del backend + frontend en socioplus-vm

Alcance: **solo registro/inicio de sesión con correo y contraseña**.
Auth social (Google/Facebook) desactivado hasta tener HTTPS y dominio.
Sin cambios en GitHub Pages: el sitio de pruebas se queda como está.

## Datos de la VM

- Instancia: `socioplus-vm`, proyecto `socioplus-mx`, zona `us-central1-a`
- IP externa estática: `34.56.126.3`
- SO: Debian 12. Docker ya instalado. Repo clonado en `~/socioplus` (rama `main`).
- Puertos: frontend nginx en `80`, backend en `4000`, servicio OCR en `8000`.

## 1. Archivo `.env` del backend (en la VM, nunca en el repo)

Crear `~/socioplus/backend/.env` con estos valores (sin comillas).
El `.env` NO entra en la imagen Docker (lo excluye `backend/.dockerignore`).

```bash
cat > ~/socioplus/backend/.env <<'EOF'
MONGODB_URI=mongodb+srv://<usuario>:<password>@<cluster>/<base>?retryWrites=true&w=majority
JWT_SECRET=<secreto-largo-aleatorio>
FRONTEND_URL=http://34.56.126.3
PORT=4000
EOF
```

- `MONGODB_URI`: cadena de Atlas de la base de usuarios de SocioPlus (todavía no existe; crearla en Atlas antes de desplegar).
- `JWT_SECRET`: generar con `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` (mínimo 32 caracteres aleatorios).
- `FRONTEND_URL`: debe ser exactamente `http://34.56.126.3` (origen del frontend servido por nginx, sin puerto). Es el origen que CORS permite.
- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `FACEBOOK_APP_ID`, `FACEBOOK_APP_SECRET`: **no se ponen por ahora**. Sin ellas el servidor arranca igual y solo funciona correo/contraseña (verifica los avisos en los logs).

## 2. Regla de firewall tcp:4000

Desde Cloud Shell (o la consola, Red VPC → Reglas de firewall):

```bash
gcloud compute firewall-rules create socioplus-api-4000 \
  --project=socioplus-mx \
  --direction=INGRESS --priority=1000 --network=default --action=ALLOW \
  --rules=tcp:4000 --source-ranges=0.0.0.0/0 --target-tags=http-server
```

La VM ya tiene la etiqueta `http-server` (la misma que usa la regla `socioplus-ocr-8000`).

## 3. Backend: construir imagen y correr el contenedor

```bash
cd ~/socioplus && git pull
cd ~/socioplus/backend
sudo docker build -t socioplus-api .
sudo docker run -d --name socioplus-api --restart unless-stopped \
  --env-file .env -p 4000:4000 socioplus-api
```

Verificación:

```bash
sudo docker ps                 # socioplus-api Up, 0.0.0.0:4000->4000/tcp
sudo docker logs socioplus-api  # debe mostrar los avisos de auth social desactivado y "MongoDB Atlas conectado"
curl http://34.56.126.3:4000/api/health   # {"ok":true}
```

Probar el registro (desde cualquier máquina):

```bash
curl -X POST http://34.56.126.3:4000/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"prueba@ejemplo.com","password":"x"}'
# Respuesta esperada con usuario inexistente: {"error":"Correo o contraseña incorrectos"}
```

## 4. Frontend: build para la VM y nginx en el puerto 80

El build de la VM usa base `/` (raíz), distinto del build de GitHub Pages
(base `/socioplus/`). **No subir este build a `gh-pages`.**

```bash
cd ~/socioplus/frontend
npm ci
VITE_BASE=/ VITE_API_URL=http://34.56.126.3:4000/api VITE_OCR_SERVICE_URL=http://34.56.126.3:8000 npm run build
sudo mkdir -p /var/www/socioplus
sudo rsync -a --delete dist/ /var/www/socioplus/
```

Instalar nginx y servir el build con fallback SPA (todas las rutas a `index.html`):

```bash
sudo apt update && sudo apt install -y nginx
sudo tee /etc/nginx/sites-available/socioplus <<'EOF'
server {
    listen 80;
    server_name 34.56.126.3;
    root /var/www/socioplus;
    index index.html;
    location / {
        try_files $uri $uri/ /index.html;
    }
}
EOF
sudo ln -sf /etc/nginx/sites-available/socioplus /etc/nginx/sites-enabled/socioplus
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t && sudo systemctl reload nginx
```

Verificación: abrir `http://34.56.126.3/login` en el navegador. El registro
con correo debe funcionar contra `http://34.56.126.3:4000/api`.

## 5. Actualizar después de un cambio de código

```bash
cd ~/socioplus && git pull
# Frontend (si cambió):
cd ~/socioplus/frontend
npm ci
VITE_BASE=/ VITE_API_URL=http://34.56.126.3:4000/api VITE_OCR_SERVICE_URL=http://34.56.126.3:8000 npm run build
sudo rsync -a --delete dist/ /var/www/socioplus/
# Backend (si cambió):
cd ~/socioplus/backend
sudo docker stop socioplus-api && sudo docker rm socioplus-api
sudo docker build -t socioplus-api .
sudo docker run -d --name socioplus-api --restart unless-stopped \
  --env-file .env -p 4000:4000 socioplus-api
sudo docker logs socioplus-api
```

## Comportamiento sin `MONGODB_URI` (verificado en local)

Si el `.env` no tiene `MONGODB_URI`, el contenedor **no arranca el API**:
imprime `Error: falta MONGODB_URI en el archivo .env (cadena de conexión
de MongoDB Atlas). El servidor no puede arrancar sin base de datos.` y
termina (exit 1). No es un crash raro: es una salida limpia y el mensaje
dice exactamente qué falta. Revisar con `sudo docker logs socioplus-api`.

## Notas

- Sin `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET` (ni las de Facebook), el
  servidor registra el aviso `Auth social: Google desactivado...` y sigue
  con correo/contraseña. Las rutas `/api/auth/google` y `/api/auth/facebook`
  existen pero devuelven 500 mientras no haya estrategia registrada.
- Los botones de Google/Facebook están OCULTOS en `/login` (Login.jsx,
  `SOCIAL_ENABLED = false`, decisión de Daniel 4 dic 2026) mientras el auth
  social está desactivado; para reactivarlos basta ponerlo en `true` y
  configurar las credenciales en el `.env`.
- El manifiesto PWA deriva `start_url`/`scope` de la base (`VITE_BASE` en
  `vite.config.js`): en la VM es `/panel` y `/`; en GitHub Pages sigue
  `/socioplus/panel` y `/socioplus/`.
- El build de la VM se verificó en local (sin modo demo): la URL de la API
  es `http://34.56.126.3:4000/api`, la del OCR `http://34.56.126.3:8000`,
  no queda `localhost:4000` en el bundle y el botón "Probar con datos de
  ejemplo" no aparece (el código demo se eliminó del bundle).
- La imagen Docker del backend **no se pudo construir en local** (no hay
  Docker en el entorno de trabajo); la primera construcción debe hacerse
  en la VM y confirmar que `npm ci --omit=dev` instala sin errores.
