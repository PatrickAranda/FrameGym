import type { Metadata } from 'next';

// Título de la pestaña: el layout raíz lo convierte en "FrameGym - Atlas muscular"
export const metadata: Metadata = { title: 'Atlas muscular' };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
