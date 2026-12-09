#!/usr/bin/env python3
"""Medición de latencia intercalada 8000 vs 8001 (PASO 1).
8 corridas por foto (T2, T3, T5), alternando puertos, 5 s entre llamadas.
Guarda cada JSON y reporta mediana, p90 y máximo por lado.
Uso: python3 medir-latencia.py
"""
import json
import os
import statistics
import subprocess
import sys
import time

BASE = os.path.expanduser("~/workspace/costco-pwa/ocr-service")
FOTOS = {
    "T2": os.path.expanduser("~/workspace/user/files/48823_1_hviu.jpg"),
    "T3": os.path.expanduser("~/workspace/user/files/48830_2_uxiq.jpg"),
    "T5": os.path.expanduser("~/workspace/user/files/48844_4_s9go.jpg"),
}
OUT = os.path.join(BASE, "test-canary-2026-12-09")
PUERTOS = (8000, 8001)
CORRIDAS_POR_FOTO = 8
PAUSA_S = 5


def p90(vals):
    if not vals:
        return None
    s = sorted(vals)
    # percentil 90 por interpolación lineal (definición estándar)
    k = (len(s) - 1) * 0.9
    f = int(k)
    c = min(f + 1, len(s) - 1)
    return round(s[f] + (s[c] - s[f]) * (k - f), 3)


def una_llamada(puerto, foto, nombre_salida):
    t0 = time.time()
    r = subprocess.run(
        ["curl", "-s", "-m", "130", "-w", "\n%{http_code}",
         "-F", f"file=@{foto}",
         f"http://34.56.126.3:{puerto}/ocr-parse"],
        capture_output=True, text=True, timeout=140)
    dt = round(time.time() - t0, 3)
    cuerpo, _, codigo = r.stdout.rpartition("\n")
    try:
        datos = json.loads(cuerpo)
    except Exception:
        datos = {}
    if r.returncode == 0 and codigo.strip() == "200" and datos:
        with open(os.path.join(OUT, nombre_salida), "w") as f:
            json.dump(datos, f)
    t = (datos.get("ticket") or {})
    return {
        "puerto": puerto, "segundos": dt, "http": codigo.strip(),
        "diferencia": t.get("diferencia_vs_subtotal"),
        "cuadra": t.get("cuadra"),
        "estado": t.get("estado_cuadre"),
        "provisional": ((datos.get("payload") or {})
                        .get("membresia_y_cashback") or {}).get("provisional"),
    }


def main():
    resultados = {8000: [], 8001: []}
    for nombre, foto in FOTOS.items():
        print(f"== {nombre} ({os.path.basename(foto)}) ==", flush=True)
        for i in range(CORRIDAS_POR_FOTO):
            puerto = PUERTOS[i % 2]
            salida = (f"lat-{nombre}-{i+1}-p{puerto}.json")
            res = una_llamada(puerto, foto, salida)
            if res["http"] == "200":
                resultados[puerto].append(res["segundos"])
            print(f"  corrida {i+1} puerto {puerto}: {res['segundos']} s "
                  f"HTTP {res['http']} dif={res['diferencia']} "
                  f"cuadra={res['cuadra']} estado={res['estado']} "
                  f"prov={res['provisional']}", flush=True)
            if i < CORRIDAS_POR_FOTO - 1:
                time.sleep(PAUSA_S)
    print("\n== RESUMEN (n=4 por puerto y foto; n=12 por puerto en total) ==")
    for puerto in PUERTOS:
        vals = resultados[puerto]
        print(f"puerto {puerto}: n={len(vals)} mediana={statistics.median(vals) if vals else None} "
              f"p90={p90(vals)} max={max(vals) if vals else None} "
              f"valores={sorted(vals)}")
    # Por foto y puerto
    print("\n== POR FOTO ==")
    # (recalculado desde los archivos guardados no es necesario; el
    # resumen por puerto ya está. Se deja el detalle en la salida.)


if __name__ == "__main__":
    sys.exit(main())
