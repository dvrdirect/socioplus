import axios from 'axios';
import { isDemo, getDemoTickets, getDemoSummary, addDemoTicket } from '../demo.js';

// El modo demo solo existe en builds de pruebas (VITE_DEMO_MODE=true).
// Sin la variable, DEMO_ENABLED es falso y las ramas de demo se eliminan
// al compilar; el botón y el aviso tampoco se muestran.
const DEMO_ENABLED = import.meta.env.VITE_DEMO_MODE === 'true';

// Misma origen por defecto: en el despliegue, nginx proxea /api al
// backend en el puerto 4000. En desarrollo se puede fijar con
// VITE_API_URL al compilar.
const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api'
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// En modo demo no hay backend: las lecturas y el guardado de tickets
// se resuelven con datos de ejemplo en el navegador.
const origGet = api.get.bind(api);
const origPost = api.post.bind(api);

api.get = (url, config) => {
  if (DEMO_ENABLED && isDemo()) {
    if (url === '/tickets/summary') return Promise.resolve({ data: getDemoSummary() });
    if (url === '/tickets') return Promise.resolve({ data: getDemoTickets() });
  }
  return origGet(url, config);
};

api.post = (url, payload, config) => {
  if (DEMO_ENABLED && isDemo() && url === '/tickets') {
    return Promise.resolve({ data: addDemoTicket(payload) });
  }
  return origPost(url, payload, config);
};

export default api;
