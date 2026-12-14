import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import './styles/tokens.css';
import './styles/reset.css';
import './styles/glass.css';
import './styles/animations.css';
import './styles/layout.css';
import './styles/fx.css';
import './styles/zanpakuto.css';
import './styles/achievements.css';
import './styles/incursion.css';
import './styles/japanese-study.css';

const isLocalDevelopment = import.meta.env.DEV && window.isSecureContext;

if ('serviceWorker' in navigator && (import.meta.env.PROD || isLocalDevelopment)) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(isLocalDevelopment ? '/sw.js?dev=1' : '/sw.js').catch(() => {});
  });
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
