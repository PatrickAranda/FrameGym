import type { Metadata } from 'next';

// Título de la pestaña: el layout raíz lo convierte en "FrameGym - Calculadora de calorías"
export const metadata: Metadata = { title: 'Calculadora de calorías' };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
