/**
 * Utilidades de animación del creador de rutinas (vuelo Biblioteca → formulario).
 */

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Animación de "vuelo": clona el avatar del ejercicio en la Biblioteca y lo
 * desplaza en arco hasta la tarjeta recién creada en el formulario de rutina.
 */
export function runExerciseFlyAnimation(
  sourceEl: HTMLElement,
  sourceRect: DOMRect,
  card: HTMLElement,
  onLand?: () => void,
) {
  const revealCard = () => {
    card.style.opacity = '';
    card.style.animation = '';
    card.animate(
      [
        { opacity: 0, translate: '0 10px', boxShadow: '0 0 0 0 rgba(251,191,36,0)' },
        { opacity: 1, translate: '0 0', boxShadow: '0 0 0 2px rgba(251,191,36,0.75), 0 0 28px rgba(251,191,36,0.35)', offset: 0.45 },
        { opacity: 1, translate: '0 0', boxShadow: '0 0 0 0 rgba(251,191,36,0)' },
      ],
      { duration: 900, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
    );
    const targetAvatar = card.querySelector<HTMLElement>('[data-fly-target]');
    targetAvatar?.animate(
      [{ scale: '0.6' }, { scale: '1.15', offset: 0.6 }, { scale: '1' }],
      { duration: 420, easing: 'cubic-bezier(0.34, 1.56, 0.64, 1)' },
    );
    onLand?.();
  };

  if (prefersReducedMotion()) {
    revealCard();
    return;
  }

  // Posición final de la tarjeta (si queda fuera de la pantalla, hacemos scroll en paralelo)
  const targetEl =
    card.querySelector<HTMLElement>('[data-fly-target]') || card;
  const cardRect = card.getBoundingClientRect();
  const targetRect = targetEl.getBoundingClientRect();
  const viewportH = window.innerHeight;
  let scrollDelta = 0;
  if (cardRect.top < 80 || cardRect.bottom > viewportH - 24) {
    const maxScroll =
      document.documentElement.scrollHeight - viewportH - window.scrollY;
    const desired = cardRect.top - viewportH * 0.3;
    scrollDelta = Math.max(-window.scrollY, Math.min(maxScroll, desired));
    window.scrollTo({ top: window.scrollY + scrollDelta, behavior: 'smooth' });
  }

  const ghost = sourceEl.cloneNode(true) as HTMLElement;
  ghost.removeAttribute('data-fly-src');
  Object.assign(ghost.style, {
    position: 'fixed',
    left: `${sourceRect.left}px`,
    top: `${sourceRect.top}px`,
    width: `${sourceRect.width}px`,
    height: `${sourceRect.height}px`,
    margin: '0',
    zIndex: '9999',
    pointerEvents: 'none',
    borderRadius: '50%',
    boxShadow: '0 0 0 3px rgba(251,191,36,0.45), 0 14px 32px rgba(251,191,36,0.35)',
    willChange: 'transform, opacity',
  } as Partial<CSSStyleDeclaration>);
  document.body.appendChild(ghost);

  const startX = sourceRect.left + sourceRect.width / 2;
  const startY = sourceRect.top + sourceRect.height / 2;
  const endX = targetRect.left + targetRect.width / 2;
  const endY = targetRect.top - scrollDelta + targetRect.height / 2;
  const dx = endX - startX;
  const dy = endY - startY;
  const endScale = targetRect.width / Math.max(1, sourceRect.width);
  // Punto de control para el arco (sube por encima de ambos puntos)
  const ctrlX = dx * 0.5;
  const ctrlY = Math.min(0, dy) - 110;

  const frames: Keyframe[] = [];
  const STEPS = 16;
  for (let i = 0; i <= STEPS; i++) {
    const t = i / STEPS;
    const x = 2 * (1 - t) * t * ctrlX + t * t * dx;
    const y = 2 * (1 - t) * t * ctrlY + t * t * dy;
    const scale = t < 0.35 ? 1 + (t / 0.35) * 0.35 : 1.35 + ((t - 0.35) / 0.65) * (endScale - 1.35);
    frames.push({
      transform: `translate(${x}px, ${y}px) scale(${scale}) rotate(${t * 360}deg)`,
      opacity: t > 0.92 ? 0.85 : 1,
      offset: t,
    });
  }

  const anim = ghost.animate(frames, {
    duration: 720,
    easing: 'cubic-bezier(0.45, 0, 0.2, 1)',
    fill: 'forwards',
  });
  let landed = false;
  const land = () => {
    if (landed) return;
    landed = true;
    ghost.remove();
    revealCard();
  };
  anim.onfinish = land;
  anim.oncancel = land;
  // Red de seguridad por si la pestaña pierde el foco y la animación no termina
  window.setTimeout(land, 1400);
}
