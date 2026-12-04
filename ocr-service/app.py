# -*- coding: utf-8 -*-
"""
app.py — Servicio HTTP del procesador OCR de SocioPlus.

Envuelve ocr_processor.py (no cambia su lógica) para que el frontend
pueda mandarle el texto que Tesseract.js leyó del ticket y recibir el
ticket estructurado + el payload del dashboard.

Endpoints:
  GET  /health  -> {"ok": true, "service": "socioplus-ocr"}
  POST /parse   -> {"ticket": {...}, "payload": {...}}

El body de /parse es {"ocr_text": "...", "historial": [...]} donde
"historial" (opcional) son tickets ya procesados, en la misma forma
que devuelve procesar_ticket, para los acumulados de membresía.

Uso local:
    pip install -r requirements.txt
    uvicorn app:app --host 0.0.0.0 --port 8000
"""

from typing import Any

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from ocr_processor import construir_payload, procesar_ticket

app = FastAPI(title="SocioPlus OCR", version="1.0.0")

# Sin autenticación: el servicio solo parsea texto, no guarda nada ni
# recibe secretos. Se permite cualquier origen porque el frontend de
# pruebas vive en GitHub Pages y la VM en otra IP.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["POST", "GET", "OPTIONS"],
    allow_headers=["*"],
)


class ParseRequest(BaseModel):
    ocr_text: str = Field(
        default="",
        description="Texto plano del OCR (Tesseract.js en el navegador)",
    )
    historial: list[dict[str, Any]] = Field(
        default_factory=list,
        description="Tickets ya procesados (salida de procesar_ticket)",
    )


@app.get("/health")
def health():
    return {"ok": True, "service": "socioplus-ocr"}


@app.post("/parse")
def parse(req: ParseRequest):
    # Solo se aceptan entradas con la forma de procesar_ticket; el resto
    # se ignora para que un historial mal formado no tumbe el parseo.
    historial = [
        h
        for h in (req.historial or [])
        if isinstance(h, dict) and isinstance(h.get("articulos"), list)
    ]
    ticket = procesar_ticket(req.ocr_text or "")
    payload = construir_payload(ticket, historial)
    return {"ticket": ticket, "payload": payload}
