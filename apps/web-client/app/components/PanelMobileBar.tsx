'use client';

import { useEffect } from 'react';
import { FiMenu, FiX } from 'react-icons/fi';

/* Barra superior del panel (admin y staff) en celulares y tablets.
   En escritorio no se ve: ahí la barra lateral queda fija como siempre.
   Estilos en panelMobile.css. */

interface PanelMobileBarProps {
  open: boolean;
  onToggle: (open: boolean) => void;
  subtitle: string;
}

export default function PanelMobileBar({
  open,
  onToggle,
  subtitle,
}: PanelMobileBarProps) {
  // Con el menú abierto no se desplaza la página de fondo, y Escape lo cierra.
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onToggle(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onToggle]);

  return (
    <>
      <header className="adm-mobile-bar fg-dark-scope">
        <button
          type="button"
          className="adm-mobile-menu-btn"
          onClick={() => onToggle(!open)}
          aria-label={open ? 'Cerrar menú' : 'Abrir menú'}
          aria-expanded={open}
        >
          {open ? <FiX size={20} /> : <FiMenu size={20} />}
        </button>
        <span className="adm-mobile-brand">
          <img src="/images/Mancuerna-Amarilla-Logo.jpg" alt="" />
          <span>
            <strong>FRAMEGYM FMS</strong>
            <small>{subtitle}</small>
          </span>
        </span>
      </header>
      <div
        className={`adm-mobile-backdrop ${open ? 'is-open' : ''}`}
        onClick={() => onToggle(false)}
        aria-hidden="true"
      />
    </>
  );
}
