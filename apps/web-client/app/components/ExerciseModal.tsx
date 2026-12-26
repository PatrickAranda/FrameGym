'use client';

import { useEffect, useRef } from 'react';
import { X } from 'lucide-react'; 
import { Exercise } from '@/lib/services/wiki-muscle.api'; 
import styles from './ExerciseModal.module.css';

interface Props {
  exercise: Exercise;
  onClose: () => void;
}

export default function ExerciseModal({ exercise, onClose }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const isVideo = exercise.mediaUrl?.match(/\.(mp4|webm)$/i);

  // Cerrar con tecla ESC
  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [onClose]);

  // Autoplay seguro al montar
  useEffect(() => {
    if (isVideo && videoRef.current) {
      videoRef.current.play().catch(e => console.log("Autoplay bloqueado:", e));
    }
  }, [isVideo]);

  // --- HELPER PARA FORMATEAR DESCRIPCIÓN ---
  const formatDescription = (text: string) => {
    if (!text) return "No hay descripción disponible para este ejercicio.";

    // Verificamos si hay números tipo "1."
    const hasNumbers = /\d+\./.test(text);

    if (!hasNumbers) {
      return <p>{text}</p>;
    }

    // Dividimos usando "lookahead"
    const parts = text.split(/(?=\d+\.)/);

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        {parts.map((part, index) => {
          // Si el fragmento empieza con número (ej: "1. Colócate...")
          if (/^\d+\./.test(part)) {
            const numberMatch = part.match(/^(\d+)\./);
            const number = numberMatch ? numberMatch[1] : '';
            const cleanText = part.replace(/^\d+\.\s*/, '');

            return (
              <div key={index} style={{ display: 'flex', alignItems: 'flex-start', gap: '8px' }}>
                {/* Color amarillo para el número, ajusta si prefieres otro */}
                <span style={{ color: 'var(--fg-gold-text)', fontWeight: 'bold', minWidth: '18px' }}>
                  {number}.
                </span>
                <span>{cleanText}</span>
              </div>
            );
          }
          // Si es texto introductorio sin número
          if (part.trim()) {
             return <div key={index}>{part}</div>;
          }
          return null;
        })}
      </div>
    );
  };

  return (
    <div className={styles.modalOverlay} onClick={onClose}>
      <div className={styles.modalContent} onClick={e => e.stopPropagation()}>
        
        {/* LADO IZQUIERDO: MEDIA */}
        <div className={styles.mediaSection}>
          <div className={styles.badgeOverlay}>{exercise.equipamiento}</div>
          
          {isVideo ? (
            <video 
              ref={videoRef}
              src={exercise.mediaUrl}
              className={styles.mediaElement}
              muted
              loop
              playsInline
              // SIN CONTROLES (controls removido)
            />
          ) : (
            <img 
              src={exercise.mediaUrl || '/placeholder-exercise.jpg'} 
              alt={exercise.nombre} 
              className={styles.mediaElement} 
            />
          )}
        </div>

        {/* LADO DERECHO: INFO */}
        <div className={styles.infoSection}>
          <button className={styles.closeButton} onClick={onClose}>
            <X size={20} />
          </button>

          <h2 className={styles.title}>{exercise.nombre}</h2>
          
          <div className={styles.subtitleWrapper}>
            <div className={styles.subtitleBar} />
            <span className={styles.subtitle}>{exercise.grupoMuscular || 'GRUPO MUSCULAR'}</span>
          </div>

          <p className={styles.sectionLabel}>Instrucciones / Técnica</p>
          
          <div className={styles.descriptionBox}>
            {/* AQUI SE APLICA EL HELPER */}
            {formatDescription(exercise.descripcion)}
          </div>

          <button className={styles.actionButton} onClick={onClose}>
            Entendido, ¡A Entrenar!
          </button>
        </div>

      </div>
    </div>
  );
}
