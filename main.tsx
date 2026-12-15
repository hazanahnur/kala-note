import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js', { scope: '/', updateViaCache: 'none' })
      .then((registration) => {
        registration.update().catch(() => undefined);
      })
      .catch(() => {
        // Abaikan jika browser atau mode pratinjau membatasi pendaftaran service worker
      });
  });
}

createRoot(document.getElementById('root')!).render(<App />);
