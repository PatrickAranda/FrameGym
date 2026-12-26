'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { auth } from '../../lib/firebase';
import { onAuthStateChanged } from 'firebase/auth';
import Navbar from '../components/Navbar';
import Footer from '@/app/components/Footer';
import Link from 'next/link';
import styles from './WikiMuscleMenu.module.css';

import {
  ArrowUpRight,
  BicepsFlexed,
  BookOpen,
  Check,
  Flame,
  Salad,
  Scale,
  type LucideIcon,
} from 'lucide-react';

interface MenuItem {
  id: string;
  href: string;
  Icon: LucideIcon;
  tag: string;
  title: string;
  subtitle: string;
  features: string[];
}

const MENU_ITEMS: MenuItem[] = [
  {
    id: 'imc',
    href: '/wikimuscle/calculadora-imc',
    Icon: Scale,
    tag: 'Herramienta',
    title: 'Calculadora de IMC',
    subtitle: 'Descubre tu Índice de Masa Corporal en segundos.',
    features: ['Resultado con clasificación', 'Tabla de peso por altura'],
  },
  {
    id: 'nutricion',
    href: '/wikimuscle/nutri-guia',
    Icon: Salad,
    tag: 'Nutrición',
    title: 'Nutri-Guía',
    subtitle: 'Ponte al corriente con las mejores dietas y planes.',
    features: ['Catálogo de planes', 'Filtros por objetivo'],
  },
  {
    id: 'calorias',
    href: '/wikimuscle/calculadora-calorias',
    Icon: Flame,
    tag: 'Herramienta',
    title: 'Calculadora de Calorías',
    subtitle: 'Estima tus necesidades calóricas según tu objetivo.',
    features: ['Gasto diario estimado', 'Ajuste por actividad'],
  },
  {
    id: 'musculos',
    href: '/wikimuscle/atlas-muscular',
    Icon: BicepsFlexed,
    tag: 'Anatomía',
    title: 'Atlas Muscular',
    subtitle: 'Explora cada grupo muscular y sus mejores ejercicios.',
    features: ['Modelo interactivo', 'Ejercicios por zona'],
  },
];

export default function WikiMuscleMenuPage() {
  const router = useRouter();
  const [expandedCard, setExpandedCard] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (!user) {
        router.push('/login');
      }
    });
    return () => unsubscribe();
  }, [router]);

  // Precarga las rutas para que la transición sea instantánea
  useEffect(() => {
    MENU_ITEMS.forEach((item) => router.prefetch(item.href));
  }, [router]);

  const handleLogout = async () => {
    try {
      await auth.signOut();
      router.push('/login');
    } catch (error) {
      console.error('Error al cerrar sesión:', error);
    }
  };

  const handleCardClick = (e: React.MouseEvent, cardId: string, href: string) => {
    // Respeta ctrl/cmd+clic para abrir en otra pestaña
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    if (expandedCard) return;
    setExpandedCard(cardId);
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    setTimeout(() => router.push(href), reduceMotion ? 0 : 550);
  };

  return (
    <div className={styles.pageContainer}>
      <Navbar onLogout={handleLogout} />
      <main className={`${styles.mainContent} fg-page-enter`}>
        <header className={`${styles.titleContainer} ${expandedCard ? styles.fadeOut : ''}`}>
          <span className={styles.kicker}>
            <BookOpen size={14} /> Biblioteca del atleta
          </span>
          <h1 className={styles.title}>WikiMuscle</h1>
          <p className={styles.subtitle}>
            Herramientas, nutrición y anatomía para entrenar con criterio.
          </p>
        </header>

        <div className={styles.menuGrid} data-tour="wiki-herramientas">
          {MENU_ITEMS.map((item, index) => {
            const isExpanded = expandedCard === item.id;
            const isDimmed = expandedCard !== null && !isExpanded;
            return (
              <Link
                key={item.id}
                href={item.href}
                prefetch
                style={{ '--delay': `${index * 90}ms` } as React.CSSProperties}
                className={`${styles.menuCard} ${isExpanded ? styles.expanded : ''} ${
                  isDimmed ? styles.dimmed : ''
                }`}
                onClick={(e) => handleCardClick(e, item.id, item.href)}
              >
                <span className={styles.shine} aria-hidden="true" />
                <item.Icon className={styles.ghostIcon} aria-hidden="true" strokeWidth={1} />

                <div className={styles.cardTop}>
                  <span className={styles.iconBadge}>
                    <item.Icon size={30} strokeWidth={1.8} />
                  </span>
                  <span className={styles.tag}>{item.tag}</span>
                </div>

                <div className={styles.textContainer}>
                  <span className={styles.cardTitle}>{item.title}</span>
                  <span className={styles.cardSubtitle}>{item.subtitle}</span>
                </div>

                <ul className={styles.featureList}>
                  {item.features.map((f) => (
                    <li key={f}>
                      <Check size={13} strokeWidth={3} /> {f}
                    </li>
                  ))}
                </ul>

                <div className={styles.cardFooter}>
                  <span>{isExpanded ? 'Abriendo…' : 'Abrir'}</span>
                  <span className={styles.arrowCircle}>
                    <ArrowUpRight size={16} strokeWidth={2.4} />
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      </main>

      <Footer />
    </div>
  );
}
