import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../services/api.js';
import Notice from '../components/Notice.jsx';
import ProgressBar from '../components/ProgressBar.jsx';
import { APP_NAME } from '../config.js';

/* Pantalla definitiva "Revisa tu ticket" (dic 2026).
   Nunca muestra texto crudo del OCR: todo lo que se ve sale de los
   campos estructurados de /ocr-parse (o del XML parseado en el
   navegador) y se edita antes de guardar.
   - Encabezado editable: sucursal, fecha y Total.
   - Banner de cuadre con los valores reales (articulos_leidos,
     articulos_impresos, diferencia_vs_subtotal).
   - Tarjeta de membresía: cashback de este ticket + las dos metas
     (cuota de ascenso $600 / membresía completa $1,200) con el
     acumulado de GET /api/tickets/summary + este ticket. Si el resumen
     falla, usa las metas del payload de /ocr-parse.
   - Lista de artículos con edición por fila, alta y baja; cada cambio
     recalcula suma y cuadre al instante (todo es estado derivado).
   - Guardado con confirmación si no cuadra y aviso de duplicado (409
     DUPLICATE_TICKET) con opción de forzar.
   Props: review (objeto construido en Tickets.jsx), summary (resultado
   de GET /api/tickets/summary o null), onRetake (volver a la captura),
   onSaved (el ticket ya quedó guardado: el padre recarga la lista). */

function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

function toMoney(n) {
  return new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(
    Number(n) || 0
  );
}

// "DD/MM/YYYY" -> "YYYY-MM-DD" (para <input type="date">).
function toInputDate(fecha) {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(fecha || '').trim());
  return m ? `${m[3]}-${m[2]}-${m[1]}` : '';
}

// "YYYY-MM-DD" -> "DD/MM/YYYY".
function fromInputDate(value) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || '').trim());
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
}

// "DD/MM/YYYY" -> ISO para el backend; hoy si no hay fecha válida.
function toISODate(fecha) {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(String(fecha || '').trim());
  if (m) {
    const d = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
    if (!Number.isNaN(d.getTime())) return d.toISOString();
  }
  return new Date().toISOString();
}

function categoryText(categoria) {
  if (!categoria) return '';
  return [categoria.departamento, categoria.categoria, categoria.marca]
    .filter((p) => String(p || '').trim() !== '')
    .join(' / ');
}

function parseCategoryText(text) {
  const parts = String(text || '')
    .split('/')
    .map((p) => p.trim());
  return {
    departamento: parts[0] || '',
    categoria: parts[1] || '',
    marca: parts[2] || ''
  };
}

function formatFechaCorta(fecha) {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(fecha || '').trim());
  if (!m) return String(fecha || '—');
  const meses = [
    'ene', 'feb', 'mar', 'abr', 'may', 'jun',
    'jul', 'ago', 'sep', 'oct', 'nov', 'dic'
  ];
  return `${Number(m[1])} ${meses[Number(m[2]) - 1] || ''} ${m[3]}`;
}

export default function TicketReview({ review, summary, onRetake, onSaved }) {
  const [sucursal, setSucursal] = useState(review.sucursal || '');
  const [fecha, setFecha] = useState(review.fecha || '');
  const [total, setTotal] = useState(round2(review.total || 0));
  const [subtotal, setSubtotal] = useState(round2(review.subtotal || 0));
  const [iva, setIva] = useState(round2(review.iva || 0));
  const [descuento, setDescuento] = useState(round2(review.descuento || 0));
  const [items, setItems] = useState(review.items || []);
  const [articulosImpresos] = useState(review.articulosImpresos ?? null);
  const [editingField, setEditingField] = useState(null); // 'sucursal' | 'fecha' | 'total'
  const [editing, setEditing] = useState(null); // { index } | { add: true } | null
  const [draft, setDraft] = useState(null);
  const [showConfirm, setShowConfirm] = useState(false);
  const [duplicate, setDuplicate] = useState(null); // { message, existingTicketId }
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [savedSummary, setSavedSummary] = useState(null);
  // Correcciones del OCR al encabezado: el usuario las acepta (o las
  // edita con los campos de totales) en esta pantalla. Mientras una
  // siga sin confirmar, el ticket es provisional.
  const [correcciones, setCorrecciones] = useState(review.correcciones || []);

  // --- Todo derivado del estado: se recalcula al instante en cada
  // edición, alta o baja, sin recargar la página. ---
  const sumaArticulos = useMemo(
    () => round2(items.reduce((s, it) => s + (Number(it.importe) || 0), 0)),
    [items]
  );
  const articulosLeidos = items.length;
  // Diferencia viva: suma de artículos − cupones − subtotal (neta,
  // como la del OCR). Sin restar cupones, T2 mostraría $498.96 en vez
  // de los $100.00 reales.
  const diferencia = useMemo(
    () =>
      round2(
        sumaArticulos - (Number(review.descuentosTotal) || 0) - (Number(subtotal) || 0)
      ),
    [sumaArticulos, subtotal, review.descuentosTotal]
  );
  const cuadra = useMemo(() => {
    if (articulosImpresos == null) {
      return articulosLeidos > 0 && Math.abs(diferencia) <= 0.01;
    }
    return articulosLeidos === articulosImpresos && Math.abs(diferencia) <= 0.01;
  }, [articulosLeidos, articulosImpresos, diferencia]);

  // Estado de cuadre que se muestra: el del OCR ("cuadra" |
  // "revisar_lectura" | "ticket_no_cuadra_solo") mientras las ediciones
  // no lo cambien; si el usuario corrige y las líneas ya suman, pasa
  // a "cuadra". Sin estado del OCR (XML/manual) se deriva del cuadre.
  const estadoVisible = cuadra
    ? 'cuadra'
    : review.estadoCuadre || 'revisar_lectura';

  // ¿La recompensa de este ticket es provisional? Misma semántica que
  // el backend (que la recalcula al guardar y nunca confía en este
  // cálculo): estado distinto de "cuadra", correcciones sin confirmar,
  // validación cruzada fallida, o un artículo NO elegible en revisión.
  const correccionesPendientes = correcciones.filter((c) => c.aceptada !== true);
  const motivosProvisional = useMemo(() => {
    const motivos = [];
    if (estadoVisible === 'ticket_no_cuadra_solo') {
      motivos.push('este ticket no suma por sí mismo');
    } else if (estadoVisible !== 'cuadra') {
      motivos.push('la lectura puede tener errores');
    }
    if (correccionesPendientes.length > 0) {
      motivos.push('hay correcciones del OCR sin confirmar');
    }
    if (review.validacionCruzada && review.validacionCruzada.ok === false) {
      motivos.push('la validación cruzada del encabezado falló');
    }
    if (items.some((it) => it.revisar === true && it.elegible === false)) {
      motivos.push('un artículo no elegible está marcado para revisar');
    }
    return motivos;
  }, [
    estadoVisible,
    correccionesPendientes.length,
    review.validacionCruzada,
    items
  ]);
  const esProvisional = motivosProvisional.length > 0;

  // Base elegible de ESTE ticket (regla del backend: total − IVA −
  // importes de artículos no elegibles; nunca la suma de artículos).
  const baseElegible = useMemo(() => {
    const noElegibles = items
      .filter((it) => it.elegible === false)
      .reduce((s, it) => s + (Number(it.importe) || 0), 0);
    return Math.max(0, round2((Number(total) || 0) - (Number(iva) || 0) - noElegibles));
  }, [items, total, iva]);
  const cashbackTicket = useMemo(() => round2(baseElegible * 0.02), [baseElegible]);

  // Metas "después de este ticket": acumulado del resumen + este ticket,
  // SALVO que sea provisional: entonces no se suma nada todavía (igual
  // que el backend en /summary) y el aviso de arriba explica por qué.
  // Sin resumen (falló la lectura), se usan las metas del payload de
  // /ocr-parse tal cual (ya incluyen este ticket).
  const goals = useMemo(() => {
    if (summary && Array.isArray(summary.metas) && summary.metas.length > 0) {
      const acumuladoBase = Number(summary.eligibleTotal) || 0;
      const acumuladoRecompensa = Number(summary.reward2pct) || 0;
      const tope = Number(summary.tope_recompensa_anual) || 10000;
      return summary.metas.map((m) => {
        const requiere = Number(m.requiere_compras_sin_iva) || 0;
        const meta = Number(m.meta_reembolso) || 0;
        const comprasDespues = acumuladoBase + (esProvisional ? 0 : baseElegible);
        const recompensaDespues = Math.min(
          tope,
          round2(acumuladoRecompensa + (esProvisional ? 0 : cashbackTicket))
        );
        return {
          nombre: m.nombre,
          meta_reembolso: meta,
          requiere_compras_sin_iva: requiere,
          compras_acumuladas: round2(comprasDespues),
          faltante_compras: Math.max(0, round2(requiere - comprasDespues)),
          faltante_reembolso: Math.max(0, round2(meta - recompensaDespues)),
          progreso_porcentaje:
            requiere > 0
              ? Math.min(100, round2((comprasDespues / requiere) * 100))
              : 0
        };
      });
    }
    if (Array.isArray(review.payloadMetas) && review.payloadMetas.length > 0) {
      return review.payloadMetas.map((m) => ({
        nombre: m.nombre,
        meta_reembolso: Number(m.meta_reembolso) || 0,
        requiere_compras_sin_iva: Number(m.requiere_compras_sin_iva) || 0,
        compras_acumuladas: Number(m.compras_acumuladas) || 0,
        faltante_compras: Math.max(0, Number(m.faltante_compras) || 0),
        faltante_reembolso: Math.max(0, Number(m.faltante_reembolso) || 0),
        progreso_porcentaje: Math.min(100, Number(m.progreso_porcentaje) || 0)
      }));
    }
    return [];
  }, [summary, review.payloadMetas, baseElegible, cashbackTicket, esProvisional]);

  // Estado vacío: el OCR respondió pero no trae nada aprovechable.
  const emptyOcr =
    review.serviceOk && items.length === 0 && !(Number(total) > 0);

  function openEdit(index) {
    const it = items[index];
    setDraft({
      descripcion: it.descripcion || '',
      cantidad: it.cantidad ?? 1,
      precioUnitario: round2(it.precioUnitario || 0),
      importe: round2(it.importe || 0),
      categoriaText: categoryText(it.categoria),
      elegible: it.elegible !== false
    });
    setEditing({ index });
  }

  function openAdd() {
    setDraft({
      descripcion: '',
      cantidad: 1,
      precioUnitario: 0,
      importe: 0,
      categoriaText: '',
      elegible: true
    });
    setEditing({ add: true });
  }

  function applyDraft() {
    if (!draft) return;
    const cantidad = Math.max(1, Math.round(Number(draft.cantidad) || 1));
    const importe = round2(draft.importe);
    const item = {
      id: editing.add ? `nuevo-${Date.now()}` : items[editing.index].id,
      codigo: editing.add ? '' : items[editing.index].codigo || '',
      descripcion: String(draft.descripcion || '').trim(),
      cantidad,
      precioUnitario: round2(importe / cantidad),
      importe,
      elegible: draft.elegible !== false,
      categoria: parseCategoryText(draft.categoriaText),
      confianza: editing.add ? null : items[editing.index].confianza ?? null,
      // Al corregir un renglón a mano el usuario ya lo revisó: se
      // borra la sugerencia del OCR (su decisión manda) y solo queda
      // la marca si el importe sigue sin cuadrar con cantidad × precio.
      sugerenciaImporte: null,
      // Al corregir un renglón, el usuario ya lo revisó: solo queda la
      // marca si el importe sigue sin cuadrar con cantidad × precio.
      revisar: Math.abs(importe - cantidad * round2(importe / cantidad)) > 0.01
    };
    if (editing.add) {
      setItems((prev) => [...prev, item]);
    } else {
      setItems((prev) => prev.map((it, i) => (i === editing.index ? item : it)));
    }
    setEditing(null);
    setDraft(null);
  }

  function deleteEditing() {
    if (!editing || editing.add) return;
    setItems((prev) => prev.filter((_, i) => i !== editing.index));
    setEditing(null);
    setDraft(null);
  }

  // Sugerencia de importe del OCR: NUNCA se aplica sola. Aceptarla pone
  // el importe sugerido (y quita la marca de revisión); dejarla como
  // está conserva el importe leído y la marca.
  function acceptSuggestion(index) {
    setItems((prev) =>
      prev.map((it, i) => {
        if (i !== index || it.sugerenciaImporte == null) return it;
        const importe = round2(it.sugerenciaImporte);
        const cantidad = Math.max(1, Math.round(Number(it.cantidad) || 1));
        return {
          ...it,
          importe,
          precioUnitario: round2(importe / cantidad),
          revisar: false,
          sugerenciaImporte: null
        };
      })
    );
  }

  function dismissSuggestion(index) {
    setItems((prev) =>
      prev.map((it, i) =>
        i === index ? { ...it, sugerenciaImporte: null } : it
      )
    );
  }

  function acceptCorrection(index) {
    setCorrecciones((prev) =>
      prev.map((c, i) => (i === index ? { ...c, aceptada: true } : c))
    );
  }

  // "Editar" una corrección lleva al campo que corrige: el Total al
  // encabezado, el resto a su input de totales.
  function editCorrection(campo) {
    if (campo === 'total') {
      setEditingField('total');
      return;
    }
    const id =
      campo === 'descuento'
        ? 'review-descuento'
        : campo === 'subtotal'
          ? 'review-subtotal'
          : campo === 'iva'
            ? 'review-iva'
            : null;
    if (id) document.getElementById(id)?.focus();
  }

  function campoLabel(campo) {
    if (campo === 'descuento') return 'Descuento';
    if (campo === 'total') return 'Total';
    if (campo === 'subtotal') return 'Subtotal';
    if (campo === 'iva') return 'IVA';
    return campo || 'Campo';
  }

  function mappedItems() {
    return items
      .filter(
        (it) => String(it.descripcion || '').trim() !== '' || (Number(it.importe) || 0) > 0
      )
      .map((it) => {
        const cantidad = Math.max(1, Math.round(Number(it.cantidad) || 1));
        const importe = round2(it.importe);
        return {
          description: String(it.descripcion || '').trim(),
          quantity: cantidad,
          unitPrice: round2(importe / cantidad),
          amount: importe,
          elegible: it.elegible !== false,
          // La marca de revisión viaja al backend: es la que decide si
          // el ticket se guarda provisional (nunca se confía en el flag
          // que manda el cliente, pero el backend necesita el dato).
          revisar: it.revisar === true,
          sugerenciaImporte:
            it.sugerenciaImporte != null ? round2(it.sugerenciaImporte) : undefined
        };
      });
  }

  async function doSave(force) {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      const { data } = await api.post('/tickets', {
        date: toISODate(fecha),
        total: round2(total),
        subtotal: round2(subtotal),
        iva: round2(iva),
        descuento: round2(descuento),
        // El backend lo ignora y lo recalcula; se manda por claridad.
        eligibleAmount: baseElegible,
        items: mappedItems(),
        source: review.source,
        ticketId: review.ticketId || '',
        sucursal: String(sucursal || '').trim(),
        // Campos nuevos del OCR: el backend los guarda tal cual y
        // recalcula `provisional` desde ellos (nunca confía en el flag
        // que manda el cliente). `diferenciaOcr` es la neta de cupones;
        // `diferencia` es la viva (artículos − subtotal).
        estadoCuadre: estadoVisible,
        diferencia: round2(diferencia),
        diferenciaOcr: review.diferenciaOcr ?? undefined,
        correcciones: correcciones.map((c) => ({
          campo: c.campo,
          leido: c.leido,
          valor: c.valor,
          motivo: c.motivo,
          aceptada: c.aceptada === true
        })),
        validacionCruzada: review.validacionCruzada || undefined,
        force: !!force
      });
      let nextSummary = null;
      try {
        const res = await api.get('/tickets/summary');
        nextSummary = res.data;
      } catch {
        nextSummary = null;
      }
      setSavedSummary(nextSummary);
      setDuplicate(null);
      setShowConfirm(false);
      if (onSaved) onSaved(data);
    } catch (err) {
      const status = err?.response?.status;
      const body = err?.response?.data || {};
      if (status === 409 && body.error === 'DUPLICATE_TICKET') {
        setDuplicate({
          message:
            body.message ||
            'Ya guardaste un ticket con este folio, fecha y sucursal.',
          existingTicketId: body.existingTicketId || null
        });
        setShowConfirm(false);
      } else {
        setError(
          'No se pudo guardar el ticket. Revisa tu conexión e inténtalo de nuevo.'
        );
      }
    } finally {
      setSaving(false);
    }
  }

  function handleSaveClick() {
    if (cuadra) {
      doSave(false);
    } else {
      setShowConfirm(true);
    }
  }

  // --- Éxito: resumen de membresía actualizado tras guardar. ---
  if (savedSummary) {
    const metas = Array.isArray(savedSummary.metas) ? savedSummary.metas : [];
    return (
      <div>
        <Notice variant="success">
          <p>
            Ticket guardado en {APP_NAME} por {toMoney(total)}.
          </p>
          <p className="muted">
            Recompensa acumulada: {toMoney(savedSummary.reward2pct)} con{' '}
            {savedSummary.ticketCount} ticket
            {savedSummary.ticketCount === 1 ? '' : 's'} guardado
            {savedSummary.ticketCount === 1 ? '' : 's'}.
          </p>
        </Notice>
        {metas.length > 0 && (
          <div className="card">
            <h3>Tu membresía ahora</h3>
            {metas.map((m) => (
              <div key={m.nombre} className="review-goal">
                <p>
                  <strong>{m.nombre}</strong> · {toMoney(m.meta_reembolso)}
                </p>
                <ProgressBar
                  value={Number(m.compras_acumuladas) || 0}
                  max={Number(m.requiere_compras_sin_iva) || 1}
                  label={`${m.nombre}: ${Number(m.progreso_porcentaje) || 0} por ciento`}
                  valuetext={`${Number(m.progreso_porcentaje) || 0} por ciento`}
                />
                <p className="muted">
                  {Number(m.progreso_porcentaje) || 0}% · faltan{' '}
                  {toMoney(m.faltante_compras)} en compras
                </p>
              </div>
            ))}
          </div>
        )}
        <p>
          <Link to="/panel">Ver mi panel</Link>
        </p>
        <p>
          <button type="button" className="btn-secondary" onClick={onRetake}>
            Agregar otro ticket
          </button>
        </p>
      </div>
    );
  }

  // --- Estado vacío: no mostrar basura del OCR. ---
  if (emptyOcr) {
    return (
      <div className="card" style={{ textAlign: 'center' }}>
        <p>
          <strong>No se alcanzó a leer el ticket. Prueba con luz pareja y el papel lo
          más plano posible.</strong>
        </p>
        <p>
          <button type="button" onClick={onRetake}>
            Volver a tomar foto
          </button>
        </p>
      </div>
    );
  }

  // Estado de cuadre en lenguaje claro, en los tres casos del OCR.
  const bannerText =
    estadoVisible === 'cuadra'
      ? articulosImpresos != null
        ? `Cuadra · ${articulosLeidos} de ${articulosImpresos} artículos`
        : `Cuadra · ${articulosLeidos} artículo${articulosLeidos === 1 ? '' : 's'}`
      : estadoVisible === 'ticket_no_cuadra_solo'
        ? `Este ticket no suma por sí mismo · hay ${toMoney(
            Math.abs(diferencia)
          )} de diferencia. El ticket impreso no suma; revisa los artículos o los totales antes de guardar.`
        : articulosImpresos != null
          ? `Revisa la lectura · hay ${toMoney(
              Math.abs(diferencia)
            )} de diferencia. Revisa los artículos marcados o corrige los totales.`
          : `Revisa la lectura · hay ${toMoney(
              Math.abs(diferencia)
            )} de diferencia. Revisa los artículos marcados o corrige los totales.`;

  return (
    <div className="review">
      <h3>Revisa tu ticket antes de guardar</h3>

      {!review.serviceOk && (
        <Notice variant="warning">
          <p>
            No se pudo contactar el servicio de lectura, así que captura los datos a
            mano. El ticket se guarda igual.
          </p>
        </Notice>
      )}

      {/* Encabezado editable: sucursal, fecha y Total. */}
      <div className="card review-header">
        <div className="review-field">
          <span className="review-field-label">Sucursal</span>
          {editingField === 'sucursal' ? (
            <span className="review-field-edit">
              <input
                type="text"
                value={sucursal}
                aria-label="Sucursal del ticket"
                placeholder="Ej. Santa Fe"
                onChange={(e) => setSucursal(e.target.value)}
              />
              <button type="button" className="btn-text" onClick={() => setEditingField(null)}>
                Listo
              </button>
            </span>
          ) : (
            <span className="review-field-value">
              <strong>{sucursal || 'Sin sucursal'}</strong>{' '}
              <button
                type="button"
                className="btn-text"
                onClick={() => setEditingField('sucursal')}
              >
                Editar
              </button>
            </span>
          )}
        </div>
        <div className="review-field">
          <span className="review-field-label">Fecha</span>
          {editingField === 'fecha' ? (
            <span className="review-field-edit">
              <input
                type="date"
                value={toInputDate(fecha)}
                aria-label="Fecha del ticket"
                onChange={(e) => setFecha(fromInputDate(e.target.value))}
              />
              <button type="button" className="btn-text" onClick={() => setEditingField(null)}>
                Listo
              </button>
            </span>
          ) : (
            <span className="review-field-value">
              <strong>{formatFechaCorta(fecha)}</strong>{' '}
              <button
                type="button"
                className="btn-text"
                onClick={() => setEditingField('fecha')}
              >
                Editar
              </button>
            </span>
          )}
        </div>
        <div className="review-field">
          <span className="review-field-label">Total</span>
          {editingField === 'total' ? (
            <span className="review-field-edit">
              <input
                type="number"
                min="0"
                step="0.01"
                value={total}
                aria-label="Total del ticket"
                onChange={(e) => setTotal(e.target.value === '' ? 0 : Number(e.target.value))}
              />
              <button type="button" className="btn-text" onClick={() => setEditingField(null)}>
                Listo
              </button>
            </span>
          ) : (
            <span className="review-field-value">
              <strong className="money">{toMoney(total)}</strong>{' '}
              <button
                type="button"
                className="btn-text"
                onClick={() => setEditingField('total')}
              >
                Editar
              </button>
            </span>
          )}
        </div>
        {review.ticketId && <p className="muted">Ticket #{review.ticketId}</p>}
      </div>

      {/* Totales del ticket: se editan aquí porque el cuadre y el
          cashback dependen de ellos (subtotal para la suma, IVA para
          la base elegible). */}
      <div className="review-totals">
        <div className="field">
          <label htmlFor="review-subtotal">Subtotal</label>
          <input
            id="review-subtotal"
            type="number"
            min="0"
            step="0.01"
            value={subtotal}
            onChange={(e) => setSubtotal(e.target.value === '' ? 0 : Number(e.target.value))}
          />
        </div>
        <div className="field">
          <label htmlFor="review-iva">IVA</label>
          <input
            id="review-iva"
            type="number"
            min="0"
            step="0.01"
            value={iva}
            onChange={(e) => setIva(e.target.value === '' ? 0 : Number(e.target.value))}
          />
        </div>
        <div className="field">
          <label htmlFor="review-descuento">Descuento</label>
          <input
            id="review-descuento"
            type="number"
            min="0"
            step="0.01"
            value={descuento}
            onChange={(e) =>
              setDescuento(e.target.value === '' ? 0 : Number(e.target.value))
            }
          />
        </div>
      </div>

      {/* Banner de cuadre automático. */}
      <div
        className={`review-banner${cuadra ? ' review-banner--ok' : ' review-banner--warn'}`}
        role="status"
      >
        <span aria-hidden="true">{cuadra ? '✓' : '!'}</span> {bannerText}
      </div>
      <p className="muted">
        Artículos: {toMoney(sumaArticulos)}
        {(Number(review.descuentosTotal) || 0) > 0 &&
          ` · Cupones: −${toMoney(review.descuentosTotal)}`}
        {' · '}Subtotal: {toMoney(subtotal)}
      </p>

      {/* Correcciones del OCR al encabezado, con su motivo. */}
      {correcciones.length > 0 && (
        <div className="card">
          <h3>Correcciones de la lectura</h3>
          <p className="muted">
            El OCR corrigió estos totales porque no cuadraban con el resto
            del ticket. Revísalos antes de guardar.
          </p>
          <ul className="review-correcciones">
            {correcciones.map((c, i) => (
              <li key={`${c.campo}-${i}`}>
                <p>
                  <strong>{campoLabel(c.campo)}:</strong> se leyó{' '}
                  {c.leido != null ? toMoney(c.leido) : '—'}, se corrigió a{' '}
                  {c.valor != null ? toMoney(c.valor) : '—'}.
                </p>
                {c.motivo && <p className="muted">{c.motivo}</p>}
                {c.aceptada ? (
                  <span className="chip chip-ok">Confirmada</span>
                ) : (
                  <p>
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => acceptCorrection(i)}
                    >
                      Aceptar
                    </button>{' '}
                    <button
                      type="button"
                      className="btn-text"
                      onClick={() => editCorrection(c.campo)}
                    >
                      Editar
                    </button>
                  </p>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Tarjeta de impacto en membresía. */}
      <div className="card">
        <h3>Impacto en tu membresía</h3>
        <p>
          Con este ticket generas <strong>{toMoney(cashbackTicket)}</strong> de recompensa
          (2% sobre {toMoney(baseElegible)} elegible)
          {esProvisional ? ' (provisional)' : ''}.
        </p>
        {esProvisional ? (
          <Notice variant="warning">
            <p>
              <strong>Recompensa provisional:</strong> {motivosProvisional.join('; ')}.
              Este ticket no se suma a tus metas hasta que lo confirmes.
            </p>
          </Notice>
        ) : (
          <p className="muted">
            Recompensa definitiva: este ticket ya suma a tus metas.
          </p>
        )}
        {goals.length > 0 ? (
          goals.map((g) => (
            <div key={g.nombre} className="review-goal">
              <p>
                <strong>{g.nombre}</strong> · {toMoney(g.meta_reembolso)}
              </p>
              <ProgressBar
                value={Number(g.compras_acumuladas) || 0}
                max={Number(g.requiere_compras_sin_iva) || 1}
                label={`${g.nombre}: ${Number(g.progreso_porcentaje) || 0} por ciento`}
                valuetext={`${Number(g.progreso_porcentaje) || 0} por ciento`}
              />
              <p className="muted">
                {Number(g.progreso_porcentaje) || 0}% · faltan{' '}
                {toMoney(g.faltante_compras)} en compras
              </p>
              <p className="muted">
                Faltan {toMoney(g.faltante_reembolso)} de reembolso para la meta.
              </p>
            </div>
          ))
        ) : (
          <p className="muted">
            Las metas de membresía aparecerán al guardar el ticket.
          </p>
        )}
      </div>

      {/* Lista interactiva de artículos. */}
      <h3>Artículos ({articulosLeidos})</h3>
      {items.length === 0 ? (
        <p className="muted">
          No se detectaron artículos. Agrégalos a mano con el botón de abajo.
        </p>
      ) : (
        <ul className="review-items">
          {items.map((it, i) => {
            const needsReview = it.revisar === true || (Number(it.importe) || 0) === 0;
            return (
              <li key={it.id || i}>
                <button
                  type="button"
                  className={`review-item${needsReview ? ' review-item--review' : ''}`}
                  onClick={() => openEdit(i)}
                  aria-label={`Editar ${it.descripcion || `artículo ${i + 1}`}${
                    needsReview ? ', marcado para revisar' : ''
                  }`}
                >
                  <span className="review-item-main">
                    <span className="review-item-desc">
                      {it.descripcion || 'Sin descripción'}
                    </span>
                    <span className="muted">
                      Cant. {it.cantidad} · {categoryText(it.categoria) || 'Sin categoría'}
                    </span>
                  </span>
                  <span className="review-item-side">
                    <span className="money">{toMoney(it.importe)}</span>
                    {needsReview && <span className="chip chip-review">Revisar</span>}
                  </span>
                </button>
                {it.sugerenciaImporte != null &&
                  round2(it.sugerenciaImporte) !== round2(it.importe) && (
                    <div className="review-sugerencia">
                      <p>
                        El OCR sugiere{' '}
                        <strong>{toMoney(it.sugerenciaImporte)}</strong> en lugar
                        de {toMoney(it.importe)}.
                      </p>
                      <p>
                        <button
                          type="button"
                          className="btn-secondary"
                          onClick={() => acceptSuggestion(i)}
                        >
                          Aceptar sugerencia
                        </button>{' '}
                        <button
                          type="button"
                          className="btn-text"
                          onClick={() => dismissSuggestion(i)}
                        >
                          Dejar como está
                        </button>
                      </p>
                    </div>
                  )}
              </li>
            );
          })}
        </ul>
      )}
      <p>
        <button type="button" className="btn-secondary" onClick={openAdd}>
          + Agregar artículo
        </button>
      </p>

      {/* Editor de artículo (modal). */}
      {editing && draft && (
        <div
          className="review-modal-backdrop"
          role="presentation"
          onClick={() => {
            setEditing(null);
            setDraft(null);
          }}
        >
          <div
            className="card review-modal"
            role="dialog"
            aria-modal="true"
            aria-label={editing.add ? 'Agregar artículo' : 'Editar artículo'}
            onClick={(e) => e.stopPropagation()}
          >
            <h3>{editing.add ? 'Agregar artículo' : 'Editar artículo'}</h3>
            <div className="field">
              <label htmlFor="edit-descripcion">Nombre</label>
              <input
                id="edit-descripcion"
                type="text"
                value={draft.descripcion}
                onChange={(e) => setDraft({ ...draft, descripcion: e.target.value })}
              />
            </div>
            <div className="review-totals">
              <div className="field">
                <label htmlFor="edit-cantidad">Cantidad</label>
                <input
                  id="edit-cantidad"
                  type="number"
                  min="1"
                  step="1"
                  value={draft.cantidad}
                  onChange={(e) => {
                    const cantidad = e.target.value === '' ? 1 : Number(e.target.value);
                    setDraft({
                      ...draft,
                      cantidad,
                      importe: round2(cantidad * (Number(draft.precioUnitario) || 0))
                    });
                  }}
                />
              </div>
              <div className="field">
                <label htmlFor="edit-precio">Precio unitario</label>
                <input
                  id="edit-precio"
                  type="number"
                  min="0"
                  step="0.01"
                  value={draft.precioUnitario}
                  onChange={(e) => {
                    const precioUnitario = e.target.value === '' ? 0 : Number(e.target.value);
                    setDraft({
                      ...draft,
                      precioUnitario,
                      importe: round2((Number(draft.cantidad) || 1) * precioUnitario)
                    });
                  }}
                />
              </div>
              <div className="field">
                <label htmlFor="edit-importe">Importe</label>
                <input
                  id="edit-importe"
                  type="number"
                  min="0"
                  step="0.01"
                  value={draft.importe}
                  onChange={(e) => {
                    const importe = e.target.value === '' ? 0 : Number(e.target.value);
                    const cantidad = Math.max(1, Number(draft.cantidad) || 1);
                    setDraft({
                      ...draft,
                      importe,
                      precioUnitario: round2(importe / cantidad)
                    });
                  }}
                />
              </div>
            </div>
            <div className="field">
              <label htmlFor="edit-categoria">Categoría (departamento / categoría / marca)</label>
              <input
                id="edit-categoria"
                type="text"
                value={draft.categoriaText}
                placeholder="Ej. Alimentos / Lácteos"
                onChange={(e) => setDraft({ ...draft, categoriaText: e.target.value })}
              />
            </div>
            <div className="field">
              <label>
                <input
                  type="checkbox"
                  checked={draft.elegible}
                  onChange={(e) => setDraft({ ...draft, elegible: e.target.checked })}
                />{' '}
                Elegible para recompensa
              </label>
            </div>
            <p>
              <button type="button" onClick={applyDraft}>
                {editing.add ? 'Agregar' : 'Guardar cambios'}
              </button>{' '}
              <button
                type="button"
                className="btn-text"
                onClick={() => {
                  setEditing(null);
                  setDraft(null);
                }}
              >
                Cancelar
              </button>
            </p>
            {!editing.add && (
              <p>
                <button
                  type="button"
                  className="btn-danger-outline"
                  onClick={deleteEditing}
                >
                  Eliminar artículo
                </button>
              </p>
            )}
          </div>
        </div>
      )}

      {/* Confirmación al guardar sin cuadrar. */}
      {showConfirm && (
        <div
          className="review-modal-backdrop"
          role="presentation"
          onClick={() => setShowConfirm(false)}
        >
          <div
            className="card review-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Confirmar guardado incompleto"
            onClick={(e) => e.stopPropagation()}
          >
            <h3>El ticket aún no cuadra</h3>
            <p>
              Aún hay una diferencia de {toMoney(Math.abs(diferencia))} con el ticket.
              ¿Guardar como incompleto?
            </p>
            <p>
              <button type="button" onClick={() => doSave(false)} disabled={saving}>
                {saving ? 'Guardando…' : 'Guardar como incompleto'}
              </button>{' '}
              <button
                type="button"
                className="btn-text"
                onClick={() => setShowConfirm(false)}
              >
                Seguir revisando
              </button>
            </p>
          </div>
        </div>
      )}

      {/* Aviso de duplicado. */}
      {duplicate && (
        <Notice variant="warning">
          <p>{duplicate.message}</p>
          <p>
            <button type="button" onClick={() => doSave(true)} disabled={saving}>
              {saving ? 'Guardando…' : 'Guardar de todos modos'}
            </button>{' '}
            <button type="button" className="btn-text" onClick={() => setDuplicate(null)}>
              Cancelar
            </button>
          </p>
        </Notice>
      )}

      {error && (
        <Notice variant="error">
          <p>{error}</p>
        </Notice>
      )}

      <p>
        <button
          type="button"
          className="btn btn-block"
          onClick={handleSaveClick}
          disabled={saving}
        >
          {saving ? 'Guardando…' : 'Guardar ticket'}
        </button>
      </p>
      <p>
        <button type="button" className="btn-secondary btn-block" onClick={onRetake}>
          Volver a tomar foto
        </button>
      </p>
    </div>
  );
}
