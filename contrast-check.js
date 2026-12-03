#!/usr/bin/env node
/* SocioPlus — ratios de contraste WCAG (dic 2026, cierre de temas).
   Calcula los pares del contrato de tokens en ambos temas y los casos
   extra del panel/catálogo. Umbrales: texto >= 4.5:1, gráfica/bordes/
   foco >= 3:1. Salida con PASS/FAIL por par; exit 1 si algo falla.
   Uso: node contrast-check.js
*/
function lum(hex) {
  const c = hex.replace('#', '');
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(c.slice(i, i + 2), 16) / 255);
  const f = (v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
function ratio(a, b) {
  const [l1, l2] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

const LIGHT = {
  bg: '#F6F7F9', surface: '#FFFFFF', tableHead: '#F6F7F9', border: '#D8DFE8',
  text: '#12233D', text2: '#5A6B80', link: '#005DAA', rowHover: '#E8F1FA',
  success: '#17703F', focus: '#005DAA', primary: '#005DAA', onPrimary: '#FFFFFF',
  reward: '#D3202F',
  chart: ['#0A2E5C', '#005DAA', '#3A84C4', '#0F766E'],
  chartOther: '#5A6B80',
  // 5º matiz reservado (ámbar): fuera de la rampa activa (tope de 4
  // segmentos + Otros); solo se usaría si el tope sube a 5.
  chartFifth: '#B45309',
};
const DARK = {
  bg: '#0A1A2D', surface: '#12284A', tableHead: '#0A1A2D', border: '#2A4670',
  text: '#F6F7F9', text2: '#A9B8CC', link: '#7FB0DB', rowHover: '#1A3560',
  success: '#4CC38A', focus: '#E8F1FA', primary: '#005DAA', onPrimary: '#FFFFFF',
  reward: '#D3202F',
  chart: ['#E8F1FA', '#7FB0DB', '#3A84C4', '#2DD4BF'],
  chartOther: '#8A9BB0',
  // 5º matiz reservado (ámbar): fuera de la rampa activa (tope de 4
  // segmentos + Otros); solo se usaría si el tope sube a 5.
  chartFifth: '#FBBF24',
};

let failures = 0;
function check(theme, fgName, fg, bgName, bg, min) {
  const r = ratio(fg, bg);
  const ok = r >= min;
  if (!ok) failures++;
  console.log(
    `${ok ? 'PASS' : 'FAIL'}  ${theme.padEnd(6)} ${fgName.padEnd(22)} ${fg} sobre ${bgName.padEnd(9)} ${bg}  ${r.toFixed(2)}:1  (mín ${min}:1)`
  );
}

for (const [name, T] of [['claro', LIGHT], ['oscuro', DARK]]) {
  // Texto sobre fondo y superficie (4.5:1).
  check(name, '--sp-text', T.text, '--sp-bg', T.bg, 4.5);
  check(name, '--sp-text', T.text, '--sp-surface', T.surface, 4.5);
  check(name, '--sp-text-2', T.text2, '--sp-bg', T.bg, 4.5);
  check(name, '--sp-text-2', T.text2, '--sp-surface', T.surface, 4.5);
  check(name, '--sp-link', T.link, '--sp-bg', T.bg, 4.5);
  check(name, '--sp-link', T.link, '--sp-surface', T.surface, 4.5);
  check(name, '--sp-success', T.success, '--sp-bg', T.bg, 4.5);
  check(name, '--sp-success', T.success, '--sp-surface', T.surface, 4.5);
  // Blanco sobre primario (botón, 4.5:1).
  check(name, 'blanco', T.onPrimary, '--sp-primary', T.primary, 4.5);
  // Anillo de foco contra su fondo (3:1): sobre superficie y sobre fondo.
  check(name, '--sp-focus', T.focus, '--sp-surface', T.surface, 3);
  check(name, '--sp-focus', T.focus, '--sp-bg', T.bg, 3);
  // Rampa de gráfica contra la superficie (3:1).
  T.chart.forEach((c, i) =>
    check(name, `--sp-chart-${i + 1}`, c, '--sp-surface', T.surface, 3));
  check(name, '--sp-chart-other', T.chartOther, '--sp-surface', T.surface, 3);
  // 5º matiz reservado (ámbar): se verifica aunque no esté en la rampa
  // activa, para dejar constancia de que pasaría si el tope sube a 5.
  check(name, '--sp-chart-5 (reserva)', T.chartFifth, '--sp-surface', T.surface, 3);
}

// Banner oscuro (demo/offline en oscuro: texto --sp-text sobre --sp-row-hover;
// en claro: #0A2E5C sobre #E8F1FA). Texto 4.5:1.
check('claro', 'banner #0A2E5C', '#0A2E5C', 'banner-bg', '#E8F1FA', 4.5);
check('oscuro', 'banner --sp-text', DARK.text, 'banner-bg', DARK.rowHover, 4.5);

// Extras informativos (no forman parte del contrato mínimo; se reportan):
// - rojo de error sobre superficie (texto de error y borde de .panel-error).
check('claro', 'EXTRA --sp-reward', LIGHT.reward, '--sp-surface', LIGHT.surface, 4.5);
check('oscuro', 'EXTRA --sp-reward', DARK.reward, '--sp-surface', DARK.surface, 4.5);
// - borde --sp-border sobre superficie (3:1).
check('claro', 'EXTRA --sp-border', LIGHT.border, '--sp-surface', LIGHT.surface, 3);
check('oscuro', 'EXTRA --sp-border', DARK.border, '--sp-surface', DARK.surface, 3);
// - catálogo: borde de fila seleccionada --sp-link sobre tinte oscuro.
check('oscuro', 'EXTRA catálogo sel.', DARK.link, 'tinte', '#16385C', 3);
// - catálogo (lo que habría dado --sp-border ahí, para documentar la decisión).
check('oscuro', 'EXTRA catálogo sel. si --sp-border', DARK.border, 'tinte', '#16385C', 3);
// - cabecera navy del panel: blanco sobre #0A2E5C (ambos temas).
check('ambos', 'EXTRA blanco', '#FFFFFF', 'navy header', '#0A2E5C', 4.5);
// - sección .panel-dark: borde --sp-border sobre página oscura (3:1).
check('oscuro', 'EXTRA borde .panel-dark', DARK.border, '--sp-bg', DARK.bg, 3);
// - ProgressBar tono por defecto en oscuro (desviación conocida): relleno
//   #005DAA sobre pista tinte #16385C (3:1).
check('oscuro', 'EXTRA ProgressBar relleno', '#005DAA', 'pista tinte', '#16385C', 3);

console.log(failures === 0 ? '\nTODO PASA' : `\n${failures} PAR(ES) POR DEBAJO DEL MÍNIMO`);
process.exit(failures === 0 ? 0 : 1);
