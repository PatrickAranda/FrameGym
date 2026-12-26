'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { ChevronUp, ChevronDown } from 'lucide-react';
import styles from './WikiTools.module.css';

interface NumberStepperProps {
  id: string;
  label: string;
  unit: string;
  value: string;
  onChange: (value: string) => void;
  min: number;
  max: number;
  /** Incremento de las flechas (ej. 0.5 kg, 1 cm). */
  step?: number;
  /** Decimales permitidos al escribir (0 = solo enteros). */
  decimals?: 0 | 1;
  /** Valor desde el que parten las flechas si el campo está vacío. */
  start: number;
  placeholder?: string;
  icon?: ReactNode;
  required?: boolean;
}

/**
 * Campo numérico de la línea FrameGym: oculta las flechas nativas del
 * navegador y usa flechas doradas propias (mantener presionado repite).
 */
export default function NumberStepper({
  id, label, unit, value, onChange, min, max,
  step = 1, decimals = 0, start, placeholder, icon, required,
}: NumberStepperProps) {
  const repeatRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const valueRef = useRef(value);
  useEffect(() => { valueRef.current = value; }, [value]);

  const stopRepeat = () => {
    if (repeatRef.current) clearTimeout(repeatRef.current);
    repeatRef.current = null;
  };

  useEffect(() => () => {
    if (repeatRef.current) clearTimeout(repeatRef.current);
  }, []);

  const format = (n: number) => (decimals ? String(Math.round(n * 10) / 10) : String(Math.round(n)));

  const bump = (dir: 1 | -1) => {
    const current = parseFloat(valueRef.current);
    const base = Number.isFinite(current) ? current + dir * step : start;
    const next = Math.min(max, Math.max(min, base));
    valueRef.current = format(next);
    onChange(valueRef.current);
  };

  const startRepeat = (dir: 1 | -1) => {
    bump(dir);
    let delay = 380;
    const loop = () => {
      repeatRef.current = setTimeout(() => {
        bump(dir);
        delay = Math.max(60, delay * 0.8);
        loop();
      }, delay);
    };
    loop();
  };

  const handleTyping = (raw: string) => {
    let clean = raw.replace(',', '.');
    clean = decimals ? clean.replace(/[^0-9.]/g, '') : clean.replace(/\D/g, '');
    if (clean === '') return onChange('');
    const parts = clean.split('.');
    if (parts.length > 2 || (parts[1] && parts[1].length > decimals)) return;
    if (parts[0].length > String(max).length) return;
    if (Number(clean) > max) return;
    onChange(clean);
  };

  const num = parseFloat(value);
  const outOfRange = value !== '' && Number.isFinite(num) && num < min;

  return (
    <div className={styles.stepperField}>
      <label htmlFor={id} className={styles.fieldLabel}>
        {icon && <span className={styles.fieldLabelIcon}>{icon}</span>}
        {label}{required && <span className={styles.required}>*</span>}
      </label>
      <div className={`${styles.stepperBox} ${outOfRange ? styles.stepperWarn : ''}`}>
        <input
          id={id}
          type="text"
          inputMode={decimals ? 'decimal' : 'numeric'}
          autoComplete="off"
          value={value}
          placeholder={placeholder}
          onChange={(e) => handleTyping(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowUp') { e.preventDefault(); bump(1); }
            if (e.key === 'ArrowDown') { e.preventDefault(); bump(-1); }
          }}
          aria-describedby={`${id}-range`}
        />
        <span className={styles.stepperUnit}>{unit}</span>
        <div className={styles.stepperArrows}>
          <button
            type="button"
            tabIndex={-1}
            aria-label={`Aumentar ${label}`}
            onPointerDown={(e) => { e.preventDefault(); startRepeat(1); }}
            onPointerUp={stopRepeat}
            onPointerLeave={stopRepeat}
          >
            <ChevronUp size={16} strokeWidth={3} />
          </button>
          <button
            type="button"
            tabIndex={-1}
            aria-label={`Disminuir ${label}`}
            onPointerDown={(e) => { e.preventDefault(); startRepeat(-1); }}
            onPointerUp={stopRepeat}
            onPointerLeave={stopRepeat}
          >
            <ChevronDown size={16} strokeWidth={3} />
          </button>
        </div>
      </div>
      <span id={`${id}-range`} className={styles.stepperHint}>
        Rango: {min} a {max} {unit}
      </span>
    </div>
  );
}
