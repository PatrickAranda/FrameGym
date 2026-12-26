import type { Metadata } from 'next';

// Título de la pestaña: el layout raíz lo convierte en "FrameGym - Calculadora de IMC"
export const metadata: Metadata = { title: 'Calculadora de IMC' };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
