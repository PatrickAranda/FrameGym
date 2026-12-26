"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { motion, useInView, useReducedMotion, type PanInfo } from "framer-motion";
import styles from "./StoreCarousel.module.css";

export interface StoreSlide {
  id: string;
  video: string;
  tag: string;
  title: string;
  description: string;
}

const AUTOPLAY_MS = 7000;

function wrapOffset(index: number, active: number, total: number) {
  let offset = index - active;
  if (offset > total / 2) offset -= total;
  if (offset < -total / 2) offset += total;
  return offset;
}

export default function StoreCarousel({ slides }: { slides: StoreSlide[] }) {
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const videoRefs = useRef<Array<HTMLVideoElement | null>>([]);
  const inView = useInView(rootRef, { amount: 0.35 });
  const reduceMotion = useReducedMotion() ?? false;
  const total = slides.length;

  const go = useCallback((dir: number) => setActive((a) => (a + dir + total) % total), [total]);

  // Solo se reproduce el video del centro, y solo si el carrusel está a la vista.
  useEffect(() => {
    videoRefs.current.forEach((v, i) => {
      if (!v) return;
      if (i === active && inView) {
        v.play().catch(() => {});
      } else {
        v.pause();
      }
    });
  }, [active, inView]);

  const autoplay = inView && !paused && !reduceMotion;
  useEffect(() => {
    if (!autoplay) return;
    const id = window.setTimeout(() => go(1), AUTOPLAY_MS);
    return () => window.clearTimeout(id);
  }, [autoplay, active, go]);

  const onDragEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.x < -60 || info.velocity.x < -400) go(1);
    else if (info.offset.x > 60 || info.velocity.x > 400) go(-1);
  };

  return (
    <div
      ref={rootRef}
      className={styles.carousel}
      role="region"
      aria-roledescription="carrusel"
      aria-label="Videos de la tienda FrameGym"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") go(1);
        if (e.key === "ArrowLeft") go(-1);
      }}
    >
      <div className={styles.track}>
        {slides.map((s, i) => {
          const offset = wrapOffset(i, active, total);
          const isActive = offset === 0;
          const abs = Math.abs(offset);
          return (
            <motion.article
              key={s.id}
              className={`${styles.slide} ${isActive ? styles.slideActive : ""}`}
              aria-roledescription="diapositiva"
              aria-label={`${i + 1} de ${total}: ${s.title}`}
              aria-hidden={!isActive}
              animate={{
                x: `${offset * 68}%`,
                scale: 1 - abs * 0.16,
                rotateY: reduceMotion ? 0 : offset * -22,
                opacity: abs > 1 ? 0 : 1 - abs * 0.35,
                filter: isActive ? "brightness(1)" : "brightness(0.55)",
              }}
              transition={{ type: "spring", stiffness: 180, damping: 26 }}
              style={{ zIndex: 10 - abs }}
              drag={isActive ? "x" : false}
              dragConstraints={{ left: 0, right: 0 }}
              dragElastic={0.25}
              onDragEnd={onDragEnd}
              onClick={() => !isActive && setActive(i)}
            >
              <div className={styles.media}>
                <video
                  ref={(el) => {
                    videoRefs.current[i] = el;
                  }}
                  src={s.video}
                  loop
                  muted
                  playsInline
                  preload={isActive ? "auto" : "metadata"}
                  disablePictureInPicture
                  controlsList="nodownload nofullscreen noremoteplayback"
                  className={styles.video}
                />
                <span className={styles.tag}>{s.tag}</span>
                <div className={styles.mediaShade} />
              </div>
              <div className={styles.body}>
                <h3>{s.title}</h3>
                <p>{s.description}</p>
                <Link href="/login" className={styles.cta} tabIndex={isActive ? 0 : -1}>
                  Ver catálogo en Tienda <span aria-hidden>→</span>
                </Link>
              </div>
            </motion.article>
          );
        })}
      </div>

      <div className={styles.controls}>
        <button type="button" className={styles.arrow} onClick={() => go(-1)} aria-label="Video anterior">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="m15 18-6-6 6-6" />
          </svg>
        </button>

        <div className={styles.dots}>
          {slides.map((s, i) => (
            <button
              key={s.id}
              type="button"
              className={`${styles.dot} ${i === active ? styles.dotActive : ""}`}
              onClick={() => setActive(i)}
              aria-label={`Ir a ${s.title}`}
              aria-current={i === active}
            >
              {i === active && autoplay && (
                <span key={`p-${active}`} className={styles.dotProgress} style={{ animationDuration: `${AUTOPLAY_MS}ms` }} />
              )}
            </button>
          ))}
        </div>

        <button type="button" className={styles.arrow} onClick={() => go(1)} aria-label="Video siguiente">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="m9 18 6-6-6-6" />
          </svg>
        </button>
      </div>
    </div>
  );
}
