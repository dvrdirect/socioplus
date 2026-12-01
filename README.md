# Plataforma Costco México — PWA

PWA para socios de Costco México: controla gastos, visualiza beneficios y mide en
tiempo real el retorno de inversión (ROI) de la membresía anual, con simulador
del 2% Ejecutivo y lectura de tickets por foto, PDF o XML (CFDI).

Proyecto final de licenciatura. Modelo solopreneur, RESICO 2027.

## Stack

- **Frontend:** React + Vite + vite-plugin-pwa, Tesseract.js (OCR en el navegador)
- **Backend:** Node + Express en Docker, MongoDB Atlas
- **Auth:** Google y Facebook primero; correo + MFA (TOTP) como última opción
- **Hosting:** Google Cloud, proyecto y VM nuevos (sin mezclar con YareLoto);
  pruebas en GitHub Pages; dominio propio en producción
- **Pagos:** Stripe o Mercado Pago por webhooks (pendiente elegir)

Decisiones completas en [`decisiones.md`](decisiones.md).
Propuesta de marca y costos en [`marca-y-costos.md`](marca-y-costos.md).

## Estructura

```
frontend/   React + Vite (PWA)
backend/    Express + Mongoose (API REST + webhooks)
```

## Arranque rápido

```bash
# Frontend
cd frontend && npm install && npm run dev   # http://localhost:5173

# Backend (copia backend/.env.example a backend/.env y llena los valores)
cd backend && npm install && npm run dev    # http://localhost:4000
```

## Notas

- Sin relación con Costco: no hay API ni convenio. El usuario sube sus propios
  tickets. No usar el logo de Costco ni presentarse como app oficial.
- El OCR pesado corre en el navegador del usuario (costo de servidor $0 para
  usuarios gratuitos). La API de visión solo se usa para tickets difíciles
  de suscriptores de pago.
- El XML del CFDI se lee directo, sin OCR: es la vía más exacta.

## Pendientes

- Nombre de marca, dominio propio y Gmail dedicado del proyecto.
- App en Facebook Developers; credenciales OAuth de Google en el proyecto nuevo.
- Proveedor de pagos, servicio de correo y límites del plan gratis.
