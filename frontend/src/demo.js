// Modo demo: permite recorrer la app sin backend ni cuenta.
// Los datos son de ejemplo y solo viven en el navegador (localStorage).
// Para quitarlo en producción, basta con quitar el botón de Login.

const DEMO_TICKETS_SEED = [
  { _id: 'demo-1', date: '2026-11-02T14:20:00.000Z', total: 8499, eligibleAmount: 7350, source: 'xml' },
  { _id: 'demo-2', date: '2026-11-09T18:05:00.000Z', total: 12340, eligibleAmount: 10680, source: 'foto' },
  { _id: 'demo-3', date: '2026-11-14T11:40:00.000Z', total: 6720, eligibleAmount: 5820, source: 'xml' },
  { _id: 'demo-4', date: '2026-11-17T20:15:00.000Z', total: 9150, eligibleAmount: 7920, source: 'foto' },
  { _id: 'demo-5', date: '2026-11-23T13:30:00.000Z', total: 5430, eligibleAmount: 4700, source: 'xml' },
  { _id: 'demo-6', date: '2026-11-29T17:45:00.000Z', total: 6111, eligibleAmount: 5280, source: 'foto' }
];

export function isDemo() {
  return localStorage.getItem('demo') === '1';
}

export function enterDemo() {
  localStorage.setItem('demo', '1');
  localStorage.setItem('token', 'demo');
  if (!localStorage.getItem('demoTickets')) {
    localStorage.setItem('demoTickets', JSON.stringify(DEMO_TICKETS_SEED));
  }
}

export function exitDemo() {
  localStorage.removeItem('demo');
  localStorage.removeItem('token');
  localStorage.removeItem('demoTickets');
}

export function getDemoTickets() {
  try {
    return JSON.parse(localStorage.getItem('demoTickets') || '[]');
  } catch {
    return DEMO_TICKETS_SEED;
  }
}

export function addDemoTicket(ticket) {
  const list = getDemoTickets();
  const saved = {
    ...ticket,
    _id: `demo-${Date.now()}`,
    eligibleAmount: ticket.eligibleAmount ?? ticket.subtotal ?? ticket.total
  };
  list.unshift(saved);
  localStorage.setItem('demoTickets', JSON.stringify(list));
  return saved;
}

export function getDemoSummary() {
  const tickets = getDemoTickets();
  const totalSpent = tickets.reduce((s, t) => s + (t.total || 0), 0);
  const eligibleTotal = tickets.reduce(
    (s, t) => s + (t.eligibleAmount ?? t.total ?? 0),
    0
  );
  return {
    totalSpent,
    eligibleTotal,
    // 2% Ejecutivo, con tope anual de $10,000.
    reward2pct: Math.min(Math.round(eligibleTotal * 0.02 * 100) / 100, 10000),
    ticketCount: tickets.length
  };
}
