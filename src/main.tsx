import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { initPreferences } from './lib/preferences';
import './lib/i18n';
import './index.css';
import App from './App';

initPreferences();

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
