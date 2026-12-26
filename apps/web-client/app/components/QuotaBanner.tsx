'use client';

// Aviso global cuando el backend responde 503 porque Firestore agotó su cuota
// diaria. Así el usuario ve un mensaje claro en vez de una pantalla en blanco.

import { useEffect, useState } from 'react';

const QUOTA_CODE = 'FIRESTORE_QUOTA_EXCEEDED';
const FLAG = '__framegymQuotaFetchPatched';

export default function QuotaBanner() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const w = window as unknown as Record<string, unknown> & typeof window;
    const show = () => setVisible(true);
    window.addEventListener('framegym:quota-exceeded', show);

    if (!w[FLAG]) {
      w[FLAG] = true;
      const originalFetch = window.fetch.bind(window);
      window.fetch = async (...args: Parameters<typeof fetch>) => {
        const res = await originalFetch(...args);
        if (res.status === 503) {
          res
            .clone()
            .json()
            .then((body) => {
              if (body?.code === QUOTA_CODE) {
                window.dispatchEvent(new Event('framegym:quota-exceeded'));
              }
            })
            .catch(() => {});
        }
        return res;
      };
    }

    return () => window.removeEventListener('framegym:quota-exceeded', show);
  }, []);

  if (!visible) return null;

  return (
    <div
      role="alert"
      style={{
        position: 'fixed',
        left: '50%',
        bottom: 24,
        transform: 'translateX(-50%)',
        zIndex: 9999,
        maxWidth: 520,
        width: 'calc(100% - 32px)',
        padding: '14px 18px',
        borderRadius: 12,
        background: '#1e293b',
        color: '#f8fafc',
        border: '1px solid #f59e0b',
        boxShadow: '0 10px 30px rgba(0,0,0,0.35)',
        display: 'flex',
        gap: 12,
        alignItems: 'flex-start',
        fontSize: 14,
        lineHeight: 1.45,
      }}
    >
      <span aria-hidden style={{ fontSize: 18 }}>⚠️</span>
      <div style={{ flex: 1 }}>
        <strong style={{ display: 'block', marginBottom: 2 }}>
          Servicio temporalmente no disponible
        </strong>
        La base de datos alcanzó su límite diario de uso. Algunos datos no se
        pueden cargar ahora; vuelve a intentarlo más tarde.
      </div>
      <button
        type="button"
        onClick={() => setVisible(false)}
        aria-label="Cerrar aviso"
        style={{
          background: 'transparent',
          border: 'none',
          color: '#cbd5e1',
          cursor: 'pointer',
          fontSize: 18,
          lineHeight: 1,
        }}
      >
        ×
      </button>
    </div>
  );
}
