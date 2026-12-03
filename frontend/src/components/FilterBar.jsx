import { useEffect, useMemo, useState } from 'react';

/* Barra de filtros del panel (spec §1.4). Controles: Fecha y Categoría
   (cascada departamento → categoría → marca). SIN filtro de tienda: el
   payload no tiene ese campo, así que no se renderiza.
   Escritorio (≥640): aplicación instantánea al cambiar un control (el
   padre aplica debounce de 300 ms al reflejarlo en la URL). Móvil
   (<640): botón "Filtros" con contador que abre una hoja inferior con
   Aplicar / Limpiar; los filtros aplicados se muestran como chips.
   Props: value (filtros confirmados), onChange (filtros nuevos),
   hierarchy (gastos_por_categoria_jerarquica, para las opciones). */

export const PERIOD_OPTIONS = [
  { value: 'periodo', label: 'Periodo de mi membresía' },
  { value: 'mes', label: 'Este mes' },
  { value: '30dias', label: 'Últimos 30 días' },
  { value: 'anio', label: 'Este año' },
  { value: 'custom', label: 'Rango personalizado' }
];

export const DEFAULT_FILTERS = {
  period: 'periodo',
  from: '',
  to: '',
  departamento: '',
  categoria: '',
  marca: ''
};

export function countActiveFilters(f) {
  if (!f) return 0;
  let n = 0;
  if (f.period && f.period !== 'periodo') n += 1;
  if (f.departamento) n += 1;
  if (f.categoria) n += 1;
  if (f.marca) n += 1;
  return n;
}

function shortDate(iso) {
  if (!iso) return '';
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  return new Date(y, m - 1, d).toLocaleDateString('es-MX', {
    day: 'numeric',
    month: 'short'
  });
}

function routeLabel(f) {
  return [f.departamento, f.categoria, f.marca].filter(Boolean).join(' › ');
}

function Controls({ idPrefix, draft, onDraftChange, hierarchy, rangeError }) {
  const departamentos = useMemo(
    () => (hierarchy || []).map((d) => d.departamento),
    [hierarchy]
  );
  const categorias = useMemo(() => {
    const dep = (hierarchy || []).find((d) => d.departamento === draft.departamento);
    return dep ? dep.categorias.map((c) => c.categoria) : [];
  }, [hierarchy, draft.departamento]);
  const marcas = useMemo(() => {
    const dep = (hierarchy || []).find((d) => d.departamento === draft.departamento);
    const cat = dep
      ? dep.categorias.find((c) => c.categoria === draft.categoria)
      : null;
    return cat ? cat.marcas.map((m) => m.marca) : [];
  }, [hierarchy, draft.departamento, draft.categoria]);

  const route = routeLabel(draft);

  return (
    <div className="panel-filters-controls">
      <div className="panel-filter-field">
        <label htmlFor={`${idPrefix}-periodo`}>Fecha</label>
        <select
          id={`${idPrefix}-periodo`}
          value={draft.period}
          onChange={(e) => onDraftChange({ period: e.target.value })}
        >
          {PERIOD_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </div>

      {draft.period === 'custom' && (
        <div className="panel-filter-dates">
          <div className="panel-filter-field">
            <label htmlFor={`${idPrefix}-desde`}>Desde</label>
            <input
              id={`${idPrefix}-desde`}
              type="date"
              value={draft.from}
              aria-invalid={rangeError ? 'true' : undefined}
              onChange={(e) => onDraftChange({ from: e.target.value })}
            />
          </div>
          <div className="panel-filter-field">
            <label htmlFor={`${idPrefix}-hasta`}>Hasta</label>
            <input
              id={`${idPrefix}-hasta`}
              type="date"
              value={draft.to}
              aria-invalid={rangeError ? 'true' : undefined}
              onChange={(e) => onDraftChange({ to: e.target.value })}
            />
          </div>
          {rangeError && (
            <p className="panel-filter-error" role="alert">
              La fecha final debe ser posterior a la inicial
            </p>
          )}
        </div>
      )}

      <div className="panel-filter-field">
        <label htmlFor={`${idPrefix}-departamento`}>Departamento</label>
        <select
          id={`${idPrefix}-departamento`}
          value={draft.departamento}
          onChange={(e) => onDraftChange({ departamento: e.target.value })}
        >
          <option value="">Todas</option>
          {departamentos.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
      </div>

      <div className="panel-filter-field">
        <label htmlFor={`${idPrefix}-categoria`}>Categoría</label>
        <select
          id={`${idPrefix}-categoria`}
          value={draft.categoria}
          disabled={!draft.departamento}
          onChange={(e) => onDraftChange({ categoria: e.target.value })}
        >
          <option value="">Todas</option>
          {categorias.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      <div className="panel-filter-field">
        <label htmlFor={`${idPrefix}-marca`}>Marca</label>
        <select
          id={`${idPrefix}-marca`}
          value={draft.marca}
          disabled={!draft.categoria}
          onChange={(e) => onDraftChange({ marca: e.target.value })}
        >
          <option value="">Todas</option>
          {marcas.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
      </div>

      {route && (
        <p className="panel-filter-route" aria-live="polite">
          Ruta: {route}
        </p>
      )}
    </div>
  );
}

export default function FilterBar({ value, onChange, hierarchy = [] }) {
  const [draft, setDraft] = useState(value);
  const [sheetOpen, setSheetOpen] = useState(false);

  useEffect(() => {
    setDraft(value);
  }, [value]);

  const rangeError =
    draft.period === 'custom' &&
    Boolean(draft.from) &&
    Boolean(draft.to) &&
    draft.to < draft.from;

  function commit(next) {
    if (
      next.period === 'custom' &&
      next.from &&
      next.to &&
      next.to < next.from
    ) {
      return false;
    }
    onChange(next);
    return true;
  }

  /* immediate=true: escritorio, se confirma al cambiar. immediate=false:
     móvil, solo se guarda el borrador hasta pulsar Aplicar. */
  function update(patch, immediate = true) {
    const next = { ...draft, ...patch };
    if ('departamento' in patch) {
      next.categoria = '';
      next.marca = '';
    }
    if ('categoria' in patch) {
      next.marca = '';
    }
    if (patch.period && patch.period !== 'custom') {
      next.from = '';
      next.to = '';
    }
    setDraft(next);
    if (immediate) commit(next);
  }

  function applySheet() {
    if (commit(draft)) setSheetOpen(false);
  }

  function clearAll() {
    setDraft(DEFAULT_FILTERS);
    onChange(DEFAULT_FILTERS);
    setSheetOpen(false);
  }

  const activeCount = countActiveFilters(value);

  const chips = [];
  if (value.period && value.period !== 'periodo') {
    const opt = PERIOD_OPTIONS.find((o) => o.value === value.period);
    const label =
      value.period === 'custom' && (value.from || value.to)
        ? `Del ${shortDate(value.from) || '…'} al ${shortDate(value.to) || '…'}`
        : opt
          ? opt.label
          : value.period;
    chips.push({
      key: 'period',
      label,
      onRemove: () => onChange({ ...value, period: 'periodo', from: '', to: '' })
    });
  }
  if (value.departamento) {
    chips.push({
      key: 'dep',
      label: [value.departamento, value.categoria].filter(Boolean).join(' › '),
      onRemove: () =>
        onChange({ ...value, departamento: '', categoria: '', marca: '' })
    });
  } else if (value.categoria) {
    chips.push({
      key: 'cat',
      label: routeLabel(value),
      onRemove: () => onChange({ ...value, categoria: '', marca: '' })
    });
  }
  if (value.marca) {
    chips.push({
      key: 'marca',
      label: value.marca,
      onRemove: () => onChange({ ...value, marca: '' })
    });
  }

  return (
    <div className="panel-filters">
      {/* Escritorio y tablet */}
      <div className="panel-filters-desktop">
        <Controls
          idPrefix="fb-d"
          draft={draft}
          onDraftChange={(patch) => update(patch, true)}
          hierarchy={hierarchy}
          rangeError={rangeError}
        />
        {activeCount > 0 && (
          <button type="button" className="panel-btn-text" onClick={clearAll}>
            Limpiar filtros
          </button>
        )}
      </div>

      {/* Móvil */}
      <div className="panel-filters-mobile">
        <button
          type="button"
          className="panel-btn panel-btn-secondary panel-filters-toggle"
          onClick={() => setSheetOpen(true)}
          aria-expanded={sheetOpen}
        >
          Filtros
          {activeCount > 0 && (
            <span className="panel-filters-count" aria-label={`${activeCount} filtros activos`}>
              {activeCount}
            </span>
          )}
        </button>
      </div>

      {sheetOpen && (
        <div
          className="panel-sheet-root"
          onKeyDown={(e) => {
            if (e.key === 'Escape') setSheetOpen(false);
          }}
        >
          <div
            className="panel-sheet-overlay"
            onClick={() => setSheetOpen(false)}
            aria-hidden="true"
          />
          <div
            className="panel-sheet"
            role="dialog"
            aria-modal="true"
            aria-label="Filtros"
          >
            <h2 className="panel-sheet-title">Filtros</h2>
            <Controls
              idPrefix="fb-m"
              draft={draft}
              onDraftChange={(patch) => update(patch, false)}
              hierarchy={hierarchy}
              rangeError={rangeError}
            />
            <div className="panel-sheet-footer">
              <button
                type="button"
                className="panel-btn panel-btn-primary panel-btn-block"
                onClick={applySheet}
              >
                Aplicar
              </button>
              <button
                type="button"
                className="panel-btn panel-btn-secondary panel-btn-block"
                onClick={clearAll}
              >
                Limpiar
              </button>
            </div>
          </div>
        </div>
      )}

      {chips.length > 0 && (
        <ul className="panel-chips" aria-label="Filtros activos">
          {chips.map((c) => (
            <li key={c.key} className="panel-chip">
              <span className="panel-chip-label">{c.label}</span>
              <button
                type="button"
                className="panel-chip-remove"
                onClick={c.onRemove}
                aria-label={`Quitar filtro ${c.label}`}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
