import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import '@fontsource-variable/inter';
import '@fontsource-variable/plus-jakarta-sans';
import App from './App.jsx';
import './index.css';
import { applyTheme } from './theme.js';

// El tema (automático/claro/oscuro, persistido) se aplica antes del
// primer render, para que el CSS resuelva los tokens --sp-* correctos
// desde el inicio. Sin recarga de página al cambiarlo después.
applyTheme();

// El basename sigue la base de Vite: '/socioplus' en GitHub Pages,
// '' (raíz) cuando se despliegue en el dominio propio.
const basename = import.meta.env.BASE_URL.replace(/\/$/, '');

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter basename={basename}>
      <App />
    </BrowserRouter>
  </React.StrictMode>
);
