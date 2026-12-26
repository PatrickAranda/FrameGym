"use client";

import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { animate, motion, useInView, useReducedMotion } from "framer-motion";

const EASE = [0.22, 1, 0.36, 1] as const;

/**
 * Secciones apiladas: cada `[data-stack]` es `position: sticky`. Si una sección es más alta que
 * la ventana, se fija cuando su borde inferior toca el fondo (`--stick-top` negativo), así nunca
 * se esconde contenido. Mientras la siguiente sección sube encima, la de abajo recibe
 * `--cover` (0 → 1) para encogerse y oscurecerse.
 */
export function useStackedSections(containerRef: RefObject<HTMLElement | null>) {
  const reduceMotion = useReducedMotion() ?? false;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const sections = Array.from(container.querySelectorAll<HTMLElement>("[data-stack]"));

    const measure = () => {
      const vh = window.innerHeight;
      sections.forEach((s) => {
        s.style.setProperty("--stick-top", `${Math.min(0, vh - s.offsetHeight)}px`);
      });
    };

    let frame = 0;
    const update = () => {
      frame = 0;
      if (reduceMotion) return;
      const vh = window.innerHeight;
      sections.forEach((s, i) => {
        const next = sections[i + 1];
        if (!next) return;
        const top = next.getBoundingClientRect().top;
        const cover = Math.min(1, Math.max(0, 1 - top / vh));
        s.style.setProperty("--cover", cover.toFixed(3));
      });
    };
    const onScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };

    const ro = new ResizeObserver(() => {
      measure();
      update();
    });
    sections.forEach((s) => ro.observe(s));
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", onScroll, { passive: true });
    measure();
    update();

    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", onScroll);
      if (frame) window.cancelAnimationFrame(frame);
      sections.forEach((s) => s.style.removeProperty("--cover"));
    };
  }, [containerRef, reduceMotion]);
}

/**
 * Posición "real" de una sección en el documento (sin el desplazamiento sticky), para que los
 * enlaces del menú funcionen también hacia secciones que ya quedaron fijadas arriba.
 */
export function scrollToStackSection(id: string, smooth: boolean) {
  const target = document.getElementById(id);
  if (!target?.parentElement) return;
  const siblings = Array.from(target.parentElement.children) as HTMLElement[];
  if (siblings[0] === target) {
    window.scrollTo({ top: 0, behavior: smooth ? "smooth" : "auto" });
    return;
  }
  let top = target.parentElement.getBoundingClientRect().top + window.scrollY;
  for (const el of siblings) {
    if (el === target) break;
    top += el.offsetHeight;
  }
  window.scrollTo({ top, behavior: smooth ? "smooth" : "auto" });
}

/** Aparece al entrar en pantalla (desplazamiento + desenfoque). */
export function Reveal({
  children,
  delay = 0,
  y = 40,
  x = 0,
  className,
  as = "div",
}: {
  children: ReactNode;
  delay?: number;
  y?: number;
  x?: number;
  className?: string;
  as?: "div" | "li" | "article" | "span";
}) {
  const Comp = motion[as];
  return (
    <Comp
      className={className}
      initial={{ opacity: 0, y, x, filter: "blur(8px)" }}
      whileInView={{ opacity: 1, y: 0, x: 0, filter: "blur(0px)" }}
      viewport={{ once: true, amount: 0.25 }}
      transition={{ duration: 0.8, delay, ease: EASE }}
    >
      {children}
    </Comp>
  );
}

/** Título que entra palabra por palabra. Las palabras dentro de `highlight` van en amarillo. */
export function SplitHeading({
  text,
  highlight,
  className,
  highlightClassName,
  as = "h2",
}: {
  text: string;
  highlight?: string;
  className?: string;
  highlightClassName?: string;
  as?: "h1" | "h2";
}) {
  const Tag = motion[as];
  const words = text.split(" ");
  const hl = highlight ? highlight.split(" ") : [];
  return (
    <Tag
      className={className}
      initial="hidden"
      whileInView="show"
      viewport={{ once: true, amount: 0.4 }}
      transition={{ staggerChildren: 0.07 }}
      aria-label={highlight ? `${text} ${highlight}` : text}
    >
      {[...words.map((w) => ({ w, hl: false })), ...hl.map((w) => ({ w, hl: true }))].map(({ w, hl: isHl }, i) => (
        <span key={i} aria-hidden style={{ display: "inline-block", overflow: "hidden", verticalAlign: "top", paddingBottom: "0.08em" }}>
          <motion.span
            style={{ display: "inline-block" }}
            className={isHl ? highlightClassName : undefined}
            variants={{
              hidden: { y: "110%", rotate: 6 },
              show: { y: "0%", rotate: 0, transition: { duration: 0.75, ease: EASE } },
            }}
          >
            {w}
            {" "}
          </motion.span>
        </span>
      ))}
    </Tag>
  );
}

/** Contador que sube hasta `to` al entrar en pantalla. */
export function CountUp({ to, suffix = "", prefix = "", duration = 1.6 }: { to: number; suffix?: string; prefix?: string; duration?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.6 });
  const reduceMotion = useReducedMotion() ?? false;
  const [value, setValue] = useState(0);

  useEffect(() => {
    if (!inView || reduceMotion) return;
    const controls = animate(0, to, {
      duration,
      ease: EASE,
      onUpdate: (v) => setValue(Math.round(v)),
    });
    return () => controls.stop();
  }, [inView, reduceMotion, to, duration]);

  return (
    <span ref={ref}>
      {prefix}
      {reduceMotion && inView ? to : value}
      {suffix}
    </span>
  );
}

/** Barra que se llena al entrar en pantalla. */
export function FillBar({ percent, className, fillClassName }: { percent: number; className?: string; fillClassName?: string }) {
  return (
    <div className={className}>
      <motion.div
        className={fillClassName}
        initial={{ width: "0%" }}
        whileInView={{ width: `${percent}%` }}
        viewport={{ once: true, amount: 0.8 }}
        transition={{ duration: 1.4, ease: EASE }}
      />
    </div>
  );
}
