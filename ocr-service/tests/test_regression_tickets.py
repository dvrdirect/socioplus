# -*- coding: utf-8 -*-
"""Pruebas de regresión — correcciones OCR del reporte del 8 dic 2026.

Fixtures: los 5 JSON de `test-tickets-2026-12-08/` (se usa
`texto_reconstruido` como entrada) + el ticket de referencia Santa Fe
10/11/2026 (`test-real-ticket-1/google_texto_reconstruido.txt`).
Verdad de referencia: §3 del reporte
`~/workspace/your_files/reporte-prueba-tickets-socioplus-2026-12-08.md`.

Las pruebas se escribieron ANTES de tocar el código (PASO 0) y deben
fallar exactamente donde el reporte dice que está el error.

Sobre las confianzas: los JSON de fixtures no traen las `lineas` de
Document AI, así que las pruebas construyen `lineas` sintéticas a
partir del texto, con confianza 0.99 por defecto y con los valores
reportados en la corrida en vivo del 8 dic 2026 para las líneas que el
reporte nombra (CORDON BLEU 0.8415, COPPER 0.8247, WELSPUN 0.837,
JUEGO DE CAMA MAT 0.8918). Sin `lineas`, la confianza es null y los
flags que dependen de ella no se pueden probar.

Ejecutar:  python3 -m unittest discover -s tests -v
           (desde ocr-service/)
"""

import json
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from ocr_processor import (  # noqa: E402
    LINEA_ARTICULO,
    PESO_RE,
    TICKET_DEMO_1,
    TICKET_DEMO_2,
    _base_elegible_ticket,
    _peso_desde_codigo,
    _separar_cantidad,
    clasificar,
    construir_payload,
    procesar_ticket,
)

BASE = os.path.dirname(os.path.abspath(__file__))
FIXTURES_DIR = os.path.join(BASE, "..", "test-tickets-2026-12-08")
REF_TXT = os.path.join(BASE, "..", "test-real-ticket-1",
                       "google_texto_reconstruido.txt")

# Confianzas por línea reportadas en la corrida en vivo (POST /ocr-parse,
# 8 dic 2026). Clave: línea tal cual aparece en `texto_reconstruido`.
CONFIANZAS = {
    "48816_0_k2j7": {"693887 CORDON BLEU 299.99 A": 0.8415},
    "48823_1_hviu": {"1897586COPPER & DAK PANTA 600.25 A": 0.8247},
    "48844_4_s9go": {"1796301WELSPUN TOALLA 203.56 A": 0.837,
                     "1995319JUEGO DE CAMA MAT 11185.65 A": 0.8918},
    "48837_3_zufr": {},
    "48830_2_uxiq": {},
}


def _cargar_texto(nombre):
    if nombre == "ref":
        with open(REF_TXT, encoding="utf-8") as f:
            return f.read()
    with open(os.path.join(FIXTURES_DIR, nombre + ".json"),
              encoding="utf-8") as f:
        return json.load(f)["texto_reconstruido"]


def _lineas_con_confianza(texto, nombre):
    confs = CONFIANZAS.get(nombre, {})
    lineas = []
    for linea in texto.splitlines():
        c = confs.get(linea.strip(), 0.99)
        lineas.append({
            "texto": linea,
            "palabras": [{"text": w, "confidence": c}
                         for w in linea.split()],
        })
    return lineas


_CACHE = {}


def ticket(nombre, con_lineas=True):
    """Ticket procesado (cacheado) para un fixture."""
    clave = (nombre, con_lineas)
    if clave not in _CACHE:
        texto = _cargar_texto(nombre)
        lineas = _lineas_con_confianza(texto, nombre) if con_lineas else None
        _CACHE[clave] = procesar_ticket(texto, lineas)
    return _CACHE[clave]


def por_codigo(t, codigo):
    return [a for a in t["articulos"] if a["codigo"] == codigo]


def por_descripcion(t, descripcion):
    return [a for a in t["articulos"] if a["descripcion"] == descripcion]


def encabezado_ok(t, fecha, ticket_id, subtotal, descuento, total, iva):
    assert t["fecha"] == fecha, t["fecha"]
    assert t["ticket_id"] == ticket_id, t["ticket_id"]
    assert t["sucursal"] == "Santa Fe", t["sucursal"]
    assert t["subtotal"] == subtotal, t["subtotal"]
    assert t["descuento"] == descuento, t["descuento"]
    assert t["total"] == total, t["total"]
    assert t["iva"] == iva, t["iva"]


class TestC1DescripcionesYCodigos(unittest.TestCase):
    """C1: el regex ya no se come las letras iniciales; códigos de 4 dígitos."""

    def test_t2_descripciones_completas(self):
        t = ticket("48823_1_hviu")
        for desc in ("PANTALON DORMIR 2P", "BUFFALO MEZCLILLA",
                     "COPPER & DAK PANTA", "BLUSA PARA DAMA"):
            self.assertEqual(len(por_descripcion(t, desc)), 1, desc)
        # "COOFER" es un error de lectura de Document AI (no del parser):
        # la descripción queda completa, con la O mal leída.
        self.assertEqual(len(por_descripcion(t, "COOFER & OAK PANTA")), 1)

    def test_t3_molida_y_ensalada_completas(self):
        t = ticket("48830_2_uxiq")
        self.assertEqual(len(por_descripcion(t, "MOLIDA DE WA")), 1)
        self.assertEqual(len(por_descripcion(t, "ENSALADA PAL")), 1)

    def test_t4_calcetines_completos(self):
        t = ticket("48837_3_zufr")
        self.assertEqual(len(por_descripcion(t, "CALCETINES P / DAMA")), 2)

    def test_t5_welspun_completo(self):
        t = ticket("48844_4_s9go")
        self.assertEqual(len(por_descripcion(t, "WELSPUN TOALLA")), 2)

    def test_t1_ks_tomate_codigo_8993(self):
        t = ticket("48816_0_k2j7")
        arts = por_descripcion(t, "KS TOMATE 8/411")
        self.assertEqual(len(arts), 1)
        self.assertEqual(arts[0]["codigo"], "8993")
        self.assertEqual(arts[0]["importe"], 183.11)

    def test_ks_pegado_no_come_descripcion(self):
        # "1454442KS PECHUGAS" -> código 1454442, descripción sin el KS.
        t1 = ticket("48816_0_k2j7")
        self.assertEqual(len(por_descripcion(t1, "PECHUGAS POLLO")), 1)
        self.assertEqual(por_codigo(t1, "1454442")[0]["descripcion"],
                         "PECHUGAS POLLO")
        # Referencia: "6262016KS PAPEL HIGIENICO" -> "PAPEL HIGIENICO".
        ref = ticket("ref")
        self.assertEqual(len(por_descripcion(ref, "PAPEL HIGIENICO")), 1)
        self.assertEqual(len(por_descripcion(ref, "TOALLITAS DESEC")), 1)
        self.assertEqual(len(por_descripcion(ref, "BLACK BOW CALZONES")), 1)

    def test_ks_separado_se_conserva_en_descripcion(self):
        # Con espacio tras el código, el "KS" ES parte de la descripción.
        t1 = ticket("48816_0_k2j7")
        self.assertEqual(len(por_descripcion(t1, "KS CALDO POLLO")), 1)
        self.assertEqual(len(por_descripcion(t1, "KSCAFE DLA CASA 1K")), 1)

    def test_no_casa_lineas_que_no_son_articulo(self):
        for linea in (
                "Total 2,643.00",
                "DEBITO 2,643.00",
                "VALE ELECTRONICO 400.00",
                "TC COSTCO 2,680.60",
                "31500903961227251902",
                "12/27/25 19:02 0315 09 0396 900223",
                "MEMBRESIA: 0000900035209469",
                "ARTICULOS: 12",
                "Sub - total 3,462.64",
                "Descuento 68.89-",
        ):
            self.assertIsNone(LINEA_ARTICULO.match(linea), linea)


class TestC2CuadreConCupones(unittest.TestCase):
    """C2: el cuadre resta los cupones; puerta de cupón tolerante."""

    def test_t2_captura_los_4_cupones(self):
        t = ticket("48823_1_hviu")
        self.assertEqual([d["importe"] for d in t["descuentos"]],
                         [-112.54, -81.82, -102.30, -102.30])

    def test_t2_diferencia_neta_de_cupones(self):
        t = ticket("48823_1_hviu")
        self.assertEqual(t["suma_articulos"], 3202.71)
        self.assertEqual(t.get("diferencia_bruta"), 498.96)
        self.assertEqual(t.get("diferencia_neta_cupones"), 100.00)
        self.assertEqual(t["diferencia_vs_subtotal"], 100.00)
        self.assertEqual(t.get("cuadre_base"), "neta_cupones")
        self.assertFalse(t["cuadra"])

    def test_t1_sin_cupones(self):
        t = ticket("48816_0_k2j7")
        self.assertEqual(t["descuentos"], [])
        self.assertEqual(t["diferencia_vs_subtotal"], 55.50)
        self.assertEqual(t.get("cuadre_base"), "sin_cupones")

    def test_referencia_sigue_bruta(self):
        # El ticket 10/11/2026 cuadra en BRUTO (el subtotal impreso NO es
        # neto de cupones ahí): la diferencia sigue siendo -1336.19.
        t = ticket("ref")
        self.assertEqual([d["importe"] for d in t["descuentos"]],
                         [-27.66, -67.31])
        self.assertEqual(t.get("diferencia_bruta"), -1336.19)
        self.assertEqual(t.get("diferencia_neta_cupones"), -1431.16)
        self.assertEqual(t["diferencia_vs_subtotal"], -1336.19)
        self.assertEqual(t.get("cuadre_base"), "bruta")
        self.assertFalse(t["cuadra"])


class TestC5ValidacionCruzada(unittest.TestCase):
    """C5: subtotal − descuento ≈ total, con testigos de Pagos y reparación
    del punto decimal perdido (siempre marcada, nunca silenciosa)."""

    def test_t2_repara_descuento_y_total(self):
        t = ticket("48823_1_hviu")
        self.assertEqual(t["descuento"], 60.75)
        self.assertEqual(t["total"], 2643.00)
        v = t.get("validacion_cruzada") or {}
        self.assertTrue(v.get("ok"))
        self.assertTrue(v.get("descuento_reparado"))
        self.assertTrue(v.get("total_reparado"))
        self.assertEqual(v.get("testigos_total"), [2643.00])
        campos = {(c["campo"], c["leido"], c["valor"])
                  for c in (t.get("correcciones") or [])}
        self.assertIn(("descuento", 60075.0, 60.75), campos)
        self.assertIn(("total", 2615.0, 2643.00), campos)

    def test_resto_de_tickets_validan_sin_reparar(self):
        for nombre in ("48816_0_k2j7", "48830_2_uxiq", "48837_3_zufr",
                       "48844_4_s9go", "ref"):
            t = ticket(nombre)
            v = t.get("validacion_cruzada") or {}
            self.assertTrue(v.get("ok"), nombre)
            self.assertFalse(v.get("descuento_reparado"), nombre)
            self.assertFalse(v.get("total_reparado"), nombre)
            self.assertEqual(t.get("correcciones"), [], nombre)

    def test_t2_base_elegible_ya_no_se_contamina(self):
        # Antes: descuento=60075 rompía la detección de estilo y la base.
        self.assertEqual(_base_elegible_ticket(ticket("48823_1_hviu")),
                         2278.46)

    def test_referencia_base_elegible_intacta(self):
        self.assertEqual(_base_elegible_ticket(ticket("ref")), 6404.83)

    def test_rechaza_descuento_sin_reparacion_posible(self):
        texto = """COSTCO
SUCURSAL 5315 SANTA FE
ARTICULO # DESCRIPCION PRECIO
1234567 PAN BLANCO 1 100.00
Sub - total 100.00
Descuento 99999-
Total 85.00
IVA 16.00 % 13.79
ARTICULOS 1
"""
        t = procesar_ticket(texto)
        # Ningún candidato (9.9999, 99.99, ...) cuadra: se conserva el
        # valor leído y el ticket queda marcado, nunca se pone en 0.
        self.assertEqual(t["descuento"], 99999.0)
        v = t.get("validacion_cruzada") or {}
        self.assertFalse(v.get("ok"))
        self.assertEqual(t.get("correcciones"), [])
        self.assertEqual(t.get("estado_cuadre"), "revisar_lectura")


class TestC6PlausibilidadPorArticulo(unittest.TestCase):
    """C6: importe > subtotal marca revisar y sugiere la reparación."""

    def test_t5_marca_juego_de_cama_y_sugiere(self):
        t = ticket("48844_4_s9go")
        art = por_descripcion(t, "JUEGO DE CAMA MAT")[0]
        self.assertEqual(art["importe"], 11185.65)
        self.assertTrue(art["revisar"])
        self.assertEqual(art.get("sugerencia_importe"), 1185.63)

    def test_ningun_otro_articulo_tiene_sugerencia(self):
        for nombre in ("48816_0_k2j7", "48823_1_hviu", "48830_2_uxiq",
                       "48837_3_zufr", "ref"):
            t = ticket(nombre)
            for a in t["articulos"]:
                self.assertIsNone(a.get("sugerencia_importe"),
                                  (nombre, a["descripcion"]))


class TestC3Peso(unittest.TestCase):
    """C3: PESO_RE acepta '/ kg'; el número tras @ es el importe, NO $/kg;
    el peso va en codigo[7:12] (EAN de peso variable)."""

    def test_peso_re_acepta_espacio(self):
        m = PESO_RE.search("1.360 kg @ 415.99 / kg MAN WT")
        self.assertIsNotNone(m)
        self.assertEqual(m.group(1), "1.360")
        m2 = PESO_RE.search("0.875 kg @ 169.16 / kg MAN WT")
        self.assertIsNotNone(m2)
        self.assertEqual(m2.group(1), "0.875")

    def test_peso_desde_codigo(self):
        self.assertEqual(_peso_desde_codigo("2683256013604"), 1.360)
        self.assertEqual(_peso_desde_codigo("2605360008758"), 0.875)
        self.assertEqual(_peso_desde_codigo("2605360008284"), 0.828)
        self.assertIsNone(_peso_desde_codigo("1234567890123"))

    def test_t3_molida_cantidad_y_precio_unitario(self):
        t = ticket("48830_2_uxiq")
        art = por_descripcion(t, "MOLIDA DE WA")[0]
        self.assertEqual(art["cantidad"], 1.36)
        self.assertAlmostEqual(art["precio_unitario"], 305.88, delta=0.02)
        self.assertEqual(art["importe"], 415.99)

    def test_t3_ensalada_cantidad_y_precio_unitario(self):
        t = ticket("48830_2_uxiq")
        art = por_descripcion(t, "ENSALADA PAL")[0]
        self.assertEqual(art["cantidad"], 0.875)
        self.assertAlmostEqual(art["precio_unitario"], 193.33, delta=0.02)
        self.assertEqual(art["importe"], 169.16)

    def test_referencia_ensalada_por_peso(self):
        t = ticket("ref")
        art = por_descripcion(t, "ENSALADA PAL")[0]
        self.assertEqual(art["cantidad"], 0.828)
        self.assertAlmostEqual(art["precio_unitario"], 193.33, delta=0.02)
        self.assertEqual(art["importe"], 160.08)

    def test_peso_por_codigo_cuando_la_linea_no_trae_numero(self):
        # La línea de peso sin número antes de "kg" activa el respaldo
        # por EAN (peso_contexto + _peso_desde_codigo).
        texto = """COSTCO
SUCURSAL 5315 SANTA FE
ARTICULO # DESCRIPCION PRECIO
Co 0.828 kg @ / kg MAN UT
2605360008284ENSALADA PAL 160.08 A
Sub - total 160.08
Total 160.08
ARTICULOS 1
"""
        t = procesar_ticket(texto)
        art = por_descripcion(t, "ENSALADA PAL")[0]
        self.assertEqual(art["cantidad"], 0.828)
        self.assertAlmostEqual(art["precio_unitario"], 193.33, delta=0.02)


class TestC4Clasificacion(unittest.TestCase):
    """C4: solo palabra completa; reglas de frutas/verduras y ropa."""

    def test_clasificar_palabra_completa(self):
        self.assertEqual(clasificar("AGUACATE HASS 1.5K")[:2],
                         ("Alimentos", "Frutas y Verduras"))
        self.assertEqual(clasificar("TILAPIA EMPANIZADA")[:2],
                         ("Alimentos", "Carnes y Pescados"))
        self.assertEqual(clasificar("COPPER & OAK PANTA")[:2],
                         ("Hogar", "Ropa y textiles"))
        self.assertEqual(clasificar("BLUSA PARA DAMA")[:2],
                         ("Hogar", "Ropa y textiles"))
        self.assertEqual(clasificar("PANTALON DORMIR 2P")[:2],
                         ("Hogar", "Ropa y textiles"))
        self.assertEqual(clasificar("CALCETINES P / DAMA")[:2],
                         ("Hogar", "Ropa y textiles"))
        self.assertEqual(clasificar("SABANAS FRAN IND")[:2],
                         ("Hogar", "Ropa y textiles"))
        self.assertEqual(clasificar("JUEGO DE CAMA MAT")[:2],
                         ("Hogar", "Ropa y textiles"))
        self.assertEqual(clasificar("TORONJA 2.27 KG")[:2],
                         ("Alimentos", "Frutas y Verduras"))
        self.assertEqual(clasificar("ENSALADA PAL")[:2],
                         ("Alimentos", "Frutas y Verduras"))
        self.assertEqual(clasificar("ATUN DOL.AG 10/140")[:2],
                         ("Alimentos", "Carnes y Pescados"))
        self.assertEqual(clasificar("MOLIDA DE WA")[:2],
                         ("Alimentos", "Carnes y Pescados"))

    def test_aciertos_actuales_no_se_rompen(self):
        self.assertEqual(clasificar("PECHUGAS POLLO")[:2],
                         ("Alimentos", "Carnes y Pescados"))
        self.assertEqual(clasificar("QUESO OAXACA 1KG")[:2],
                         ("Alimentos", "Lácteos"))
        self.assertEqual(clasificar("JUGO LIMON 2 / 946ML")[:2],
                         ("Alimentos", "Bebidas"))
        self.assertEqual(clasificar("PAN CERO CEROBIMBO")[:2],
                         ("Alimentos", "Panadería"))
        self.assertEqual(clasificar("TOALLITAS DESEC")[:2],
                         ("Hogar", "Papel y desechables"))
        self.assertEqual(clasificar("TORTILLAS MAIZ 2KG")[:2],
                         ("Alimentos", "Panadería"))
        self.assertEqual(clasificar("CAFE BARISTA ORG")[:2],
                         ("Alimentos", "Bebidas"))

    def test_pantene_no_es_panaderia(self):
        self.assertNotEqual(clasificar("PANTENE SH 1.19 L")[1], "Panadería")

    def test_tickets_clasificacion(self):
        t3 = ticket("48830_2_uxiq")
        self.assertEqual(
            por_descripcion(t3, "AGUACATE HASS 1.5K")[0]["categoria"],
            {"departamento": "Alimentos", "categoria": "Frutas y Verduras",
             "marca": "Sin marca"})
        t1 = ticket("48816_0_k2j7")
        self.assertEqual(
            por_descripcion(t1, "TILAPIA EMPANIZADA")[0]["categoria"]
            ["categoria"], "Carnes y Pescados")
        ref = ticket("ref")
        self.assertNotEqual(
            por_descripcion(ref, "PANTENE SH 1.19 L")[0]["categoria"]
            ["categoria"], "Panadería")


class TestC7CantidadCero(unittest.TestCase):
    """C7: cantidad 0 se trata como 1 y marca revisar."""

    def test_separar_cantidad(self):
        self.assertEqual(_separar_cantidad("AGUACATE HASS 1.5K 0"),
                         ("AGUACATE HASS 1.5K", 1, True))
        self.assertEqual(_separar_cantidad("CAFE BARISTA ORG 1"),
                         ("CAFE BARISTA ORG", 1, False))
        self.assertEqual(_separar_cantidad("JUGO LIMON 2 / 946ML"),
                         ("JUGO LIMON 2 / 946ML", 1, False))

    def test_t3_aguacate_cantidad_1_y_revisar(self):
        t = ticket("48830_2_uxiq")
        art = por_descripcion(t, "AGUACATE HASS 1.5K")[0]
        self.assertEqual(art["cantidad"], 1)
        self.assertEqual(art["precio_unitario"], 97.08)
        self.assertEqual(art["importe"], 97.08)
        self.assertTrue(art["revisar"])


class TestMarcadorGeneral(unittest.TestCase):
    """§2 del reporte: marcador antes/después por ticket y en total."""

    def test_encabezados(self):
        # Nota: T3/T4/T5 dan "4/04/2026" (día sin cero inicial): es el
        # formato que ya producía el parser (primera fecha encontrada,
        # "4/04/26" -> "4/04/2026"); la fecha en sí es correcta y el
        # reporte la cuenta como correcta. No se toca en esta tarea.
        encabezado_ok(ticket("48816_0_k2j7"), "12/27/2025", "1462",
                      3462.64, 68.89, 3393.75, 140.79)
        encabezado_ok(ticket("48823_1_hviu"), "12/27/2025", "1464",
                      2703.75, 60.75, 2643.00, 364.54)
        encabezado_ok(ticket("48830_2_uxiq"), "4/04/2026", "4872",
                      2742.16, 61.56, 2680.60, 66.26)
        encabezado_ok(ticket("48837_3_zufr"), "4/04/2026", "4870",
                      509.42, 11.42, 498.00, 68.70)
        encabezado_ok(ticket("48844_4_s9go"), "4/04/2026", "4871",
                      2512.42, 56.42, 2456.00, 338.77)
        encabezado_ok(ticket("ref"), "10/11/2026", "7960",
                      7264.21, 163.11, 7101.10, 696.27)

    def test_conteos_y_sumas(self):
        casos = (
            ("48816_0_k2j7", 12, 12, 3518.14, 55.50, False),
            ("48823_1_hviu", 7, 7, 3202.71, 100.00, False),
            ("48830_2_uxiq", 14, 14, 2742.16, 0.00, True),
            ("48837_3_zufr", 2, 2, 509.42, 0.00, True),
            ("48844_4_s9go", 4, 4, 12512.44, 10000.02, False),
            ("ref", 26, 25, 5928.02, -1336.19, False),
        )
        for nombre, impresos, leidos, suma, dif, cuadra in casos:
            t = ticket(nombre)
            self.assertEqual(t["articulos_impresos"], impresos, nombre)
            self.assertEqual(t["articulos_leidos"], leidos, nombre)
            self.assertEqual(t["suma_articulos"], suma, nombre)
            self.assertEqual(t["diferencia_vs_subtotal"], dif, nombre)
            self.assertEqual(t["cuadra"], cuadra, nombre)

    def test_precios_correctos_36_de_39(self):
        # Los 3 errores de precio restantes son de Document AI (4->9,
        # barra negra), no del parser: CORDON BLEU, COPPER 600.25 y
        # JUEGO DE CAMA MAT. El parser no inventa precios.
        precios_reales = {
            "48816_0_k2j7": {"PRETZEL CRUJ 7376": 142.19,
                             "KSCAFE DLA CASA 1K": 336.56,
                             "PAÑOS MICROFIBRA": 428.62,
                             "TILAPIA EMPANIZADA": 377.48,
                             "52PK TERRY TOWELS": 612.75,
                             "PECHUGAS POLLO": 397.94,
                             "MINI WONTON": 172.88,
                             "JUGO LIMON 2 / 946ML": 77.64,
                             "IDAHOAN PURE PAPA": 254.72,
                             "KS TOMATE 8/411": 183.11,
                             "KS CALDO POLLO": 234.26},
            "48823_1_hviu": {"SABANAS FRAN IND": 479.77,
                             "CALCETAS 10PR": 367.26,
                             "PANTALON DORMIR 2P": 346.79,
                             "BUFFALO MEZCLILLA": 551.38,
                             "COOFER & OAK PANTA": 500.25,
                             "BLUSA PARA DAMA": 357.01},
            "48830_2_uxiq": {"AGUACATE HASS 1.5K": 97.08,
                             "PIMIENTO COLOR 6PZ": 102.19,
                             "ATUN DOL.AG 10/140": 193.34,
                             "TOALLITAS DESEC": 322.23,
                             "TORTILLAS MAIZ 2KG": 111.50,
                             "QUESO OAXACA 1KG": 213.80,
                             "BARRAS 42 / 40G": 305.87,
                             "MINI WONTON": 162.65,
                             "JUGO LIMON 2 / 946ML": 81.73,
                             "PAN CERO CEROBIMBO": 117.64,
                             "MOLIDA DE WA": 415.99,
                             "CAFE BARISTA ORG": 346.79,
                             "TORONJA 2.27 KG": 102.19,
                             "ENSALADA PAL": 169.16},
            "48837_3_zufr": {"CALCETINES P / DAMA": 254.71},
            "48844_4_s9go": {"WELSPUN TOALLA": 203.56,
                             "JUEGO DE CAMA QN": 919.67},
        }
        correctos = 0
        total = 0
        for nombre, esperados in precios_reales.items():
            t = ticket(nombre)
            for a in t["articulos"]:
                total += 1
                if esperados.get(a["descripcion"]) == a["importe"]:
                    correctos += 1
        self.assertEqual((correctos, total), (36, 39))

    def test_descripciones_intactas_36_de_39(self):
        # Quedan 3 diferencias de 1 letra por Document AI, no por el
        # parser: PRETZEL 7376 (impreso 737G), COOFER (COPPER) y
        # DAK (OAK). Todo lo demás queda completo.
        descripciones_reales = {
            "48816_0_k2j7": ["PRETZEL CRUJ 737G", "KSCAFE DLA CASA 1K",
                             "PAÑOS MICROFIBRA", "TILAPIA EMPANIZADA",
                             "CORDON BLEU", "52PK TERRY TOWELS",
                             "PECHUGAS POLLO", "MINI WONTON",
                             "JUGO LIMON 2 / 946ML", "IDAHOAN PURE PAPA",
                             "KS TOMATE 8/411", "KS CALDO POLLO"],
            "48823_1_hviu": ["SABANAS FRAN IND", "CALCETAS 10PR",
                             "PANTALON DORMIR 2P", "BUFFALO MEZCLILLA",
                             "COPPER & OAK PANTA", "COPPER & OAK PANTA",
                             "BLUSA PARA DAMA"],
            "48830_2_uxiq": ["AGUACATE HASS 1.5K", "PIMIENTO COLOR 6PZ",
                             "ATUN DOL.AG 10/140", "TOALLITAS DESEC",
                             "TORTILLAS MAIZ 2KG", "QUESO OAXACA 1KG",
                             "BARRAS 42 / 40G", "MINI WONTON",
                             "JUGO LIMON 2 / 946ML", "PAN CERO CEROBIMBO",
                             "MOLIDA DE WA", "CAFE BARISTA ORG",
                             "TORONJA 2.27 KG", "ENSALADA PAL"],
            "48837_3_zufr": ["CALCETINES P / DAMA", "CALCETINES P / DAMA"],
            "48844_4_s9go": ["WELSPUN TOALLA", "WELSPUN TOALLA",
                             "JUEGO DE CAMA MAT", "JUEGO DE CAMA QN"],
        }
        intactas = 0
        total = 0
        for nombre, esperadas in descripciones_reales.items():
            t = ticket(nombre)
            leidas = sorted(a["descripcion"] for a in t["articulos"])
            for esperada in sorted(esperadas):
                total += 1
                if esperada in leidas:
                    intactas += 1
                    leidas.remove(esperada)
        self.assertEqual((intactas, total), (36, 39))

    def test_codigos_correctos_37_de_39(self):
        # Quedan 2 confusiones 4->9 de Document AI: CORDON BLEU
        # (693887, real 643887) y el 2º CALCETINES de T4 (1227399,
        # real 1227349). KS TOMATE ya trae su 8993.
        codigos_reales = {
            "48816_0_k2j7": ["850976", "605685", "713160", "196672",
                             "643887", "986654", "1454442", "985476",
                             "580519", "612145", "8993", "830656"],
            "48823_1_hviu": ["3942101", "684564", "1814492", "1761860",
                             "1897586", "1897586", "1905987"],
            "48830_2_uxiq": ["506802", "507190", "626836", "1652990",
                             "680342", "617805", "1377067", "985476",
                             "580519", "662126", "2683256013604", "678595",
                             "589503", "2605360008758"],
            "48837_3_zufr": ["1227349", "1227349"],
            "48844_4_s9go": ["1796301", "1796301", "1995319", "1994831"],
        }
        correctos = 0
        total = 0
        for nombre, esperados in codigos_reales.items():
            t = ticket(nombre)
            leidos = sorted(a["codigo"] for a in t["articulos"])
            for esperado in sorted(esperados):
                total += 1
                if esperado in leidos:
                    correctos += 1
                    leidos.remove(esperado)
        self.assertEqual((correctos, total), (37, 39))


class TestPaso4EstadoCuadre(unittest.TestCase):
    """PASO 4: estado de cuadre para la UI."""

    def test_t3_t4_cuadran(self):
        self.assertEqual(ticket("48830_2_uxiq").get("estado_cuadre"),
                         "cuadra")
        self.assertEqual(ticket("48837_3_zufr").get("estado_cuadre"),
                         "cuadra")

    def test_t1_con_lineas_revisar_lectura(self):
        # Con las confianzas de Document AI, CORDON BLEU está marcado
        # revisar (0.8415): el ticket pide revisión, aunque su diferencia
        # real sea el $55.00 del ticket impreso + $0.50 de error OCR.
        t = ticket("48816_0_k2j7", con_lineas=True)
        self.assertEqual(t.get("estado_cuadre"), "revisar_lectura")
        self.assertEqual(t["diferencia_vs_subtotal"], 55.50)

    def test_t1_sin_lineas_ticket_no_cuadra_solo(self):
        # Sin confianzas (texto plano), ningún artículo es dudoso y el
        # encabezado valida: solo las líneas no suman (+$55.50).
        t = ticket("48816_0_k2j7", con_lineas=False)
        self.assertEqual(t.get("estado_cuadre"), "ticket_no_cuadra_solo")
        self.assertEqual(t["diferencia_vs_subtotal"], 55.50)

    def test_t2_y_t5_revisar_lectura(self):
        self.assertEqual(ticket("48823_1_hviu").get("estado_cuadre"),
                         "revisar_lectura")
        self.assertEqual(ticket("48844_4_s9go").get("estado_cuadre"),
                         "revisar_lectura")

    def test_referencia_revisar_lectura_por_conteo(self):
        # 25/26 leídos (falta el PHILIPS RECORTADOR, sin precio en el OCR).
        self.assertEqual(ticket("ref").get("estado_cuadre"),
                         "revisar_lectura")

    def test_payload_lleva_los_nuevos_campos(self):
        payload = construir_payload(ticket("48823_1_hviu"), [])
        resumen = payload["resumen_ticket"]
        for campo in ("estado_cuadre", "validacion_cruzada", "correcciones",
                      "diferencia_bruta", "diferencia_neta_cupones",
                      "cuadre_base"):
            self.assertIn(campo, resumen, campo)
        self.assertEqual(resumen["estado_cuadre"], "revisar_lectura")
        self.assertEqual(resumen["cuadre_base"], "neta_cupones")
        # La sugerencia por artículo viaja en la misma lista.
        art = [a for a in resumen["articulos"]
               if a["descripcion"] == "COPPER & DAK PANTA"][0]
        self.assertTrue(art["revisar"])
        payload5 = construir_payload(ticket("48844_4_s9go"), [])
        art5 = [a for a in payload5["resumen_ticket"]["articulos"]
                if a["descripcion"] == "JUEGO DE CAMA MAT"][0]
        self.assertEqual(art5.get("sugerencia_importe"), 1185.63)


class TestDemoIntacto(unittest.TestCase):
    """Los tickets demo de __main__ siguen funcionando."""

    def test_demo_1_y_2(self):
        d1 = procesar_ticket(TICKET_DEMO_1)
        d2 = procesar_ticket(TICKET_DEMO_2)
        self.assertEqual(d1["suma_articulos"], 12561.00)
        self.assertEqual(d1["total"], 14527.08)
        self.assertEqual(d2["suma_articulos"], 528.00)
        self.assertEqual(d2["total"], 588.64)
        # Estilo demo (subtotal + IVA = total): la validación pasa.
        self.assertTrue((d1.get("validacion_cruzada") or {}).get("ok"))
        self.assertTrue((d2.get("validacion_cruzada") or {}).get("ok"))
        payload = construir_payload(d1, [d2])
        self.assertIn("resumen_ticket", payload)
        self.assertIn("membresia_y_cashback", payload)


if __name__ == "__main__":
    unittest.main(verbosity=2)
