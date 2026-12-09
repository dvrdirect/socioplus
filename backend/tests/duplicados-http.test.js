/* Prueba HTTP de duplicados y de /summary con MongoDB en memoria.
   No toca producción: la base vive y muere dentro de este test.
   Monta el router real de tickets con un auth de pruebas (JWT firmado
   con el secreto de pruebas) y usa los JSON reales del canary. */
'use strict';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const express = require('express');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const { MongoMemoryServer } = require('mongodb-memory-server');

process.env.JWT_SECRET = 'secreto-de-pruebas';

const ticketsRouter = require('../routes/tickets');

function cargar(nombre) {
  return JSON.parse(
    fs.readFileSync(path.join(__dirname, 'fixtures', nombre), 'utf8')
  );
}

// Mismo mapeo que tickets.test.js (espejo de buildReviewFromOcrParse).
function reviewDesdeOcr(ocr) {
  const t = ocr.ticket || {};
  return {
    source: 'foto',
    // La fecha del OCR viene en M/D/YYYY ("12/27/2025", "4/04/2026"):
    // aquí va el ISO que mandaría el frontend tras normalizarla.
    date: (() => {
      const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(String(t.fecha || ''));
      if (!m) return new Date().toISOString();
      return new Date(
        Date.UTC(Number(m[3]), Number(m[1]) - 1, Number(m[2]), 12)
      ).toISOString();
    })(),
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

describe('POST /api/tickets y duplicados (MongoDB en memoria)', () => {
  let mongo;
  let server;
  let base;
  let token;

  before(async () => {
    mongo = await MongoMemoryServer.create();
    await mongoose.connect(mongo.getUri());
    const app = express();
    app.use(express.json());
    // El middleware de auth real, con el secreto de pruebas.
    app.use('/api/tickets', require('../middleware/auth'));
    app.use('/api/tickets', ticketsRouter);
    server = await new Promise((resolve) => {
      const s = app.listen(0, () => resolve(s));
    });
    base = `http://127.0.0.1:${server.address().port}/api/tickets`;
    const userId = new mongoose.Types.ObjectId();
    token = jwt.sign({ id: userId.toString() }, process.env.JWT_SECRET);
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await mongoose.disconnect();
    await mongo.stop();
  });

  async function post(body, extraHeaders = {}) {
    const res = await fetch(base, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        ...extraHeaders
      },
      body: JSON.stringify(body)
    });
    return { status: res.status, body: await res.json() };
  }

  it('T3 se guarda definitivo; el segundo envío es 409; con force pasa', async () => {
    const t3 = reviewDesdeOcr(cargar('t3-ocr.json'));
    const primero = await post(t3);
    assert.equal(primero.status, 201, JSON.stringify(primero.body));
    assert.equal(primero.body.provisional, false);
    assert.equal(primero.body.estadoCuadre, 'cuadra');
    assert.equal(primero.body.eligibleAmount, 2614.34);

    const segundo = await post(t3);
    assert.equal(segundo.status, 409);
    assert.equal(segundo.body.error, 'DUPLICATE_TICKET');

    const forzado = await post({ ...t3, force: true });
    assert.equal(forzado.status, 201);
  });

  it('T5 se guarda provisional aunque el cliente mande provisional:false', async () => {
    const t5 = reviewDesdeOcr(cargar('t5-ocr.json'));
    t5.provisional = false; // el cliente miente: el backend no le cree
    const res = await post(t5);
    assert.equal(res.status, 201, JSON.stringify(res.body));
    assert.equal(res.body.provisional, true);
    assert.equal(res.body.estadoCuadre, 'revisar_lectura');
    assert.equal(res.body.eligibleAmount, 2117.23);
    const juego = res.body.items.find((i) => i.description === 'JUEGO DE CAMA MAT');
    assert.ok(juego);
    assert.equal(juego.sugerenciaImporte, 1185.63);
    assert.equal(juego.revisar, true);
  });

  it('T2 se guarda provisional y /summary no suma su base a los definitivos', async () => {
    const t2 = reviewDesdeOcr(cargar('t2-ocr.json'));
    const res = await post(t2);
    assert.equal(res.status, 201, JSON.stringify(res.body));
    assert.equal(res.body.provisional, true);
    assert.equal(res.body.eligibleAmount, 2278.46);
    assert.equal(res.body.correcciones.length, 2);
    assert.equal(res.body.correcciones[0].aceptada, false);

    const sumRes = await fetch(`${base}/summary`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    assert.equal(sumRes.status, 200);
    const s = await sumRes.json();
    // Definitivos: T3 (2614.34) + T3 forzado (2614.34). Provisionales:
    // T5 (2117.23) + T2 (2278.46). El cashback sale solo de definitivos.
    assert.equal(s.eligibleTotal, 5228.68);
    assert.equal(s.provisionalEligibleTotal, 4395.69);
    assert.equal(s.provisionalCount, 2);
    assert.equal(s.ticketCount, 4);
    assert.equal(s.reward2pct, 104.57);
  });
});
