'use client';

/**
 * AnuncioDetailModal — detalle de un anuncio del tablón.
 * - Imagen a la izquierda (arriba en móvil) con visor ampliable: zoom con
 *   botones, rueda del mouse o doble clic, y arrastre para desplazarse.
 * - Información estructurada: categoría, fecha, autor y tiempo de lectura,
 *   y el comunicado separado en párrafos.
 * - Animaciones de entrada/salida y scrollbar amarillo.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  FiX,
  FiCalendar,
  FiClock,
  FiShield,
  FiTag,
  FiZoomIn,
  FiZoomOut,
  FiMaximize2,
  FiRotateCcw,
} from 'react-icons/fi';
import styles from './AnuncioDetailModal.module.css';

export interface AnuncioDetailData {
  title: string;
  body: string;
  imageUrl: string;
  dateText: string;
  categoryLabel: string;
  categoryIcon: React.ReactNode;
  categoryBadgeClass: string;
}

interface Props {
  anuncio: AnuncioDetailData | null;
  onClose: () => void;
}

const MIN_ZOOM = 1;
const MAX_ZOOM = 4;

export default function AnuncioDetailModal({ anuncio, onClose }: Props) {
  const [zoomOpen, setZoomOpen] = useState(false);

  // Bloquear el scroll de la página mientras el modal está abierto
  useEffect(() => {
    if (!anuncio) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [anuncio]);

  // Escape: cierra primero el visor y luego el modal
  useEffect(() => {
    if (!anuncio) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (zoomOpen) setZoomOpen(false);
      else onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [anuncio, zoomOpen, onClose]);

  const paragraphs = useMemo(
    () =>
      (anuncio?.body || '')
        .split(/\n\s*\n|\r\n\s*\r\n/)
        .map((p) => p.trim())
        .filter(Boolean),
    [anuncio],
  );

  const readMinutes = useMemo(() => {
    const words = (anuncio?.body || '').trim().split(/\s+/).filter(Boolean).length;
    return Math.max(1, Math.round(words / 200));
  }, [anuncio]);

  const handleClose = () => {
    setZoomOpen(false);
    onClose();
  };

  return (
    <AnimatePresence>
      {anuncio && (
        <motion.div
          key="anuncio-overlay"
          className={styles.overlay}
          onClick={handleClose}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22 }}
        >
          <motion.div
            className={styles.modal}
            role="dialog"
            aria-modal="true"
            aria-label={anuncio.title}
            onClick={(e) => e.stopPropagation()}
            initial={{ opacity: 0, y: 40, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 30, scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 260, damping: 26 }}
          >
            <button
              type="button"
              className={styles.closeBtn}
              onClick={handleClose}
              aria-label="Cerrar"
            >
              <FiX size={20} />
            </button>

            {/* ---------- Imagen ---------- */}
            <div className={styles.mediaCol}>
              <button
                type="button"
                className={styles.mediaBtn}
                onClick={() => setZoomOpen(true)}
                aria-label="Ampliar imagen"
              >
                <img src={anuncio.imageUrl} alt={anuncio.title} className={styles.mediaImg} />
                <span className={styles.mediaShade} />
                <span className={styles.zoomHint}>
                  <FiMaximize2 size={14} /> Ampliar imagen
                </span>
              </button>
            </div>

            {/* ---------- Contenido ---------- */}
            <div className={styles.contentCol}>
              <motion.div
                className={styles.contentInner}
                initial="hidden"
                animate="show"
                variants={{
                  hidden: {},
                  show: { transition: { staggerChildren: 0.06, delayChildren: 0.12 } },
                }}
              >
                <motion.div variants={itemVariants} className={styles.headerRow}>
                  <span className={`${styles.categoryBadge} ${anuncio.categoryBadgeClass}`}>
                    {anuncio.categoryIcon}
                    <span>{anuncio.categoryLabel}</span>
                  </span>
                  <span className={styles.officialTag}>
                    <FiShield size={12} /> Comunicado oficial
                  </span>
                </motion.div>

                <motion.h2 variants={itemVariants} className={styles.title}>
                  {anuncio.title}
                </motion.h2>

                <motion.div variants={itemVariants} className={styles.infoGrid}>
                  <InfoItem icon={<FiCalendar size={14} />} label="Publicado" value={anuncio.dateText} />
                  <InfoItem icon={<FiTag size={14} />} label="Categoría" value={capitalize(anuncio.categoryLabel)} />
                  <InfoItem icon={<FiShield size={14} />} label="Autor" value="FrameGym oficial" />
                  <InfoItem icon={<FiClock size={14} />} label="Lectura" value={`${readMinutes} min`} />
                </motion.div>

                <motion.div variants={itemVariants} className={styles.sectionLabel}>
                  Comunicado
                </motion.div>

                <div className={styles.bodyCard}>
                  {paragraphs.length > 0 ? (
                    paragraphs.map((p, i) => (
                      <motion.p
                        key={i}
                        variants={itemVariants}
                        className={i === 0 ? styles.leadParagraph : styles.paragraph}
                      >
                        {p}
                      </motion.p>
                    ))
                  ) : (
                    <motion.p variants={itemVariants} className={styles.paragraph}>
                      Este anuncio no tiene descripción adicional.
                    </motion.p>
                  )}
                </div>
              </motion.div>

              <div className={styles.footer}>
                <button type="button" className={styles.secondaryBtn} onClick={() => setZoomOpen(true)}>
                  <FiZoomIn size={15} /> Ver imagen
                </button>
                <button type="button" className={styles.primaryBtn} onClick={handleClose}>
                  Entendido
                </button>
              </div>
            </div>
          </motion.div>

          <AnimatePresence>
            {zoomOpen && (
              <ImageLightbox
                src={anuncio.imageUrl}
                alt={anuncio.title}
                onClose={() => setZoomOpen(false)}
              />
            )}
          </AnimatePresence>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

const itemVariants = {
  hidden: { opacity: 0, y: 14 },
  show: { opacity: 1, y: 0, transition: { duration: 0.35, ease: [0.22, 1, 0.36, 1] as const } },
};

function capitalize(s: string) {
  const lower = s.toLowerCase();
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

function InfoItem({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className={styles.infoItem}>
      <span className={styles.infoIcon}>{icon}</span>
      <div>
        <span className={styles.infoLabel}>{label}</span>
        <span className={styles.infoValue}>{value}</span>
      </div>
    </div>
  );
}

/* ---------------- Visor con zoom ---------------- */
function ImageLightbox({ src, alt, onClose }: { src: string; alt: string; onClose: () => void }) {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const drag = useRef<{ x: number; y: number; px: number; py: number } | null>(null);
  const [dragging, setDragging] = useState(false);

  const clampZoom = (z: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z));

  const setZoomSafe = useCallback((z: number) => {
    const next = clampZoom(z);
    setZoom(next);
    if (next === 1) setPan({ x: 0, y: 0 });
  }, []);

  const onWheel = (e: React.WheelEvent) => {
    setZoomSafe(zoom + (e.deltaY < 0 ? 0.25 : -0.25));
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (zoom === 1) return;
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, px: pan.x, py: pan.y };
    setDragging(true);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (!drag.current) return;
    setPan({
      x: drag.current.px + (e.clientX - drag.current.x),
      y: drag.current.py + (e.clientY - drag.current.y),
    });
  };

  const onPointerUp = () => {
    drag.current = null;
    setDragging(false);
  };

  return (
    <motion.div
      className={styles.lightbox}
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
    >
      <div className={styles.lightboxToolbar} onClick={(e) => e.stopPropagation()}>
        <button type="button" onClick={() => setZoomSafe(zoom - 0.5)} disabled={zoom <= MIN_ZOOM} aria-label="Alejar">
          <FiZoomOut size={17} />
        </button>
        <span className={styles.zoomValue}>{Math.round(zoom * 100)}%</span>
        <button type="button" onClick={() => setZoomSafe(zoom + 0.5)} disabled={zoom >= MAX_ZOOM} aria-label="Acercar">
          <FiZoomIn size={17} />
        </button>
        <button type="button" onClick={() => setZoomSafe(1)} disabled={zoom === 1} aria-label="Restablecer">
          <FiRotateCcw size={16} />
        </button>
        <span className={styles.toolbarDivider} />
        <button type="button" onClick={onClose} aria-label="Cerrar visor">
          <FiX size={18} />
        </button>
      </div>

      <motion.div
        className={styles.lightboxStage}
        onClick={(e) => e.stopPropagation()}
        onWheel={onWheel}
        onDoubleClick={() => setZoomSafe(zoom > 1 ? 1 : 2.5)}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        style={{ cursor: zoom > 1 ? (dragging ? 'grabbing' : 'grab') : 'zoom-in' }}
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.92, opacity: 0 }}
        transition={{ type: 'spring', stiffness: 260, damping: 26 }}
      >
        <motion.img
          src={src}
          alt={alt}
          draggable={false}
          className={styles.lightboxImg}
          animate={{ scale: zoom, x: pan.x, y: pan.y }}
          transition={dragging ? { duration: 0 } : { type: 'spring', stiffness: 300, damping: 30 }}
        />
      </motion.div>

      <p className={styles.lightboxHint}>
        Rueda del mouse o doble clic para hacer zoom · arrastra para moverte · Esc para cerrar
      </p>
    </motion.div>
  );
}
