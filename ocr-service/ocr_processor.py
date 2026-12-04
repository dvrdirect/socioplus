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
    from ocr_processor import reconstruir_texto_desde_palabras  # /ocr-parse

Campos de cuadre (paso 2, en el ticket y en resumen_ticket):
  articulos_impresos (el "ARTICULOS: N" del ticket), articulos_leidos,
  suma_articulos, diferencia_vs_subtotal (null sin subtotal válido) y
  cuadra (true solo si conteo y suma coinciden). Cada artículo trae
  "confianza" (media de la línea de origen en /ocr-parse, null con
  texto plano) y "revisar" (confianza < 0.85 o importe != cantidad x
  precio_unitario). membresia_y_cashback trae además
  "tope_anual_recompensa" ($10,000) y "metas" (cuota de ascenso $600 /
  $30,000 y membresía completa $1,200 / $60,000, cada una con su
  faltante y su porcentaje).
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
TOPE_ANUAL_RECOMPENSA = 10000.0  # Tope anual de recompensa en pesos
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


def _num_seguro(s):
    """Como _num, pero devuelve None en vez de lanzar ValueError con
    basura del OCR (p. ej. "total D ITALIANO L A")."""
    try:
        return _num(s)
    except (ValueError, TypeError, AttributeError):
        return None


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


def _extraer_sucursal(linea):
    """Nombre de la sucursal desde una línea con "SUCURSAL".

    "SUCURSAL 5315 SANTA FE" -> "Santa Fe". Se toma el texto posterior
    a SUCURSAL y se limpian el número de sucursal, la puntuación y los
    tokens de una sola letra (ruido del OCR). Los tokens de 2 letras se
    conservan: son parte del nombre en sucursales como "Santa Fe" o
    "La Paz" (si se descartaran los de menos de 3 letras, "Santa Fe"
    quedaría en "Santa"). Devuelve None si no queda ningún token.
    """
    m = re.search(r'\bSUCURSAL\b', linea.upper())
    if not m:
        return None
    tokens = []
    for tok in linea[m.end():].split():
        limpio = re.sub(r'[^A-Za-z0-9ÁÉÍÓÚÑáéíóúñ]', '', tok)
        if not limpio:
            continue
        if any(c.isdigit() for c in limpio):
            continue
        if len(limpio) < 2:
            continue
        tokens.append(limpio.capitalize())
    if not tokens:
        return None
    return ' '.join(tokens)


def _num_total(s):
    """Convierte un número de totales con ruido OCR a float.

    Devuelve None si el texto no es un número parseable: un total con
    basura nunca debe tumbar el parseo del ticket.
    """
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
    return _num_seguro(s)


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
# Número de artículos que imprime el ticket ("ARTICULOS 26",
# "ARTICULOS: 26", "ARTICULOS : 26"). El encabezado de la tabla
# ("ARTICULO . DESCRIPCION PRECIO") no trae número y no casa.
ARTICULOS_IMPRESOS_RE = re.compile(r'ARTICULOS\s*:?\s*(\d{1,3})',
                                    re.IGNORECASE)
# Artículo real: hasta 5 caracteres de basura al inicio (ruido OCR),
# código de 5-13 dígitos + 0-2 letras (a veces pegado a la descripción:
# "1233131BLACK", "2605360008284ENSALADA"), descripción, hasta 2
# caracteres de basura pegados al importe ("!21.72", "$36.56"), importe y
# basura al final sin dígitos ("A", "A DN", "A >: fi", "a 1").
# Sin columna de cantidad (cantidad = 1); el formato demo trae la
# cantidad al final de la descripción y se separa.
# Respaldo para líneas sin código legible (código destrozado por el OCR:
# letras en lugar de dígitos, p. ej. "23S131BLACK", "SIS238", "STTOIS"):
# solo dentro de la sección de artículos y solo si cerca del inicio hay
# un token "parecido a código" (con al menos un dígito y que no sea un
# número decimal puro). Así no se cuela la línea de continuación del
# peso ("Co 0.828 kg", donde el único token con dígitos es el decimal
# 0.828) y no se rompe el texto Tesseract, donde 9 artículos reales
# traen el código destrozado. El importe sí exige el formato
# \d[\d,]*\.\d{2} de siempre.
LINEA_ARTICULO_SIN_CODIGO = re.compile(
    r'^(.+?)\s*[^A-Za-z0-9\s]{0,2}\s*'
    r'(\d[\d,]*\.\d{2})[^0-9]*(\d[^0-9]*)?$')
_CODIGO_CERCA_DIGITO_RE = re.compile(r'\d')
_DECIMAL_PURO_RE = re.compile(r'^\d+[.,]\d+$')


def _tiene_codigo_cerca(linea, ancho=25):
    """¿Hay un token parecido a código cerca del inicio de la línea?

    Token con al menos un dígito dentro de los primeros `ancho`
    caracteres, que no sea un número decimal puro ("0.828" es un peso,
    no un código; "23S131BLACK", "SIS238" o "688-438" sí lo son).
    """
    for token in linea[:ancho].split():
        if (_CODIGO_CERCA_DIGITO_RE.search(token)
                and not _DECIMAL_PURO_RE.match(token.strip('.,'))):
            return True
    return False
LINEA_ARTICULO = re.compile(
    r'^.{0,5}?(\d{5,13})([A-Za-z]{0,2})\s*(.+?)\s*[^A-Za-z0-9\s]{0,2}\s*'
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


def _agregar_articulo(ticket, codigo, descripcion, cantidad, importe,
                      confianza=None):
    dep, cat, marca = clasificar(descripcion)
    elegible = not any(e in descripcion.upper()
                       for e in EXCLUSIONES_ELEGIBLE)
    precio_unitario = (round(importe / cantidad, 2) if cantidad else 0.0)
    # "revisar" si la confianza de la línea de origen es baja (< 0.85)
    # o si el importe no cuadra con cantidad x precio unitario.
    revisar = bool(
        (confianza is not None and confianza < 0.85)
        or abs(importe - cantidad * precio_unitario) > 0.01)
    ticket["articulos"].append({
        "codigo": codigo,
        "descripcion": descripcion.strip(),
        "cantidad": cantidad,
        "precio_unitario": precio_unitario,
        "importe": importe,
        "elegible": elegible,
        "categoria": {"departamento": dep,
                      "categoria": cat,
                      "marca": marca},
        "confianza": (round(confianza, 4)
                      if confianza is not None else None),
        "revisar": revisar,
    })


# ---------------------------------------------------------------------------
# Reconstrucción de filas desde las palabras de Document AI (POST /ocr-parse)
# ---------------------------------------------------------------------------
# La imagen va a Document AI SIN preprocesar. Su texto plano no junta la
# columna de precios con las descripciones, así que las filas se
# reconstruyen desde las posiciones (bbox normalizados 0-1) de las
# palabras: se descarta lo que está fuera de la columna del ticket
# (calculadora, bordes), se estima y corrige la inclinación de las
# líneas, se agrupa por altura y se ordena por x dentro de cada fila.
# Las coordenadas de Document AI ya vienen prácticamente sin
# inclinación: la pendiente estimada suele ser ~0.005. (OJO: estimar la
# pendiente por la mediana de pares de palabras vecinas da ~0.05 y
# ROMPE la reconstrucción; la búsqueda en rejilla por varianza
# intra-fila es la que funciona.)

_PENDIENTES_REJILLA = [round(-0.06 + 0.005 * i, 3) for i in range(25)]


def _agrupar_filas(palabras, tolerancia):
    """Agrupa palabras en filas por su y' corregida.

    palabras: lista de dicts con "y_corr". El centro de la fila es la
    media corriente de las y' que ya entraron; si |y' - centro| <=
    tolerancia la palabra entra en la fila (y el centro se actualiza),
    si no abre una fila nueva. Devuelve listas de índices.
    """
    orden = sorted(range(len(palabras)), key=lambda i: palabras[i]["y_corr"])
    filas = []
    for i in orden:
        y = palabras[i]["y_corr"]
        if filas and abs(y - filas[-1]["centro"]) <= tolerancia:
            filas[-1]["idx"].append(i)
            ys = [palabras[j]["y_corr"] for j in filas[-1]["idx"]]
            filas[-1]["centro"] = sum(ys) / len(ys)
        else:
            filas.append({"idx": [i], "centro": y})
    return [f["idx"] for f in filas]


def _puntaje_filas(palabras, filas):
    """Desviación RMS intra-fila de y' (solo filas de más de 1 palabra).

    La pendiente correcta es la que minimiza este puntaje: con la
    inclinación corregida, las palabras de una misma línea quedan a la
    misma altura. Si no hay ninguna fila de más de 1 palabra, inf.
    """
    suma = 0.0
    n = 0
    for idxs in filas:
        if len(idxs) < 2:
            continue
        ys = [palabras[i]["y_corr"] for i in idxs]
        media = sum(ys) / len(ys)
        for y in ys:
            suma += (y - media) ** 2
            n += 1
    if n == 0:
        return float("inf")
    return (suma / n) ** 0.5


def reconstruir_texto_desde_palabras(words):
    """Reconstruye el texto de un ticket desde las palabras de Document AI.

    Entrada: lista de palabras {"text", "confidence", "bbox":
    {x_min, y_min, x_max, y_max}} con coordenadas normalizadas 0-1.

    Devuelve {"texto": str, "lineas": [{"texto": str, "palabras": [...]}],
    "columna": [x_lo, x_hi], "pendiente": float}. Las "lineas" llevan
    las palabras de origen de cada fila: procesar_ticket las usa para
    la confianza por artículo.
    """
    norm = []
    for w in words or []:
        if not isinstance(w, dict):
            continue
        texto = (w.get("text") or "").strip()
        if not texto:
            continue
        bbox = w.get("bbox") or {}
        try:
            x_min = float(bbox.get("x_min", 0.0))
            x_max = float(bbox.get("x_max", 0.0))
            y_min = float(bbox.get("y_min", 0.0))
            y_max = float(bbox.get("y_max", 0.0))
        except (TypeError, ValueError):
            continue
        norm.append({
            "text": texto,
            "confidence": w.get("confidence"),
            "bbox": bbox,
            "cx": (x_min + x_max) / 2.0,
            "cy": (y_min + y_max) / 2.0,
            "altura": max(0.0, y_max - y_min),
        })
    if not norm:
        return {"texto": "", "lineas": [], "columna": [0.0, 1.0],
                "pendiente": 0.0}

    # 1. Columna del ticket: histograma de centros-x en 20 bins de 0.05.
    # Se toma el bin máximo y se expande a izquierda/derecha mientras el
    # bin tenga >= max(5, 10% del máximo). Lo que queda fuera (la
    # calculadora de la foto, bordes) se descarta.
    hist = [0] * 20
    for p in norm:
        b = min(19, max(0, int(p["cx"] / 0.05)))
        hist[b] += 1
    max_bin = max(range(20), key=lambda b: hist[b])
    umbral = max(5, 0.10 * hist[max_bin])
    lo = max_bin
    while lo > 0 and hist[lo - 1] >= umbral:
        lo -= 1
    hi = max_bin
    while hi < 19 and hist[hi + 1] >= umbral:
        hi += 1
    col_lo = lo * 0.05 - 0.01
    col_hi = (hi + 1) * 0.05 + 0.01
    dentro = [p for p in norm if col_lo <= p["cx"] <= col_hi]
    if not dentro:
        dentro = norm

    # 2. Tolerancia de fila: 0.6 * altura mediana de letra.
    alturas = sorted(p["altura"] for p in dentro if p["altura"] > 0)
    mediana = alturas[len(alturas) // 2] if alturas else 0.01
    tolerancia = 0.6 * mediana

    # 3. Inclinación: búsqueda en rejilla de -0.06 a +0.06 (paso 0.005);
    # para cada pendiente se corrige y' = y - pendiente*x, se agrupan
    # las filas y se puntúa con la desviación RMS intra-fila. En caso
    # de empate gana la pendiente de menor valor absoluto; si no hay
    # filas de más de 1 palabra, pendiente 0.
    mejor_puntaje = None
    mejor_pendiente = 0.0
    for pendiente in _PENDIENTES_REJILLA:
        for p in dentro:
            p["y_corr"] = p["cy"] - pendiente * p["cx"]
        puntaje = _puntaje_filas(dentro, _agrupar_filas(dentro, tolerancia))
        if (mejor_puntaje is None
                or puntaje < mejor_puntaje - 1e-12
                or (abs(puntaje - mejor_puntaje) <= 1e-12
                    and abs(pendiente) < abs(mejor_pendiente))):
            mejor_puntaje = puntaje
            mejor_pendiente = pendiente
    if mejor_puntaje is None or mejor_puntaje == float("inf"):
        mejor_pendiente = 0.0

    # 4. Reagrupar con la mejor pendiente, ordenar por x dentro de cada
    # fila y unir con espacios; las filas se unen con '\n'.
    for p in dentro:
        p["y_corr"] = p["cy"] - mejor_pendiente * p["cx"]
    lineas = []
    for idxs in _agrupar_filas(dentro, tolerancia):
        pals = [dentro[i] for i in sorted(idxs, key=lambda i: dentro[i]["cx"])]
        lineas.append({
            "texto": " ".join(p["text"] for p in pals),
            "palabras": [{"text": p["text"], "confidence": p["confidence"],
                          "bbox": p["bbox"]} for p in pals],
        })
    return {"texto": "\n".join(l["texto"] for l in lineas),
            "lineas": lineas,
            "columna": [round(col_lo, 3), round(col_hi, 3)],
            "pendiente": mejor_pendiente}


def procesar_ticket(texto_ocr, lineas=None):
    """Extrae los datos estructurados de un ticket a partir del texto OCR.

    lineas (opcional): lista alineada con las líneas de texto_ocr, cada
    una {"texto": str, "palabras": [{"text", "confidence", "bbox"}]},
    como devuelve reconstruir_texto_desde_palabras. Solo se usa para la
    confianza por artículo; con texto plano (Tesseract) es None y la
    confianza queda en null.
    """
    ticket = {"fecha": None, "ticket_id": None, "sucursal": None,
              "subtotal": 0.0,
              "iva": 0.0, "total": 0.0, "descuento": 0.0,
              "descuentos": [], "articulos": [],
              "articulos_impresos": None}
    en_articulos = False    # entre el encabezado ARTICULOS y el subtotal
    subtotal_visto = False
    subtotal_leido = False  # la línea de subtotal trajo un número válido
    peso_pendiente = None   # peso (kg) de la línea "X kg @ Y /kg" anterior
    peso_contexto = False   # se vio una línea de peso sin peso legible

    # Confianza media por línea (solo en /ocr-parse, donde cada línea
    # trae sus palabras de Document AI). La clave es la línea
    # normalizada, igual que la que se compara en el bucle.
    confianza_por_linea = {}
    if lineas:
        for l in lineas:
            if not isinstance(l, dict):
                continue
            confs = [p.get("confidence") for p in (l.get("palabras") or [])
                     if isinstance(p, dict)
                     and p.get("confidence") is not None]
            if confs:
                confianza_por_linea[_normalizar_linea(l.get("texto", ""))] = (
                    sum(confs) / len(confs))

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
        if ticket["sucursal"] is None:
            sucursal = _extraer_sucursal(linea)
            if sucursal:
                ticket["sucursal"] = sucursal
        if ticket["articulos_impresos"] is None:
            m = ARTICULOS_IMPRESOS_RE.search(linea)
            if m:
                try:
                    ticket["articulos_impresos"] = int(m.group(1))
                except ValueError:
                    pass
        if "ARTICULO" in linea.upper() and not subtotal_visto:
            en_articulos = True
        m = SUBTOTAL_RE.match(linea)
        if m:
            valor = _num_total(m.group(1))
            if valor is not None:
                ticket["subtotal"] = valor
                subtotal_leido = True
            subtotal_visto = True
            en_articulos = False
            continue
        m = DESCUENTO_RE.match(linea)
        if m:
            valor = _num_total(m.group(1))
            if valor is not None:
                ticket["descuento"] = valor
            continue
        m = TOTAL_RE.match(linea)
        if m:
            valor = _num_total(m.group(1))
            if valor is not None:
                ticket["total"] = valor
            continue
        m = IVA_RE.match(linea)
        if m:
            valor = _num_seguro(m.group(1))
            if valor is not None:
                ticket["iva"] = valor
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
            peso_pendiente = _num_seguro(m.group(1))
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
        elif en_articulos and _tiene_codigo_cerca(linea):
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
            _agregar_articulo(ticket, codigo, descripcion, cantidad, importe,
                              confianza_por_linea.get(linea))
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
    # Campos de cuadre (paso 2): se calculan aquí, en el backend, nunca
    # en el frontend. diferencia_vs_subtotal es null si el ticket no
    # trajo una línea de subtotal válida.
    ticket["articulos_leidos"] = len(ticket["articulos"])
    ticket["suma_articulos"] = round(
        sum(a["importe"] for a in ticket["articulos"]), 2)
    if subtotal_leido:
        ticket["diferencia_vs_subtotal"] = round(
            ticket["suma_articulos"] - ticket["subtotal"], 2)
    else:
        ticket["diferencia_vs_subtotal"] = None
    ticket["cuadra"] = bool(
        ticket["articulos_impresos"] is not None
        and ticket["articulos_leidos"] == ticket["articulos_impresos"]
        and ticket["diferencia_vs_subtotal"] is not None
        and abs(ticket["diferencia_vs_subtotal"]) <= 0.01)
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


# Metas de membresía con nombre: (nombre, meta de reembolso $,
# compras sin IVA requeridas $). La recompensa anual tiene tope de
# $10,000 (antes el tope efectivo era la meta de $1,200).
METAS_MEMBRESIA = (
    ("cuota de ascenso", COSTO_EXTRA_EJECUTIVA, 30000.0),
    ("membresía completa", META_REEMBOLSO_ANUAL, 60000.0),
)


def calcular_membresia(tickets):
    """Acumulados de membresía Ejecutiva sobre una lista de tickets."""
    sin_iva = round(sum(_base_elegible_ticket(t) for t in tickets), 2)
    cashback = min(round(sin_iva * TASA_CASHBACK, 2), TOPE_ANUAL_RECOMPENSA)
    metas = [{
        "nombre": nombre,
        "meta_reembolso": meta_reembolso,
        "requiere_compras_sin_iva": requiere,
        "compras_acumuladas": sin_iva,
        "faltante_compras": round(max(0.0, requiere - sin_iva), 2),
        "faltante_reembolso": round(max(0.0, meta_reembolso - cashback), 2),
        "progreso_porcentaje": round(
            min(100.0, sin_iva / requiere * 100), 2),
    } for nombre, meta_reembolso, requiere in METAS_MEMBRESIA]
    return {
        "compras_totales_sin_iva": sin_iva,
        "cashback_generado": cashback,
        "remanente_para_recuperar_membresia": round(
            max(0.0, COSTO_EXTRA_EJECUTIVA - cashback), 2),
        "progreso_reembolso_ejecutiva_porcentaje": round(
            min(100.0, cashback / META_REEMBOLSO_ANUAL * 100), 2),
        "meta_reembolso_anual": META_REEMBOLSO_ANUAL,
        "costo_extra_ejecutiva": COSTO_EXTRA_EJECUTIVA,
        "tope_anual_recompensa": TOPE_ANUAL_RECOMPENSA,
        "metas": metas,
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
    resumen["sucursal"] = ticket_actual.get("sucursal")
    resumen["descuento"] = ticket_actual.get("descuento", 0.0)
    resumen["descuentos"] = ticket_actual.get("descuentos", [])
    resumen["articulos"] = ticket_actual["articulos"]
    resumen["articulos_impresos"] = ticket_actual.get("articulos_impresos")
    resumen["articulos_leidos"] = ticket_actual.get(
        "articulos_leidos", len(ticket_actual["articulos"]))
    resumen["suma_articulos"] = ticket_actual.get("suma_articulos")
    resumen["diferencia_vs_subtotal"] = ticket_actual.get(
        "diferencia_vs_subtotal")
    resumen["cuadra"] = ticket_actual.get("cuadra", False)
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
