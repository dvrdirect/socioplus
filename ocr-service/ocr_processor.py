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
  - Base elegible sin IVA (decisión de Daniel, 4 dic 2026): el formato
    demo y el real definen "subtotal" distinto. En el demo el subtotal
    es SIN IVA (subtotal + IVA = total) y la base es la suma de los
    importes elegibles. En el real el subtotal YA incluye IVA
    (subtotal − descuento = total) y la base es
    subtotal − descuento − IVA, repartida entre artículos por la
    fracción elegible (importes elegibles / suma de importes). El
    descuento que se usa es el de la línea "Descuento" del ticket,
    no la suma de cupones. Así la base no depende de que la suma de
    artículos cuadre (el OCR suele traer errores de lectura).

Formato de ticket esperado (texto plano del OCR, una línea por artículo):
  Demo (con cantidad explícita):
    <codigo> <DESCRIPCION> <cantidad> <importe>
    Ej: 7654321 SAMSUNG TELEVISOR 55 PULGADAS 1 11,999.00
  Real (ticket de papel de Costco México; sin cantidad, cantidad = 1):
    <codigo>[letra] <DESCRIPCION> <importe> [A]
    Ej: 6262016S PAPEL HIGIENICO 449.08 A
    Artículos por peso: "0.828 kg @ 160.08 /kg" + línea de código largo.
    Descuentos: "CUPON DE DESCUENTO 27.66-R" (montos negativos).
  Totales reales: "Sub-total 7,264.21", "Descuento 163.11-",
    "Total 7,101.10", "IVA 16.00% 696.27". Fecha DD/MM/AA o DD/MM/AAAA.
  El OCR mete ruido (decimales partidos "332 46", "A" leída como "4",
  códigos con letras sustituidas); se normaliza antes de parsear.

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
# Normalización del ruido del OCR y parsing del ticket
# ---------------------------------------------------------------------------
# Decimal partido por el OCR al final de la línea: "332 46 A" -> "332.46 A".
# El lookahead exige que después de los 2 decimales ya no haya dígitos
# (así "27 66-9" del cupón y las fechas no se tocan).
_DECIMAL_PARTIDO_RE = re.compile(r'(\d)\s+(\d{2})(?=\s*[^0-9]*$)')
# La "A" del indicador leída como "4": "55 134" -> "55.13 A".
_CUATRO_COMO_A_RE = re.compile(r'(\d+)\s+(\d{2})\s*4\s*[^A-Za-z0-9]*$')


def _normalizar_linea(linea):
    """Limpia el ruido típico del OCR en una línea, sin tocar descripciones."""
    linea = linea.strip()
    # Comillas sueltas del OCR (nunca significan nada en un ticket).
    linea = linea.replace('"', '').replace("'", '')
    # Basura no alfanumérica al inicio ("| Descuento" -> "Descuento").
    linea = re.sub(r'^[^A-Za-z0-9ÁÉÍÓÚÑáéíóúñ]+', '', linea)
    # Basura no alfanumérica al final ("163.11." -> "163.11", "…a -" -> "…a").
    linea = re.sub(r'\s+[^A-Za-z0-9\s]+$', '', linea)
    linea = re.sub(r'[^A-Za-z0-9\s]+$', '', linea)
    linea = _DECIMAL_PARTIDO_RE.sub(r'\1.\2', linea)
    linea = _CUATRO_COMO_A_RE.sub(r'\1.\2 A', linea)
    return linea.strip()


def _num_total(s):
    """Convierte un número de totales con ruido OCR a float."""
    s = s.strip().rstrip('.-').strip()
    m = re.match(r'^(\d{1,3})\.(\d{3})\s+(\d{1,2})$', s)
    if m:  # "7.264 2": miles con punto, decimal partido, último dígito perdido
        s = f"{m.group(1)}{m.group(2)}.{m.group(3)}"
    else:
        m = re.match(r'^([\d,]+)\s+(\d{2})$', s)
        if m:  # "7,101 10" sin unir
            s = f"{m.group(1)}.{m.group(2)}"
        else:
            m = re.match(r'^(\d{1,3})\.(\d{3})[.,](\d{2})$', s)
            if m:  # "7.264.21": coma leída como punto
                s = f"{m.group(1)}{m.group(2)}.{m.group(3)}"
    return _num(s)


# Fecha DD/MM/AA o DD/MM/AAAA (el ticket real trae año de 2 dígitos).
FECHA_RE = re.compile(r'(\d{1,2}/\d{1,2}/(\d{4}|\d{2}))(?!\d)')
# El folio se busca solo en la línea TICKET: (la dirección trae "NO 1100"
# y el viejo regex lo tomaba como folio). FOLIO / No. solo de respaldo.
TICKET_RE = re.compile(r'TICKET\s*:?\s*(\d{3,})', re.IGNORECASE)
TICKET_FALLBACK_RE = re.compile(
    r'(?:FOLIO\s*:?\s*|No\.\s*:?\s*)(\d{3,})', re.IGNORECASE)
# Totales: "Sub-total" (con guion, y "Sub-tfotal" por ruido OCR),
# "Descuento 163.11-", "Total 7,101.10", "IVA 16.00% 696.27".
SUBTOTAL_RE = re.compile(r'^SUB[\s\-]*T\w?OTAL\s+(.+)$', re.IGNORECASE)
DESCUENTO_RE = re.compile(r'^DESCUENTO\s+(.+)$', re.IGNORECASE)
TOTAL_RE = re.compile(r'^TOTAL\s+([\d][\d.,\s]*)$', re.IGNORECASE)
IVA_RE = re.compile(r'^IVA\s+(?:[\d.,]+\s*[x%]\s+)?([\d][\d.,]*)',
                    re.IGNORECASE)
CUPON_RE = re.compile(
    r'CUPON\s+DE\s+DESCUENTO\s+(\d+)[.,\s]+(\d{2})\s*-\s*[A-Z0-9]?',
    re.IGNORECASE)
PESO_RE = re.compile(r'([\d.,]+)\s*kg\s*@\s*([\d.,]+)\s*/kg', re.IGNORECASE)
# Artículo real: hasta 5 caracteres de basura al inicio (ruido OCR),
# código de 5-13 dígitos + 0-2 letras (a veces pegado a la descripción:
# "1233131BLACK", "2605360008284ENSALADA"), descripción, hasta 2
# caracteres de basura pegados al importe ("!21.72", "$36.56"), importe y
# basura al final sin dígitos ("A", "A DN", "A >: fi", "a 1").
# Sin columna de cantidad (cantidad = 1); el formato demo trae la
# cantidad al final de la descripción y se separa.
LINEA_ARTICULO = re.compile(
    r'^.{0,5}?(\d{5,13})([A-Za-z]{0,2})\s*(.+?)\s*[^A-Za-z0-9\s]{0,2}\s*'
    r'(\d[\d,]*\.\d{2})[^0-9]*(\d[^0-9]*)?$')
# Respaldo para líneas sin código legible (código destrozado por el OCR):
# solo dentro de la sección de artículos, para no tragar totales ni pagos.
LINEA_ARTICULO_SIN_CODIGO = re.compile(
    r'^(.+?)\s*[^A-Za-z0-9\s]{0,2}\s*'
    r'(\d[\d,]*\.\d{2})[^0-9]*(\d[^0-9]*)?$')
_CANTIDAD_FINAL_RE = re.compile(r'^(.*?)\s+(\d{1,3})$')


def _separar_cantidad(descripcion):
    """Si la descripción termina en un número suelto (formato demo), es la
    cantidad; si no, cantidad 1 (formato real)."""
    m = _CANTIDAD_FINAL_RE.match(descripcion.strip())
    if m:
        return m.group(1).strip(), int(m.group(2))
    return descripcion.strip(), 1


def _peso_desde_codigo(codigo):
    """Peso (kg) embebido en un código EAN de peso variable: '2' + 5 dígitos
    de artículo + 6 dígitos de peso en gramos + verificador. Solo se usa
    cuando la línea anterior era de peso (ver procesar_ticket)."""
    if len(codigo) in (12, 13) and codigo.startswith('2'):
        try:
            gramos = int(codigo[6:12])
        except ValueError:
            return None
        if 0 < gramos < 100000:
            return round(gramos / 1000.0, 3)
    return None


def _agregar_articulo(ticket, codigo, descripcion, cantidad, importe):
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


def procesar_ticket(texto_ocr):
    """Extrae los datos estructurados de un ticket a partir del texto OCR."""
    ticket = {"fecha": None, "ticket_id": None, "subtotal": 0.0,
              "iva": 0.0, "total": 0.0, "descuento": 0.0,
              "descuentos": [], "articulos": []}
    en_articulos = False    # entre el encabezado ARTICULOS y el subtotal
    subtotal_visto = False
    peso_pendiente = None   # peso (kg) de la línea "X kg @ Y /kg" anterior
    peso_contexto = False   # se vio una línea de peso sin peso legible

    for linea_cruda in texto_ocr.splitlines():
        linea = _normalizar_linea(linea_cruda)
        if not linea:
            continue
        # El peso solo aplica a la línea inmediata siguiente.
        peso_esta = peso_pendiente
        contexto_esta = peso_contexto
        peso_pendiente = None
        peso_contexto = False

        m = FECHA_RE.search(linea)
        if m and not ticket["fecha"]:
            anio = m.group(2)
            if len(anio) == 4:
                ticket["fecha"] = m.group(1)
            else:
                ticket["fecha"] = m.group(1)[:-2] + "20" + anio
        m = TICKET_RE.search(linea)
        if m and not ticket["ticket_id"]:
            ticket["ticket_id"] = m.group(1)
        if "ARTICULO" in linea.upper() and not subtotal_visto:
            en_articulos = True
        m = SUBTOTAL_RE.match(linea)
        if m:
            ticket["subtotal"] = _num_total(m.group(1))
            subtotal_visto = True
            en_articulos = False
            continue
        m = DESCUENTO_RE.match(linea)
        if m:
            ticket["descuento"] = _num_total(m.group(1))
            continue
        m = TOTAL_RE.match(linea)
        if m:
            ticket["total"] = _num_total(m.group(1))
            continue
        m = IVA_RE.match(linea)
        if m:
            ticket["iva"] = _num(m.group(1))
            continue
        if "CUPON" in linea.upper() and "DESCUENTO" in linea.upper():
            m = CUPON_RE.search(linea)
            if m:
                importe = _num(f"{m.group(1)}.{m.group(2)}")
            else:
                m2 = re.search(r'(\d+)[.,\s]+(\d{2})', linea)
                importe = (_num(f"{m2.group(1)}.{m2.group(2)}")
                           if m2 else 0.0)
            if importe:
                ticket["descuentos"].append({
                    "descripcion": "CUPON DE DESCUENTO",
                    "importe": -round(importe, 2),
                })
            continue
        m = PESO_RE.search(linea)
        if m:
            peso_pendiente = _num(m.group(1))
            continue
        if '/kg' in linea.lower():
            peso_contexto = True
            continue
        articulo = None
        m = LINEA_ARTICULO.match(linea)
        if m:
            codigo, _letras, descripcion, importe_s, _resto = m.groups()
            descripcion, cantidad = _separar_cantidad(descripcion)
            articulo = (codigo, descripcion, cantidad, _num(importe_s))
        elif en_articulos:
            m = LINEA_ARTICULO_SIN_CODIGO.match(linea)
            if m and re.search(r'[A-Za-zÁÉÍÓÚÑáéíóúñ]',
                               m.group(1)):
                descripcion, importe_s, _resto = m.groups()
                descripcion, cantidad = _separar_cantidad(descripcion)
                articulo = ("", descripcion, cantidad, _num(importe_s))
        if articulo:
            codigo, descripcion, cantidad, importe = articulo
            if peso_esta is not None:
                cantidad = peso_esta
            elif contexto_esta:
                peso = _peso_desde_codigo(codigo)
                if peso:
                    cantidad = peso
            _agregar_articulo(ticket, codigo, descripcion, cantidad, importe)
            continue

    # Respaldo del folio solo si no apareció ninguna línea TICKET:.
    if not ticket["ticket_id"]:
        for linea_cruda in texto_ocr.splitlines():
            m = TICKET_FALLBACK_RE.search(_normalizar_linea(linea_cruda))
            if m:
                ticket["ticket_id"] = m.group(1)
                break
    # Si no hay línea de Descuento, el descuento es la suma de los cupones.
    if ticket["descuento"] == 0.0 and ticket["descuentos"]:
        ticket["descuento"] = round(
            sum(-d["importe"] for d in ticket["descuentos"]), 2)
    # Si el ticket no trae subtotal, se calcula de los artículos.
    if ticket["subtotal"] == 0.0 and ticket["articulos"]:
        ticket["subtotal"] = round(
            sum(a["importe"] for a in ticket["articulos"]), 2)
    return ticket


# ---------------------------------------------------------------------------
# Membresía y jerarquía de gastos
# ---------------------------------------------------------------------------
def _base_elegible_ticket(ticket):
    """Base elegible sin IVA de un ticket, según su estilo de totales.

    Estilo real (subtotal con IVA, subtotal − descuento = total):
    base = subtotal − descuento − IVA, repartida por la fracción
    elegible (importes elegibles / suma de importes). Cuando todos los
    artículos son elegibles, la base es exactamente
    subtotal − descuento − IVA y NO depende de la suma de artículos
    (el OCR suele traerla mal leída). Si no hay artículos extraídos,
    se toma la base completa (no hay forma de saber la elegibilidad).
    Si IVA es 0 o falta, el factor es 1 y la base es
    subtotal − descuento.

    Estilo demo (subtotal sin IVA, subtotal + IVA = total): la base es
    la suma de los importes elegibles (comportamiento original).

    Si ningún estilo cuadra (totales incompletos), se usa el
    comportamiento original. La tolerancia de $1.00 absorbe el ruido
    del OCR en los totales (p. ej. el subtotal real se leyó 7,264.20
    en vez de 7,264.21).
    """
    articulos = ticket.get("articulos") or []
    suma_importes = round(sum(a["importe"] for a in articulos), 2)
    elegibles = round(sum(a["importe"] for a in articulos
                          if a["elegible"]), 2)
    subtotal = ticket.get("subtotal") or 0.0
    descuento = ticket.get("descuento") or 0.0
    iva = ticket.get("iva") or 0.0
    total = ticket.get("total") or 0.0

    if total > 0:
        # Estilo real: subtotal (con IVA) − descuento = total.
        if abs((subtotal - descuento) - total) < 1.00:
            base = subtotal - descuento - iva
            if base < 0:
                base = 0.0
            if not articulos or suma_importes <= 0:
                return round(base, 2)
            fraccion = elegibles / suma_importes
            fraccion = max(0.0, min(1.0, fraccion))
            return round(base * fraccion, 2)
        # Estilo demo: subtotal (sin IVA) + IVA = total.
        if abs((subtotal + iva) - total) < 1.00:
            return elegibles
    return elegibles


def calcular_membresia(tickets):
    """Acumulados de membresía Ejecutiva sobre una lista de tickets."""
    sin_iva = round(sum(_base_elegible_ticket(t) for t in tickets), 2)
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
    resumen["descuento"] = ticket_actual.get("descuento", 0.0)
    resumen["descuentos"] = ticket_actual.get("descuentos", [])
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
