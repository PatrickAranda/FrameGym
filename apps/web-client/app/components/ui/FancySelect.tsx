"use client";

/**
 * FancySelect — selector desplegable personalizado de FrameGym.
 * Misma estética que el spinner de comunas del registro (borde dorado,
 * fondo oscuro, scrollbar oscuro/dorado, check en la opción activa),
 * con animación de apertura y navegación por teclado.
 */

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { FiCheck, FiChevronDown } from "react-icons/fi";
import styles from "./FancySelect.module.css";

export interface FancySelectOption {
  value: string;
  label: React.ReactNode;
  /** Texto plano para accesibilidad / búsqueda por tecla. */
  text?: string;
}

interface FancySelectProps {
  options: FancySelectOption[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  icon?: React.ReactNode;
  /** "md" = alto 44px (formularios), "sm" = compacto (barras de filtros). */
  size?: "sm" | "md";
  /** Alinea el menú al borde derecho del trigger (útil en esquinas). */
  align?: "left" | "right";
  /** Ancho mínimo del menú desplegable. */
  menuMinWidth?: number;
  className?: string;
  ariaLabel?: string;
  /** Desactiva el selector. */
  disabled?: boolean;
  /** Validación nativa del formulario (input oculto con el valor). */
  required?: boolean;
  name?: string;
}

export default function FancySelect({
  options,
  value,
  onChange,
  placeholder = "Selecciona una opción",
  icon,
  size = "md",
  align = "left",
  menuMinWidth,
  className,
  ariaLabel,
  disabled = false,
  required = false,
  name,
}: FancySelectProps) {
  const [open, setOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(-1);
  const wrapRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const listId = useId();

  const selectedIdx = useMemo(
    () => options.findIndex((o) => o.value === value),
    [options, value]
  );
  const selected = selectedIdx >= 0 ? options[selectedIdx] : null;

  // Cerrar al hacer clic fuera
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  const openMenu = () => {
    setActiveIdx(selectedIdx >= 0 ? selectedIdx : 0);
    setOpen(true);
  };

  // Al abrir, desplazar hasta la opción seleccionada
  useEffect(() => {
    if (!open) return;
    requestAnimationFrame(() => {
      const el = listRef.current?.querySelector<HTMLElement>(
        `[data-idx="${selectedIdx >= 0 ? selectedIdx : 0}"]`
      );
      el?.scrollIntoView({ block: "nearest" });
    });
  }, [open, selectedIdx]);

  const commit = (idx: number) => {
    const opt = options[idx];
    if (!opt) return;
    onChange(opt.value);
    setOpen(false);
  };

  const moveActive = (next: number) => {
    const clamped = Math.max(0, Math.min(options.length - 1, next));
    setActiveIdx(clamped);
    listRef.current
      ?.querySelector<HTMLElement>(`[data-idx="${clamped}"]`)
      ?.scrollIntoView({ block: "nearest" });
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!open) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) {
        e.preventDefault();
        openMenu();
      }
      return;
    }
    switch (e.key) {
      case "Escape":
        e.preventDefault();
        setOpen(false);
        break;
      case "ArrowDown":
        e.preventDefault();
        moveActive(activeIdx + 1);
        break;
      case "ArrowUp":
        e.preventDefault();
        moveActive(activeIdx - 1);
        break;
      case "Home":
        e.preventDefault();
        moveActive(0);
        break;
      case "End":
        e.preventDefault();
        moveActive(options.length - 1);
        break;
      case "Enter":
      case " ":
        e.preventDefault();
        commit(activeIdx);
        break;
      case "Tab":
        setOpen(false);
        break;
      default:
        // Saltar a la primera opción que empiece por la letra pulsada
        if (e.key.length === 1) {
          const k = e.key.toLowerCase();
          const idx = options.findIndex((o) =>
            (o.text ?? String(o.label)).toLowerCase().startsWith(k)
          );
          if (idx >= 0) moveActive(idx);
        }
    }
  };

  return (
    <div
      ref={wrapRef}
      className={`${styles.wrap} ${size === "sm" ? styles.sm : ""} ${
        className ?? ""
      }`}
    >
      <button
        type="button"
        className={`${styles.trigger} ${open ? styles.triggerOpen : ""} ${
          icon ? styles.withIcon : ""
        }`}
        onClick={() => (open ? setOpen(false) : openMenu())}
        onKeyDown={onKeyDown}
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={ariaLabel}
      >
        {icon && <span className={styles.icon}>{icon}</span>}
        <span className={selected ? styles.value : styles.placeholder}>
          {selected ? selected.label : placeholder}
        </span>
        <span className={`${styles.chevron} ${open ? styles.chevronOpen : ""}`}>
          <FiChevronDown />
        </span>
      </button>

      {(required || name) && (
        <input
          tabIndex={-1}
          aria-hidden="true"
          name={name}
          required={required}
          value={value}
          onChange={() => undefined}
          className={styles.nativeValidation}
        />
      )}

      <AnimatePresence>
        {open && !disabled && (
          <motion.div
            ref={listRef}
            id={listId}
            role="listbox"
            className={`${styles.menu} ${align === "right" ? styles.menuRight : ""}`}
            style={menuMinWidth ? { minWidth: menuMinWidth } : undefined}
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
          >
            {options.map((opt, idx) => {
              const isSel = opt.value === value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="option"
                  aria-selected={isSel}
                  data-idx={idx}
                  tabIndex={-1}
                  className={`${styles.option} ${isSel ? styles.optionActive : ""} ${
                    idx === activeIdx ? styles.optionFocus : ""
                  }`}
                  onMouseEnter={() => setActiveIdx(idx)}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => commit(idx)}
                >
                  <span className={styles.optionLabel}>{opt.label}</span>
                  {isSel && <FiCheck size={15} className={styles.check} />}
                </button>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
