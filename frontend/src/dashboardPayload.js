// Datos del dashboard de SocioPlus.
// Porta las reglas de ocr_processor.py (Python) a JavaScript.
// Consumen este modulo los equipos de Panel y Catalogo.

export const MEMBERSHIP = {
  cashbackRate: 0.02,
  extraCost: 600,
  annualCap: 1200,
  annualMax: 10000
};

/* Rampa de la dona "¿En qué gastas?" por tema (spec sistema de dos
   temas). Matices diversos, sin rojo ni verde. REGLA (Daniel, dic
   2026): máximo 4 segmentos de color + "Otros" (todo lo menor al 3%
   del total del nivel y, si hay más de 4 categorías, las restantes
   más allá de las 4 mayores van a "Otros"; la agrupación vive en
   groupSegments() de components/DonutChart.jsx).
   DISCREPANCIA: la lista aprobada trae 5 colores para un tope de 4
   segmentos. Se implementan los 4 PRIMEROS en el orden dado; el 5º
   (ámbar #B45309 claro / #FBBF24 oscuro) queda guardado en
   DONUT_FIFTH_* solo para el caso de que el tope suba a 5.
   Contraste verificado con contrast-check.js (mínimo 3:1 contra la
   superficie del tema). RAMPA CLARA vs #FFFFFF: #0A2E5C 13.48:1,
   #005DAA 6.67:1, #3A84C4 3.98:1, #0F766E 5.47:1, ámbar #B45309
   5.02:1, Otros #5A6B80 5.46:1 — los 5 matices pasan SIN ajuste.
   RAMPA OSCURA vs #12284A: #E8F1FA 12.88:1, #7FB0DB 6.40:1, #3A84C4
   3.70:1, #2DD4BF 7.90:1, ámbar #FBBF24 8.81:1, Otros #8A9BB0 5.18:1.
   DONUT_COLORS / OTHER_COLOR quedan como alias de la rampa clara
   para no romper otros usos. */
export const DONUT_COLORS_LIGHT = ["#0A2E5C", "#005DAA", "#3A84C4", "#0F766E"];
export const DONUT_COLORS_DARK = ["#E8F1FA", "#7FB0DB", "#3A84C4", "#2DD4BF"];
export const OTHER_COLOR_LIGHT = "#5A6B80";
export const OTHER_COLOR_DARK = "#8A9BB0";
/* 5º matiz reservado (ámbar): NO forma parte de la rampa activa con
   tope de 4 segmentos; solo se usaría si el tope sube a 5. Ratios:
   #B45309 5.02:1 vs #FFFFFF; #FBBF24 8.81:1 vs #12284A. */
export const DONUT_FIFTH_LIGHT = "#B45309";
export const DONUT_FIFTH_DARK = "#FBBF24";
export const DONUT_COLORS = DONUT_COLORS_LIGHT;
export const OTHER_COLOR = OTHER_COLOR_LIGHT;
/* Superficie de la tarjeta por tema: el trazo entre segmentos de la
   dona usa este valor (no blanco fijo), para que el corte se vea en
   ambos temas. */
export const SURFACE_COLOR_LIGHT = "#FFFFFF";
export const SURFACE_COLOR_DARK = "#12284A";

const REGLAS_CATEGORIA = [
  [["TELEVISOR", "PANTALLA", "TV "], ["Electrónicos", "Televisores"]],
  [["CELULAR", "SMARTPHONE"], ["Electrónicos", "Celulares"]],
  [["LAPTOP", "COMPUTADORA", "TABLET"], ["Electrónicos", "Computadoras"]],
  [["AUDIFONO", "BOCINA", "PARLANTE"], ["Electrónicos", "Audio"]],
  [["LECHE", "YOGHURT", "YOGURT", "QUESO", "MANTEQUILLA"], ["Alimentos", "Lácteos"]],
  [["PAN ", "PANQUE", "BOLLO", "TORTILLA"], ["Alimentos", "Panadería"]],
  [["POLLO", "CARNE", "RES ", "CERDO", "SALMON", "PESCADO"], ["Alimentos", "Carnes y Pescados"]],
  [["HUEVO", "ARROZ", "ACEITE", "AZUCAR", "HARINA", "FRIJOL", "PASTA"], ["Alimentos", "Despensa"]],
  [["DETERGENTE", "JABON", "CLORO", "SUAVIZANTE", "LIMPIADOR"], ["Limpieza", "Limpieza del hogar"]],
  [["PAPEL HIGIENICO", "SERVILLETA", "TOALLA"], ["Hogar", "Papel y desechables"]],
  [["AGUA ", "REFRESCO", "JUGO"], ["Alimentos", "Bebidas"]]
];

const MARCAS_CONOCIDAS = [
  "KIRKLAND", "SAMSUNG", "LG", "APPLE", "SONY", "HP", "LENOVO", "JBL",
  "LALA", "BIMBO", "ARIEL", "CLORALEN", "COLGATE", "NESTLE", "COCA-COLA",
  "MARINELA", "GAMESA", "LA COSTEÑA"
];

const EXCLUSIONES_ELEGIBLE = ["GASOLINA", "SEGURO", "MEMBRESIA", "MEMBRESÍA"];

// Redondeo a 2 decimales con el mismo resultado que round(x, 2) de Python
// para los valores del contrato (p. ej. 21.81, no 21.82).
function round2(n) {
  const value = Number(n) || 0;
  return Number(value.toFixed(2));
}

function toNumber(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function capitalizeMarca(marca) {
  if (marca === "LG") return "LG";
  return marca.charAt(0) + marca.slice(1).toLowerCase();
}

export function classifyItem(descripcion) {
  const texto = ` ${String(descripcion || "").toUpperCase()} `;
  let departamento = "General";
  let categoria = "Otros";
  for (const [palabras, [dep, cat]] of REGLAS_CATEGORIA) {
    if (palabras.some((p) => texto.includes(p.trim()))) {
      departamento = dep;
      categoria = cat;
      break;
    }
  }
  let marca = "Sin marca";
  for (const m of MARCAS_CONOCIDAS) {
    if (texto.includes(m)) {
      marca = capitalizeMarca(m);
      break;
    }
  }
  return { departamento, categoria, marca };
}

function isElegible(descripcion) {
  const texto = String(descripcion || "").toUpperCase();
  return !EXCLUSIONES_ELEGIBLE.some((e) => texto.includes(e));
}

// Convierte "DD/MM/YYYY" o ISO a marca de tiempo para ordenar por fecha.
function parseFecha(fecha) {
  if (!fecha) return 0;
  if (fecha instanceof Date) return fecha.getTime();
  const s = String(fecha).trim();
  const ddmmyyyy = s.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  if (ddmmyyyy) {
    return new Date(Number(ddmmyyyy[3]), Number(ddmmyyyy[2]) - 1, Number(ddmmyyyy[1])).getTime();
  }
  const parsed = Date.parse(s);
  return Number.isNaN(parsed) ? 0 : parsed;
}

function formatFechaDDMMAAAA(fecha) {
  if (!fecha) return "";
  if (fecha instanceof Date && !Number.isNaN(fecha.getTime())) {
    const d = String(fecha.getDate()).padStart(2, "0");
    const m = String(fecha.getMonth() + 1).padStart(2, "0");
    return `${d}/${m}/${fecha.getFullYear()}`;
  }
  const s = String(fecha).trim();
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(s)) return s;
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[3]}/${iso[2]}/${iso[1]}`;
  const parsed = Date.parse(s);
  if (!Number.isNaN(parsed)) {
    const d = new Date(parsed);
    const day = String(d.getDate()).padStart(2, "0");
    const month = String(d.getMonth() + 1).padStart(2, "0");
    return `${day}/${month}/${d.getFullYear()}`;
  }
  return s;
}

function normalizeArticulo(item) {
  const raw = item || {};
  const descripcion = raw.descripcion ?? raw.description ?? "";
  const cantidad = toNumber(raw.cantidad ?? raw.quantity, 1) || 1;
  const importeRaw = raw.importe ?? raw.amount ?? raw.Importe;
  const precioRaw = raw.precio_unitario ?? raw.unitPrice ?? raw.valorUnitario ?? raw.ValorUnitario;
  let importe = toNumber(importeRaw, NaN);
  let precioUnitario = toNumber(precioRaw, NaN);
  if (!Number.isFinite(importe) && Number.isFinite(precioUnitario)) {
    importe = round2(precioUnitario * cantidad);
  }
  if (!Number.isFinite(precioUnitario) && Number.isFinite(importe)) {
    precioUnitario = round2(importe / cantidad);
  }
  if (!Number.isFinite(importe)) importe = 0;
  if (!Number.isFinite(precioUnitario)) precioUnitario = 0;
  return {
    codigo: String(raw.codigo ?? raw.code ?? raw.Codigo ?? ""),
    descripcion: String(descripcion),
    cantidad,
    precio_unitario: round2(precioUnitario),
    importe: round2(importe)
  };
}

export function normalizeTicket(raw) {
  const t = raw || {};
  const articulos = (t.articulos ?? t.items ?? t.conceptos ?? []).map(normalizeArticulo);
  let subtotal = toNumber(t.subtotal ?? t.SubTotal, NaN);
  let iva = toNumber(t.iva ?? t.IVA ?? t.tax, NaN);
  let total = toNumber(t.total ?? t.Total, NaN);
  if (!Number.isFinite(subtotal) && articulos.length > 0) {
    subtotal = round2(articulos.reduce((s, a) => s + a.importe, 0));
  }
  if (!Number.isFinite(subtotal)) {
    subtotal = toNumber(t.eligibleAmount ?? t.eligible_amount, NaN);
  }
  if (!Number.isFinite(subtotal)) subtotal = 0;
  if (!Number.isFinite(iva) && Number.isFinite(total) && total !== 0) {
    iva = round2(total - subtotal);
  }
  if (!Number.isFinite(iva)) iva = 0;
  if (!Number.isFinite(total)) total = round2(subtotal + iva);
  const fechaRaw = t.fecha ?? t.date ?? t.Fecha ?? "";
  return {
    fecha: formatFechaDDMMAAAA(fechaRaw),
    ticket_id: String(t.ticket_id ?? t.ticketId ?? t._id ?? t.id ?? ""),
    subtotal: round2(subtotal),
    iva: round2(iva),
    total: round2(total),
    articulos
  };
}

export function getItemizedDemoTickets() {
  return [
    {
      fecha: "02/12/2026",
      ticket_id: "881234",
      subtotal: 12561.0,
      iva: 1966.08,
      total: 14527.08,
      articulos: [
        { codigo: "7654321", descripcion: "SAMSUNG TELEVISOR 55 PULGADAS", cantidad: 1, precio_unitario: 11999.0, importe: 11999.0 },
        { codigo: "1234567", descripcion: "KIRKLAND LECHE ENTERA 1L", cantidad: 6, precio_unitario: 31.5, importe: 189.0 },
        { codigo: "2345678", descripcion: "BIMBO PAN BLANCO", cantidad: 2, precio_unitario: 42.0, importe: 84.0 },
        { codigo: "3456789", descripcion: "ARIEL DETERGENTE 5KG", cantidad: 1, precio_unitario: 289.0, importe: 289.0 }
      ]
    },
    {
      fecha: "28/11/2026",
      ticket_id: "879001",
      subtotal: 528.0,
      iva: 60.64,
      total: 588.64,
      articulos: [
        { codigo: "4567890", descripcion: "KIRKLAND PAPEL HIGIENICO 30 ROLLOS", cantidad: 1, precio_unitario: 379.0, importe: 379.0 },
        { codigo: "5678901", descripcion: "POLLO ROSTIZADO", cantidad: 1, precio_unitario: 149.0, importe: 149.0 }
      ]
    }
  ];
}

function buildJerarquia(tickets) {
  const arbol = new Map();
  for (const ticket of tickets) {
    for (const articulo of ticket.articulos || []) {
      const { departamento, categoria, marca } = classifyItem(articulo.descripcion);
      if (!arbol.has(departamento)) arbol.set(departamento, new Map());
      const cats = arbol.get(departamento);
      if (!cats.has(categoria)) cats.set(categoria, new Map());
      const marcas = cats.get(categoria);
      marcas.set(marca, round2((marcas.get(marca) || 0) + articulo.importe));
    }
  }
  const byTotalDesc = (a, b) => b.total - a.total || String(a.key).localeCompare(String(b.key));
  const departamentos = [...arbol.entries()].map(([departamento, cats]) => {
    const categorias = [...cats.entries()]
      .map(([categoria, marcas]) => ({
        key: categoria,
        categoria,
        total: round2([...marcas.values()].reduce((s, v) => s + v, 0)),
        marcas: [...marcas.entries()]
          .map(([marca, total]) => ({ key: marca, marca, total: round2(total) }))
          .sort(byTotalDesc)
          .map(({ marca, total }) => ({ marca, total }))
      }))
      .sort(byTotalDesc)
      .map(({ categoria, total, marcas }) => ({ categoria, total, marcas }));
    const total = round2(categorias.reduce((s, c) => s + c.total, 0));
    return { key: departamento, departamento, total, categorias };
  });
  return departamentos
    .sort(byTotalDesc)
    .map(({ departamento, total, categorias }) => ({ departamento, total, categorias }));
}

export function buildDashboardPayload(tickets) {
  const list = (Array.isArray(tickets) ? tickets : []).map(normalizeTicket);
  const ordenados = [...list].sort((a, b) => parseFecha(b.fecha) - parseFecha(a.fecha));
  const ultimo = ordenados[0] || {
    fecha: "",
    ticket_id: "",
    subtotal: 0,
    iva: 0,
    total: 0,
    articulos: []
  };
  const resumen_ticket = {
    fecha: ultimo.fecha,
    ticket_id: ultimo.ticket_id,
    subtotal: ultimo.subtotal,
    iva: ultimo.iva,
    total: ultimo.total,
    articulos: (ultimo.articulos || []).map((a) => ({
      ...a,
      elegible: isElegible(a.descripcion),
      categoria: classifyItem(a.descripcion)
    }))
  };

  const sinIva = round2(
    list.reduce(
      (sum, t) =>
        sum +
        (t.articulos || []).reduce(
          (s, a) => s + (isElegible(a.descripcion) ? a.importe : 0),
          0
        ),
      0
    )
  );
  const cashback = round2(sinIva * MEMBERSHIP.cashbackRate);
  const membresia_y_cashback = {
    compras_totales_sin_iva: sinIva,
    cashback_generado: cashback,
    remanente_para_recuperar_membresia: round2(
      Math.max(0, MEMBERSHIP.extraCost - cashback)
    ),
    progreso_reembolso_ejecutiva_porcentaje: round2(
      Math.min(100, (cashback / MEMBERSHIP.annualCap) * 100)
    ),
    meta_reembolso_anual: MEMBERSHIP.annualCap,
    costo_extra_ejecutiva: MEMBERSHIP.extraCost
  };

  return {
    resumen_ticket,
    membresia_y_cashback,
    gastos_por_categoria_jerarquica: buildJerarquia(list)
  };
}

// Misma deteccion de demo que services/api.js: solo existe en builds de
// pruebas y solo se activa con el indicador guardado en el navegador.
const DEMO_ENABLED = import.meta.env?.VITE_DEMO_MODE === "true";

function isDemoActive() {
  if (!DEMO_ENABLED) return false;
  try {
    return (
      typeof window !== "undefined" &&
      window.localStorage.getItem("demo") === "1"
    );
  } catch {
    return false;
  }
}

export async function fetchDashboardTickets() {
  if (isDemoActive()) return getItemizedDemoTickets();
  const { default: api } = await import("./services/api.js");
  const { data } = await api.get("/tickets");
  const list = Array.isArray(data) ? data : [];
  return list.map(normalizeTicket);
}

export function formatMoney(n) {
  return new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: "MXN"
  }).format(toNumber(n, 0));
}

const MESES_CORTO = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

export function formatDateShort(fecha) {
  if (!fecha) return "";
  if (fecha instanceof Date && !Number.isNaN(fecha.getTime())) {
    return `${fecha.getDate()} de ${MESES_CORTO[fecha.getMonth()]} de ${fecha.getFullYear()}`;
  }
  const s = String(fecha).trim();
  const ddmmyyyy = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (ddmmyyyy) {
    return `${Number(ddmmyyyy[1])} de ${MESES_CORTO[Number(ddmmyyyy[2]) - 1]} de ${ddmmyyyy[3]}`;
  }
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) {
    return `${Number(iso[3])} de ${MESES_CORTO[Number(iso[2]) - 1]} de ${iso[1]}`;
  }
  const parsed = Date.parse(s);
  if (!Number.isNaN(parsed)) {
    const d = new Date(parsed);
    return `${d.getDate()} de ${MESES_CORTO[d.getMonth()]} de ${d.getFullYear()}`;
  }
  return s;
}
