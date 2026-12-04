# -*- coding: utf-8 -*-
"""
app.py — Servicio HTTP del procesador OCR de SocioPlus.

Envuelve ocr_processor.py (no cambia su lógica) para que el frontend
pueda mandarle el texto que Tesseract.js leyó del ticket y recibir el
ticket estructurado + el payload del dashboard.

Endpoints:
  GET  /health  -> {"ok": true, "service": "socioplus-ocr"}
  POST /parse   -> {"ticket": {...}, "payload": {...}}
  POST /ocr     -> {"text": "...", "words": [...], "pages": N}

El body de /parse es {"ocr_text": "...", "historial": [...]} donde
"historial" (opcional) son tickets ya procesados, en la misma forma
que devuelve procesar_ticket, para los acumulados de membresía.

POST /ocr recibe una imagen (multipart/form-data, campo "file",
jpg/png/webp, máx 10 MB) y la lee con Google Document AI, procesador
Enterprise Document OCR. Devuelve el texto completo y cada palabra con
su confianza y su caja normalizada (0-1). La imagen se procesa en
memoria y se descarta; nunca se guarda en disco. Sin autenticación,
igual que /parse.

Configuración de /ocr, SOLO por variables de entorno:
  GOOGLE_APPLICATION_CREDENTIALS  ruta al JSON de la cuenta de servicio
  DOCUMENT_AI_PROJECT_ID          proyecto de Google Cloud
  DOCUMENT_AI_LOCATION            p. ej. "us"
  DOCUMENT_AI_PROCESSOR_ID        id del procesador Enterprise Document OCR

Sin esa configuración /ocr responde 503 con un mensaje claro; /health
y /parse siguen funcionando.

Uso local:
    pip install -r requirements.txt
    uvicorn app:app --host 0.0.0.0 --port 8000
"""

import os
from typing import Any

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from ocr_processor import construir_payload, procesar_ticket

app = FastAPI(title="SocioPlus OCR", version="1.1.0")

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


class OcrWord(BaseModel):
    text: str
    confidence: float = Field(ge=0.0, le=1.0)
    bbox: dict[str, float] = Field(
        description="Caja normalizada 0-1: x_min, y_min, x_max, y_max"
    )


class OcrResponse(BaseModel):
    text: str
    words: list[OcrWord]
    pages: int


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


# --- POST /ocr: Google Document AI (Enterprise Document OCR) ---

MAX_IMAGE_BYTES = 10 * 1024 * 1024  # 10 MB

ALLOWED_MIME_TYPES = {
    "image/jpeg",
    "image/jpg",  # no estándar, pero algunos clientes lo mandan
    "image/png",
    "image/webp",
}

# Detección por bytes mágicos, por si el cliente no manda content-type.
_MAGIC_TYPES = (
    (b"\xff\xd8\xff", "image/jpeg"),
    (b"\x89PNG\r\n\x1a\n", "image/png"),
    (b"RIFF", "image/webp"),  # se confirma con "WEBP" en el byte 8
)


def _sniff_mime_type(content: bytes) -> str | None:
    for magic, mime in _MAGIC_TYPES:
        if content.startswith(magic):
            if mime == "image/webp" and content[8:12] != b"WEBP":
                return None
            return mime
    return None


def _documentai_config() -> tuple[str, str, str]:
    """Devuelve (project_id, location, processor_id) o None si falta algo.

    GOOGLE_APPLICATION_CREDENTIALS debe apuntar a un JSON de cuenta de
    servicio que exista: es la única forma de credenciales que acepta
    este servicio (nunca se lee un archivo del repo).
    """
    missing: list[str] = []
    project_id = os.environ.get("DOCUMENT_AI_PROJECT_ID", "").strip()
    location = os.environ.get("DOCUMENT_AI_LOCATION", "").strip()
    processor_id = os.environ.get("DOCUMENT_AI_PROCESSOR_ID", "").strip()
    credentials = os.environ.get("GOOGLE_APPLICATION_CREDENTIALS", "").strip()
    if not project_id:
        missing.append("DOCUMENT_AI_PROJECT_ID")
    if not location:
        missing.append("DOCUMENT_AI_LOCATION")
    if not processor_id:
        missing.append("DOCUMENT_AI_PROCESSOR_ID")
    if not credentials:
        missing.append("GOOGLE_APPLICATION_CREDENTIALS")
    elif not os.path.isfile(credentials):
        raise HTTPException(
            status_code=503,
            detail=(
                "Document AI no configurado: GOOGLE_APPLICATION_CREDENTIALS "
                f"apunta a un archivo que no existe: {credentials}"
            ),
        )
    if missing:
        raise HTTPException(
            status_code=503,
            detail=(
                "Document AI no configurado: faltan las variables de entorno "
                + ", ".join(missing)
                + ". Configura DOCUMENT_AI_PROJECT_ID, "
                "DOCUMENT_AI_LOCATION, DOCUMENT_AI_PROCESSOR_ID y "
                "GOOGLE_APPLICATION_CREDENTIALS (ruta al JSON de la cuenta "
                "de servicio). Ver ocr-service/DEPLOY.md."
            ),
        )
    return project_id, location, processor_id


def _words_from_document(document) -> list[OcrWord]:
    """Extrae las palabras con confianza y caja normalizada (0-1)."""
    full_text = document.text or ""
    words: list[OcrWord] = []
    for page in document.pages:
        for token in page.tokens:
            segments = token.layout.text_anchor.text_segments
            text = "".join(
                full_text[int(s.start_index) : int(s.end_index)] for s in segments
            ).strip()
            if not text:
                continue
            vertices = token.layout.bounding_poly.normalized_vertices
            if vertices:
                xs = [float(v.x) for v in vertices]
                ys = [float(v.y) for v in vertices]
                bbox = {
                    "x_min": min(xs),
                    "y_min": min(ys),
                    "x_max": max(xs),
                    "y_max": max(ys),
                }
            else:
                bbox = {"x_min": 0.0, "y_min": 0.0, "x_max": 0.0, "y_max": 0.0}
            words.append(
                OcrWord(
                    text=text,
                    # Redondeo a 4 decimales: los float32 del proto
                    # salen como 0.9800000190734863 si no se redondean.
                    confidence=round(float(token.layout.confidence or 0.0), 4),
                    bbox={k: round(v, 4) for k, v in bbox.items()},
                )
            )
    return words


@app.post("/ocr", response_model=OcrResponse)
async def ocr(file: UploadFile = File(..., description="Imagen jpg/png/webp, máx 10 MB")):
    # 1. Tipo de archivo (por content-type, con detección por bytes mágicos).
    mime_type = (file.content_type or "").lower().strip()
    content = await file.read(MAX_IMAGE_BYTES + 1)
    if mime_type not in ALLOWED_MIME_TYPES:
        sniffed = _sniff_mime_type(content)
        if sniffed in ALLOWED_MIME_TYPES:
            mime_type = sniffed
        else:
            raise HTTPException(
                status_code=415,
                detail=(
                    "Tipo de imagen no admitido. Sube jpg, png o webp "
                    f"(recibido: {file.content_type or 'sin content-type'})."
                ),
            )
    # 2. Tamaño máximo, en memoria (la imagen nunca se escribe a disco).
    if len(content) > MAX_IMAGE_BYTES:
        raise HTTPException(
            status_code=413,
            detail="La imagen supera el máximo de 10 MB.",
        )
    if not content:
        raise HTTPException(status_code=400, detail="El archivo está vacío.")
    # 3. Configuración (503 claro si falta; /health y /parse no dependen de esto).
    project_id, location, processor_id = _documentai_config()
    # Import perezoso: sin la librería el módulo importa igual y solo /ocr
    # responde 503; el resto del servicio sigue funcionando.
    try:
        from google.cloud import documentai
    except ImportError:
        raise HTTPException(
            status_code=503,
            detail=(
                "Document AI no disponible: la librería "
                "google-cloud-documentai no está instalada en el servidor."
            ),
        )
    # 4. Llamada a Document AI (Enterprise Document OCR).
    try:
        client = documentai.DocumentProcessorServiceClient()
        name = client.processor_path(project_id, location, processor_id)
        raw_document = documentai.RawDocument(content=content, mime_type=mime_type)
        request = documentai.ProcessRequest(name=name, raw_document=raw_document)
        result = client.process_document(request=request, timeout=120)
    except Exception as exc:  # noqa: BLE001 - el detalle va al cliente como 502
        raise HTTPException(
            status_code=502,
            detail=f"Document AI devolvió un error: {exc}",
        )
    document = result.document
    return OcrResponse(
        text=document.text or "",
        words=_words_from_document(document),
        pages=len(document.pages),
    )
