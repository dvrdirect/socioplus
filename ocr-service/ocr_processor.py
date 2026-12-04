# -*- coding: utf-8 -*-
"""
ocr_processor.py — SocioPlus

Procesa el texto OCR de un ticket de Costco (Tesseract.js en el navegador
o simulación) y produce el payload JSON que consume el dashboard de React:

  - resumen_ticket: metadatos + artículos del ticket actual.
  - membresia_y_cashback: acumulados de membresía Ejecutiva (2% de recompensa).
  - gastos_por_categoria_jerarquica: árbol Departamento / Categoría / Marca.

Reglas de negocio (decisiones del proyecto):
  - Recompensa Ejecutiva: 2% sobre compras elegibles SIN IVA.
  - No elegibles: gasolina, seguros, pago de la membresía.
  - La Ejecutiva cuesta $600 más que la Dorada: recuperar $600 = la membresía
    se paga sola. La recompensa anual máxima es $1,200.
  - Progreso: cashback acumulado / $1,200 (meta anual completa).

Formato de ticket esperado (texto plano del OCR, una línea por artículo):
    <codigo> <DESCRIPCION> <cantidad> <importe>
    Ej: 7654321 SAMSUNG TELEVISOR 55 PULGADAS 1 11,999.00
  Totales:
    SUBTOTAL 12,561.00
    IVA 1,966.08
    TOTAL 14,527.08
  Fecha: FECHA: 02/12/2026  |  Ticket: TICKET: 123456

Uso:
    python3 ocr_processor.py            # corre la demo con 2 tickets de ejemplo
    from ocr_processor import procesar_ticket, construir_payload
"""

import json
import re
from collections import defaultdict

# ---------------------------------------------------------------------------
# Constantes de membresía
# ---------------------------------------------------------------------------
TASA_CASHBACK = 0.02            # 2% Ejecutiva
COSTO_EXTRA_EJECUTIVA = 600.0  # Diferencia Dorada ($600) -> Ejecutiva ($1,200)
META_REEMBOLSO_ANUAL = 1200.0  # Tope anual de recompensa
IVA_TASA = 0.16

# Artículos no elegibles para la recompensa del 2%.
EXCLUSIONES_ELEGIBLE = ("GASOLINA", "SEGURO", "MEMBRESIA", "MEMBRESÍA")

# ---------------------------------------------------------------------------
# Catálogo: reglas de clasificación por palabras clave
# (departamento, categoría) según palabras en la descripción.
# ---------------------------------------------------------------------------
REGLAS_CATEGORIA = [
    (("TELEVISOR", "PANTALLA", "TV "), ("Electrónicos", "Televisores")),
    (("CELULAR", "SMARTPHONE"), ("Electrónicos", "Celulares")),
    (("LAPTOP", "COMPUTADORA", "TABLET"), ("Electrónicos", "Computadoras")),
    (("AUDIFONO", "BOCINA", "PARLANTE"), ("Electrónicos", "Audio")),
    (("LECHE", "YOGHURT", "YOGURT", "QUESO", "MANTEQUILLA"),
     ("Alimentos", "Lácteos")),
    (("PAN ", "PANQUE", "BOLLO", "TORTILLA"), ("Alimentos", "Panadería")),
    (("POLLO", "CARNE", "RES ", "CERDO", "SALMON", "PESCADO"),
     ("Alimentos", "Carnes y Pescados")),
    (("HUEVO", "ARROZ", "ACEITE", "AZUCAR", "HARINA", "FRIJOL", "PASTA"),
     ("Alimentos", "Despensa")),
    (("DETERGENTE", "JABON", "CLORO", "SUAVIZANTE", "LIMPIADOR"),
     ("Limpieza", "Limpieza del hogar")),
    (("PAPEL HIGIENICO", "SERVILLETA", "TOALLA"), ("Hogar", "Papel y desechables")),
    (("AGUA ", "REFRESCO", "JUGO"), ("Alimentos", "Bebidas")),
]

MARCAS_CONOCIDAS = (
    "KIRKLAND", "SAMSUNG", "LG", "APPLE", "SONY", "HP", "LENOVO", "JBL",
    "LALA", "BIMBO", "ARIEL", "CLORALEN", "COLGATE", "NESTLE", "COCA-COLA",
    "MARINELA", "GAMESA", "LA COSTEÑA",
)


def clasificar(descripcion):
    """Devuelve (departamento, categoría, marca) para una descripción."""
    texto = " " + descripcion.upper() + " "
    departamento, categoria = "General", "Otros"
    for palabras, (dep, cat) in REGLAS_CATEGORIA:
        if any(" " + p.strip() + " " in texto or p.strip() in texto
               for p in palabras):
            departamento, categoria = dep, cat
            break
    marca = "Sin marca"
    for m in MARCAS_CONOCIDAS:
        if m in texto:
            marca = m.capitalize() if m != "LG" else "LG"
            if m == "KIRKLAND":
                marca = "Kirkland"
            break
    return departamento, categoria, marca


def _num(s):
    return float(s.replace(",", ""))


# ---------------------------------------------------------------------------
# Parsing del ticket
# ---------------------------------------------------------------------------
LINEA_ARTICULO = re.compile(
    r"^(\d{5,8})\s+(.+?)\s+(\d+)\s+([\d,]+\.\d{2})\s*$")
FECHA_RE = re.compile(r"(\d{2}/\d{2}/\d{4})")
TICKET_RE = re.compile(r"(?:TICKET|FOLIO|No\.?)\s*:?\s*(\d+)", re.IGNORECASE)
TOTAL_RE = re.compile(r"^(SUBTOTAL|IVA|TOTAL)\s+([\d,]+\.\d{2})\s*$",
                      re.IGNORECASE)


def procesar_ticket(texto_ocr):
    """Extrae los datos estructurados de un ticket a partir del texto OCR."""
    ticket = {"fecha": None, "ticket_id": None, "subtotal": 0.0,
              "iva": 0.0, "total": 0.0, "articulos": []}

    for linea in texto_ocr.splitlines():
        linea = linea.strip()
        if not linea:
            continue
        m = FECHA_RE.search(linea)
        if m and not ticket["fecha"]:
            ticket["fecha"] = m.group(1)
        m = TICKET_RE.search(linea)
        if m and not ticket["ticket_id"]:
            ticket["ticket_id"] = m.group(1)
        m = TOTAL_RE.match(linea)
        if m:
            ticket[m.group(1).lower()] = _num(m.group(2))
            continue
        m = LINEA_ARTICULO.match(linea)
        if m:
            codigo, descripcion, cantidad, importe = m.groups()
            cantidad = int(cantidad)
            importe = _num(importe)
            dep, cat, marca = clasificar(descripcion)
            elegible = not any(e in descripcion.upper()
                               for e in EXCLUSIONES_ELEGIBLE)
            ticket["articulos"].append({
                "codigo": codigo,
                "descripcion": descripcion.strip(),
                "cantidad": cantidad,
                "precio_unitario": round(importe / cantidad, 2),
                "importe": importe,
                "elegible": elegible,
                "categoria": {"departamento": dep,
                              "categoria": cat,
                              "marca": marca},
            })

    # Si el ticket no trae subtotal, se calcula de los artículos.
    if ticket["subtotal"] == 0.0 and ticket["articulos"]:
        ticket["subtotal"] = round(
            sum(a["importe"] for a in ticket["articulos"]), 2)
    return ticket


# ---------------------------------------------------------------------------
# Membresía y jerarquía de gastos
# ---------------------------------------------------------------------------
def calcular_membresia(tickets):
    """Acumulados de membresía Ejecutiva sobre una lista de tickets."""
    sin_iva = round(sum(
        a["importe"] for t in tickets for a in t["articulos"]
        if a["elegible"]), 2)
    cashback = round(sin_iva * TASA_CASHBACK, 2)
    return {
        "compras_totales_sin_iva": sin_iva,
        "cashback_generado": cashback,
        "remanente_para_recuperar_membresia": round(
            max(0.0, COSTO_EXTRA_EJECUTIVA - cashback), 2),
        "progreso_reembolso_ejecutiva_porcentaje": round(
            min(100.0, cashback / META_REEMBOLSO_ANUAL * 100), 2),
        "meta_reembolso_anual": META_REEMBOLSO_ANUAL,
        "costo_extra_ejecutiva": COSTO_EXTRA_EJECUTIVA,
    }


def construir_jerarquia(tickets):
    """Árbol Departamento -> Categoría -> Marca con totales por nivel."""
    arbol = defaultdict(lambda: defaultdict(lambda: defaultdict(float)))
    for t in tickets:
        for a in t["articulos"]:
            c = a["categoria"]
            arbol[c["departamento"]][c["categoria"]][c["marca"]] += a["importe"]

    resultado = []
    for dep, cats in sorted(arbol.items()):
        total_dep = round(sum(sum(m.values()) for m in cats.values()), 2)
        resultado.append({
            "departamento": dep,
            "total": total_dep,
            "categorias": [{
                "categoria": cat,
                "total": round(sum(marcas.values()), 2),
                "marcas": [{"marca": m, "total": round(v, 2)}
                           for m, v in sorted(marcas.items())],
            } for cat, marcas in sorted(cats.items())],
        })
    return resultado


def construir_payload(ticket_actual, historial_tickets):
    """Payload JSON completo que consume el dashboard de React."""
    todos = historial_tickets + [ticket_actual]
    resumen = {k: ticket_actual[k] for k in
               ("fecha", "ticket_id", "subtotal", "iva", "total")}
    resumen["articulos"] = ticket_actual["articulos"]
    return {
        "resumen_ticket": resumen,
        "membresia_y_cashback": calcular_membresia(todos),
        "gastos_por_categoria_jerarquica": construir_jerarquia(todos),
    }


# ---------------------------------------------------------------------------
# Demo con tickets simulados (el texto OCR lo entrega Tesseract.js en el
# navegador; Vision API de Google solo para casos difíciles, fuera de
# este programa).
# ---------------------------------------------------------------------------
TICKET_DEMO_1 = """COSTCO MEXICO
TICKET: 881234
FECHA: 02/12/2026
7654321 SAMSUNG TELEVISOR 55 PULGADAS 1 11,999.00
1234567 KIRKLAND LECHE ENTERA 1L 6 189.00
2345678 BIMBO PAN BLANCO 2 84.00
3456789 ARIEL DETERGENTE 5KG 1 289.00
SUBTOTAL 12,561.00
IVA 1,966.08
TOTAL 14,527.08
"""

TICKET_DEMO_2 = """COSTCO MEXICO
TICKET: 879001
FECHA: 28/11/2026
4567890 KIRKLAND PAPEL HIGIENICO 30 ROLLOS 1 379.00
5678901 POLLO ROSTIZADO 1 149.00
SUBTOTAL 528.00
IVA 60.64
TOTAL 588.64
"""

if __name__ == "__main__":
    anterior = procesar_ticket(TICKET_DEMO_2)
    actual = procesar_ticket(TICKET_DEMO_1)
    payload = construir_payload(actual, [anterior])
    print(json.dumps(payload, indent=2, ensure_ascii=False))
