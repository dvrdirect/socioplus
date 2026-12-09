# -*- coding: utf-8 -*-
"""Pruebas del llamado a Document AI en app.py — reintentos y 504.

El cliente GAPIC reintenta por omisión el DeadlineExceeded, así que
el timeout de DOCUMENT_AI_TIMEOUT_SECONDS nunca llegaba al handler:
con timeout=0 la llamada se quedó sin respuesta 30 s y 302 s, y con
timeout=1 y foto grande 60 s, sin devolver el 504 en ningún intento
(9 dic 2026, canary). El arreglo es pasar retry=None a
process_document, para que el primer DeadlineExceeded llegue al
except y salga el 504 rápido con el mensaje dinámico.

Estas pruebas usan un cliente falso de Document AI (la librería no
está instalada en el sandbox) y comprueban: (1) que process_document
recibe retry=None y el timeout del entorno, (2) que un
DeadlineExceeded se convierte en HTTP 504 con "más de N s", y
(3) que otro error se convierte en HTTP 502.

Ejecutar:  python3 -m unittest discover -s tests -v
           (desde ocr-service/)
"""

import importlib
import os
import sys
import types
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


def _instalar_stubs():
    """Stubs de fastapi/pydantic para importar app.py sin el stack web."""
    if "fastapi" in sys.modules and "pydantic" in sys.modules:
        return

    class _HTTPException(Exception):
        def __init__(self, status_code=None, detail=None):
            super().__init__(detail)
            self.status_code = status_code
            self.detail = detail

    class _FastAPI:
        def __init__(self, *args, **kwargs):
            pass

        def add_middleware(self, *args, **kwargs):
            pass

        def _decorator(self, *args, **kwargs):
            def wrap(fn):
                return fn
            return wrap

        get = _decorator
        post = _decorator

    def _file(*args, **kwargs):
        return None

    fastapi = types.ModuleType("fastapi")
    fastapi.FastAPI = _FastAPI
    fastapi.File = _file
    fastapi.HTTPException = _HTTPException
    fastapi.UploadFile = type("UploadFile", (), {})
    sys.modules["fastapi"] = fastapi

    middleware = types.ModuleType("fastapi.middleware")
    cors = types.ModuleType("fastapi.middleware.cors")
    cors.CORSMiddleware = type("CORSMiddleware", (), {})
    middleware.cors = cors
    sys.modules["fastapi.middleware"] = middleware
    sys.modules["fastapi.middleware.cors"] = cors

    def _field(default=None, default_factory=None, **kwargs):
        if default_factory is not None:
            return default_factory()
        return default

    class _BaseModel:
        def __init__(self, **kwargs):
            for key, value in kwargs.items():
                setattr(self, key, value)

    pydantic = types.ModuleType("pydantic")
    pydantic.BaseModel = _BaseModel
    pydantic.Field = _field
    sys.modules["pydantic"] = pydantic


_instalar_stubs()

import app  # noqa: E402


class _DeadlineExceeded(Exception):
    """Sustituto de google.api_core.exceptions.DeadlineExceeded."""


class _ClienteFalso:
    """Cliente falso de Document AI: registra los kwargs y actúa
    según el comportamiento que se le programe."""

    def __init__(self, comportamiento):
        self.comportamiento = comportamiento
        self.llamadas = []

    def processor_path(self, project_id, location, processor_id):
        return f"projects/{project_id}/locations/{location}/processors/{processor_id}"

    def process_document(self, **kwargs):
        self.llamadas.append(kwargs)
        if isinstance(self.comportamiento, BaseException):
            raise self.comportamiento
        return self.comportamiento


class _DocumentoFalso:
    def __init__(self, texto=""):
        self.text = texto


def _instalar_falso_documentai(cliente):
    """Instala google.cloud.documentai y google.api_core.exceptions
    falsos en sys.modules; devuelve los nombres instalados."""
    google = types.ModuleType("google")
    cloud = types.ModuleType("google.cloud")
    documentai = types.ModuleType("google.cloud.documentai")

    class _RawDocument:
        def __init__(self, content=None, mime_type=None):
            self.content = content
            self.mime_type = mime_type

    class _ProcessRequest:
        def __init__(self, name=None, raw_document=None):
            self.name = name
            self.raw_document = raw_document

    documentai.DocumentProcessorServiceClient = lambda: cliente
    documentai.RawDocument = _RawDocument
    documentai.ProcessRequest = _ProcessRequest

    api_core = types.ModuleType("google.api_core")
    exceptions = types.ModuleType("google.api_core.exceptions")
    exceptions.DeadlineExceeded = _DeadlineExceeded

    google.cloud = cloud
    google.api_core = api_core
    cloud.documentai = documentai
    api_core.exceptions = exceptions

    nombres = ["google", "google.cloud", "google.cloud.documentai",
               "google.api_core", "google.api_core.exceptions"]
    for nombre, modulo in zip(nombres, [google, cloud, documentai,
                                        api_core, exceptions]):
        sys.modules[nombre] = modulo
    return nombres


class TestDocumentAIRetry(unittest.TestCase):
    def setUp(self):
        self._env = {}
        for clave in ("DOCUMENT_AI_PROJECT_ID", "DOCUMENT_AI_LOCATION",
                      "DOCUMENT_AI_PROCESSOR_ID",
                      "GOOGLE_APPLICATION_CREDENTIALS"):
            self._env[clave] = os.environ.get(clave)
        os.environ["DOCUMENT_AI_PROJECT_ID"] = "socioplus-mx"
        os.environ["DOCUMENT_AI_LOCATION"] = "us"
        os.environ["DOCUMENT_AI_PROCESSOR_ID"] = "caebc07944066c21"
        # _documentai_config solo exige que el archivo exista.
        os.environ["GOOGLE_APPLICATION_CREDENTIALS"] = __file__
        # test_app_config.py (que corre antes en discover) saca "app"
        # de sys.modules en su tearDownModule; reinstalar stubs y
        # reimportar si hace falta. El timeout se fija directo en el
        # atributo del módulo (la lectura del entorno ya la cubre
        # test_app_config.py); no hace falta recargar.
        _instalar_stubs()
        global app
        if "app" not in sys.modules:
            import app as _app_nuevo
            app = _app_nuevo
        self._timeout_original = app.DOCUMENT_AI_TIMEOUT_SECONDS
        app.DOCUMENT_AI_TIMEOUT_SECONDS = 7
        self._nombres_falsos = []

    def tearDown(self):
        for nombre in self._nombres_falsos:
            sys.modules.pop(nombre, None)
        for clave, valor in self._env.items():
            if valor is None:
                os.environ.pop(clave, None)
            else:
                os.environ[clave] = valor
        app.DOCUMENT_AI_TIMEOUT_SECONDS = self._timeout_original

    def _llamar(self, cliente):
        self._nombres_falsos = _instalar_falso_documentai(cliente)
        return app._documentai_document(b"fake-jpeg", "image/jpeg")

    def test_process_document_recibe_retry_none_y_timeout(self):
        cliente = _ClienteFalso(comportamiento=type(
            "Resultado", (), {"document": _DocumentoFalso("hola")})())
        documento = self._llamar(cliente)
        self.assertEqual(documento.text, "hola")
        self.assertEqual(len(cliente.llamadas), 1)
        llamada = cliente.llamadas[0]
        self.assertIsNone(llamada.get("retry"),
                          "process_document debe llevar retry=None")
        self.assertEqual(llamada.get("timeout"), 7)

    def test_deadline_exceeded_da_504_con_mensaje_dinamico(self):
        cliente = _ClienteFalso(
            comportamiento=_DeadlineExceeded("Deadline Exceeded"))
        with self.assertRaises(app.HTTPException) as ctx:
            self._llamar(cliente)
        error = ctx.exception
        self.assertEqual(error.status_code, 504)
        self.assertIn("más de 7 s", error.detail)

    def test_otro_error_da_502(self):
        cliente = _ClienteFalso(comportamiento=RuntimeError("boom"))
        with self.assertRaises(app.HTTPException) as ctx:
            self._llamar(cliente)
        error = ctx.exception
        self.assertEqual(error.status_code, 502)
        self.assertIn("Document AI devolvió un error", error.detail)


def tearDownModule():
    for nombre in ("app", "pydantic", "fastapi.middleware.cors",
                   "fastapi.middleware", "fastapi"):
        sys.modules.pop(nombre, None)


if __name__ == "__main__":
    unittest.main()
