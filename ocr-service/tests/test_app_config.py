# -*- coding: utf-8 -*-
"""Pruebas de configuración de app.py — el timeout de Document AI.

DOCUMENT_AI_TIMEOUT_SECONDS se lee del entorno (PASO 3, 9 dic 2026:
antes era una constante fija de 60 s y la prueba del 504 con
`-e DOCUMENT_AI_TIMEOUT_SECONDS=1` no tenía efecto). El valor por
omisión es 60.

app.py importa fastapi/pydantic, que no están instalados en el
sandbox (solo en la VM); para probar la lectura del entorno sin el
stack web se instalan stubs mínimos en sys.modules antes de importar
app. Los stubs solo cubren lo que app.py usa al importarse (definir
la app, las rutas y los modelos); no prueban el comportamiento HTTP.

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


class TestTimeoutDocumentAI(unittest.TestCase):
    def setUp(self):
        self._env_original = os.environ.get("DOCUMENT_AI_TIMEOUT_SECONDS")

    def tearDown(self):
        if self._env_original is None:
            os.environ.pop("DOCUMENT_AI_TIMEOUT_SECONDS", None)
        else:
            os.environ["DOCUMENT_AI_TIMEOUT_SECONDS"] = self._env_original
        importlib.reload(app)

    def _recargar(self):
        importlib.reload(app)
        return app.DOCUMENT_AI_TIMEOUT_SECONDS

    def test_por_omision_es_60(self):
        os.environ.pop("DOCUMENT_AI_TIMEOUT_SECONDS", None)
        self.assertEqual(self._recargar(), 60)

    def test_se_lee_del_entorno(self):
        os.environ["DOCUMENT_AI_TIMEOUT_SECONDS"] = "1"
        self.assertEqual(self._recargar(), 1)
        os.environ["DOCUMENT_AI_TIMEOUT_SECONDS"] = "7"
        self.assertEqual(self._recargar(), 7)


def tearDownModule():
    for nombre in ("app", "pydantic", "fastapi.middleware.cors",
                   "fastapi.middleware", "fastapi"):
        sys.modules.pop(nombre, None)


if __name__ == "__main__":
    unittest.main()
