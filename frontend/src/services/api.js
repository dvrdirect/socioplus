import axios from 'axios';
import { isDemo, getDemoTickets, getDemoSummary, addDemoTicket } from '../demo.js';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:4000/api'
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
  if (isDemo()) {
    if (url === '/tickets/summary') return Promise.resolve({ data: getDemoSummary() });
    if (url === '/tickets') return Promise.resolve({ data: getDemoTickets() });
  }
  return origGet(url, config);
};

api.post = (url, payload, config) => {
  if (isDemo() && url === '/tickets') {
    return Promise.resolve({ data: addDemoTicket(payload) });
  }
  return origPost(url, payload, config);
};

export default api;
