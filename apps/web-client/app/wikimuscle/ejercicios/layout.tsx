import type { Metadata } from 'next';

// Título de la pestaña: "FrameGym - Ejercicios". Repite la plantilla para que
// las subsecciones también queden como "FrameGym - <sección>".
export const metadata: Metadata = {
  title: { default: 'Ejercicios', template: 'FrameGym - %s' },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
