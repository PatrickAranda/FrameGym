import type { Metadata } from 'next';
import { GROUP_TITLES } from './groupTitles';

// Título de la pestaña según el grupo: "FrameGym - Ejercicios de Bíceps"
export async function generateMetadata({
  params,
}: {
  params: Promise<{ grupo: string }>;
}): Promise<Metadata> {
  const { grupo } = await params;
  return { title: GROUP_TITLES[grupo] ?? 'Ejercicios' };
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
