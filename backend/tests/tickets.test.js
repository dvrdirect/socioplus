/* Pruebas de integración del backend (Node, sin base de datos salvo el
   test HTTP de duplicados, que usa MongoDB en memoria).
   Los casos usan los JSON reales del canary (T2, T3, T5) y del parser
   (T1), en backend/tests/fixtures/. El mapeo OCR -> cuerpo que manda el
   frontend es el mismo que buildReviewFromOcrParse en
   frontend/src/pages/Tickets.jsx (con los campos nuevos). */
'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ticketsRouter = require('../routes/tickets');

const { calcularProvisional, calcularEligibleAmount, consultaDuplicado } =
  ticketsRouter;

function cargar(nombre) {
  return JSON.parse(
    fs.readFileSync(path.join(__dirname, 'fixtures', nombre), 'utf8')
  );
}

// Mapeo OCR -> lo que manda la pantalla de revisión (mismo que
// buildReviewFromOcrParse en Tickets.jsx, incluidos los campos nuevos).
function reviewDesdeOcr(ocr) {
  const t = ocr.ticket || {};
  return {
    source: 'foto',
    date: t.fecha,
    ticketId: t.ticket_id || '',
    sucursal: t.sucursal || '',
    subtotal: t.subtotal || 0,
    iva: t.iva || 0,
    total: t.total || 0,
    descuento: t.descuento || 0,
    estadoCuadre: t.estado_cuadre || null,
    diferencia: t.diferencia_vs_subtotal ?? null,
    correcciones: (t.correcciones || []).map((c) => ({
      campo: c.campo,
      leido: c.leido,
      valor: c.valor,
      motivo: c.motivo,
      aceptada: false
    })),
    validacionCruzada: t.validacion_cruzada
      ? {
          ok: t.validacion_cruzada.ok,
          diferencia: t.validacion_cruzada.diferencia,
          testigosTotal: t.validacion_cruzada.testigos_total,
          problemas: t.validacion_cruzada.problemas
        }
      : undefined,
    items: (t.articulos || []).map((a) => ({
      description: a.descripcion || '',
      quantity: a.cantidad || 1,
      unitPrice: a.precio_unitario || 0,
      amount: a.importe || 0,
      elegible: a.elegible !== false,
      revisar: a.revisar === true,
      sugerenciaImporte:
        a.sugerencia_importe != null ? a.sugerencia_importe : undefined
    }))
  };
}

describe('calcularProvisional con los JSON reales del canary', () => {
  it('T2: provisional por estado y por correcciones sin confirmar', () => {
    const r = calcularProvisional(reviewDesdeOcr(cargar('t2-ocr.json')));
    assert.equal(r.provisional, true);
    assert.equal(r.revisionManual, false);
    assert.ok(r.motivos.includes('estado_cuadre'));
    assert.ok(r.motivos.includes('correcciones'));
  });

  it('T2 con las correcciones aceptadas sigue provisional por el estado', () => {
    const body = reviewDesdeOcr(cargar('t2-ocr.json'));
    body.correcciones.forEach((c) => {
      c.aceptada = true;
    });
    const r = calcularProvisional(body);
    assert.equal(r.provisional, true);
    assert.ok(!r.motivos.includes('correcciones'));
    assert.ok(r.motivos.includes('estado_cuadre'));
  });

  it('T3: único caso definitivo (AGUACATE elegible en revisar no lo hace provisional)', () => {
    const body = reviewDesdeOcr(cargar('t3-ocr.json'));
    // El fixture trae AGUACATE HASS con revisar=true y elegible=true.
    assert.ok(body.items.some((i) => i.revisar === true));
    const r = calcularProvisional(body);
    assert.deepEqual(r, { provisional: false, revisionManual: false, motivos: [] });
  });

  it('T3 con un artículo NO elegible en revisar sí es provisional', () => {
    const body = reviewDesdeOcr(cargar('t3-ocr.json'));
    body.items[0].elegible = false;
    body.items[0].revisar = true;
    const r = calcularProvisional(body);
    assert.equal(r.provisional, true);
    assert.ok(r.motivos.includes('articulo_no_elegible_en_revision'));
  });

  it('T5: provisional por revisar_lectura (sugerencia 1185.63 sin aplicar)', () => {
    const body = reviewDesdeOcr(cargar('t5-ocr.json'));
    assert.ok(
      body.items.some((i) => i.sugerenciaImporte === 1185.63),
      'la sugerencia de T5 debe viajar en el cuerpo'
    );
    const r = calcularProvisional(body);
    assert.equal(r.provisional, true);
    assert.equal(r.revisionManual, false);
    assert.ok(r.motivos.includes('estado_cuadre'));
  });

  it('T1 con confianzas reales: revisar_lectura (+55.50) es provisional', () => {
    const r = calcularProvisional(reviewDesdeOcr(cargar('t1-ocr.json')));
    assert.equal(r.provisional, true);
    assert.equal(r.revisionManual, false);
  });

  it('T1 ticket_no_cuadra_solo (+55.50): provisional + revisión manual', () => {
    const r = calcularProvisional(reviewDesdeOcr(cargar('t1-nocuadra.json')));
    assert.equal(r.provisional, true);
    assert.equal(r.revisionManual, true);
    assert.ok(r.motivos.includes('no_cuadra_solo'));
  });

  it('T1 tras corregir CORDON BLEU en la revisión: no_cuadra_solo con $55.00 exactos', () => {
    const body = reviewDesdeOcr(cargar('t1-nocuadra.json'));
    // El usuario corrigió el CORDON BLEU (299.99 -> 299.49) y la
    // diferencia quedó en los $55.00 del ticket impreso.
    const cordon = body.items.find((i) => i.description === 'CORDON BLEU');
    assert.ok(cordon, 'CORDON BLEU debe estar en T1');
    cordon.amount = 299.49;
    cordon.unitPrice = 299.49;
    cordon.revisar = false;
    body.diferencia = 55.0;
    const r = calcularProvisional(body);
    assert.equal(r.provisional, true);
    assert.equal(r.revisionManual, true);
  });

  it('ticket_no_cuadra_solo con |diferencia| <= $1.00 no es provisional (umbral)', () => {
    const body = reviewDesdeOcr(cargar('t1-nocuadra.json'));
    body.diferencia = 0.5;
    const r = calcularProvisional(body);
    assert.equal(r.provisional, false);
    assert.equal(r.revisionManual, false);
    // En el borde exacto ($1.00) tampoco: la regla es "mayor que".
    body.diferencia = 1.0;
    assert.equal(calcularProvisional(body).provisional, false);
    body.diferencia = 1.01;
    assert.equal(calcularProvisional(body).provisional, true);
    assert.equal(calcularProvisional(body).revisionManual, true);
  });

  it('validacion_cruzada.ok false hace provisional aunque el estado sea cuadra', () => {
    const body = reviewDesdeOcr(cargar('t3-ocr.json'));
    body.validacionCruzada.ok = false;
    const r = calcularProvisional(body);
    assert.equal(r.provisional, true);
    assert.ok(r.motivos.includes('validacion_cruzada'));
  });

  it('sin estado_cuadre (XML/manual): cuadra si las líneas suman, provisional si no', () => {
    const body = reviewDesdeOcr(cargar('t3-ocr.json'));
    delete body.estadoCuadre;
    delete body.diferencia;
    assert.equal(calcularProvisional(body).provisional, false);
    body.subtotal += 10; // las líneas ya no suman
    const r = calcularProvisional(body);
    assert.equal(r.provisional, true);
    assert.ok(r.motivos.includes('diferencia'));
  });
});

describe('calcularEligibleAmount (regresión con los JSON reales)', () => {
  it('T3: total - IVA = 2614.34', () => {
    const body = reviewDesdeOcr(cargar('t3-ocr.json'));
    assert.equal(
      calcularEligibleAmount({ total: body.total, iva: body.iva, items: body.items }),
      2614.34
    );
  });

  it('T2 con el total reparado: 2643.00 - 364.54 = 2278.46', () => {
    const body = reviewDesdeOcr(cargar('t2-ocr.json'));
    assert.equal(
      calcularEligibleAmount({ total: body.total, iva: body.iva, items: body.items }),
      2278.46
    );
  });
});

describe('consultaDuplicado (ventana por día UTC)', () => {
  it('T3: ventana 2026-04-04 00:00Z a 2026-04-05 00:00Z', () => {
    const body = reviewDesdeOcr(cargar('t3-ocr.json'));
    const dup = consultaDuplicado({
      userId: '507f1f77bcf86cd799439011',
      ticketId: body.ticketId,
      sucursal: body.sucursal,
      date: '2026-04-04T16:42:00.000Z'
    });
    assert.ok(dup);
    assert.equal(dup.query.ticketId, '4872');
    assert.equal(dup.query.sucursal, 'Santa Fe');
    assert.equal(dup.diaInicio.toISOString(), '2026-04-04T00:00:00.000Z');
    assert.equal(dup.diaFin.toISOString(), '2026-04-05T00:00:00.000Z');
  });

  it('sin ticketId no hay comprobación', () => {
    assert.equal(
      consultaDuplicado({
        userId: '507f1f77bcf86cd799439011',
        ticketId: '',
        sucursal: 'Santa Fe',
        date: '2026-04-04T16:42:00.000Z'
      }),
      null
    );
  });

  it('fecha inválida no hay comprobación', () => {
    assert.equal(
      consultaDuplicado({
        userId: '507f1f77bcf86cd799439011',
        ticketId: '4872',
        sucursal: 'Santa Fe',
        date: 'no-es-fecha'
      }),
      null
    );
  });

  it('sucursal vacía se busca como null y se recortan espacios', () => {
    const dup = consultaDuplicado({
      userId: '507f1f77bcf86cd799439011',
      ticketId: '4872',
      sucursal: '  Santa Fe  ',
      date: '2026-04-04T16:42:00.000Z'
    });
    assert.equal(dup.query.sucursal, 'Santa Fe');
    const sinSucursal = consultaDuplicado({
      userId: '507f1f77bcf86cd799439011',
      ticketId: '4872',
      sucursal: '',
      date: '2026-04-04T16:42:00.000Z'
    });
    assert.equal(sinSucursal.query.sucursal, null);
  });
});
