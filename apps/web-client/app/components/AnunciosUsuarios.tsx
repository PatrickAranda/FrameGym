'use client';

import React, { useEffect, useState, useMemo } from 'react';
import styles from './AnunciosUsuarios.module.css';
import Bone, { times } from './skeleton/Bone';
import AnuncioDetailModal from './AnuncioDetailModal';
import {
  FiVolume2,
  FiCalendar,
  FiZap,
  FiClock,
  FiAlertTriangle,
  FiStar,
  FiArrowRight,
} from 'react-icons/fi';
import { apiFetch } from '@/lib/api-fetch';

interface Anuncio {
  id: string;
  titulo?: string;
  title?: string;
  contenido?: string;
  descripcion?: string;
  mensaje?: string;
  content?: string;
  categoria?: string;
  tipo?: string;
  type?: string;
  imagenUrl?: string;
  imageUrl?: string;
  fecha?: any;
  createdAt?: any;
}

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';

const CATEGORIES = [
  { key: 'Todos', label: 'Todos' },
  { key: 'Promoción', label: 'Promoción' },
  { key: 'Horario', label: 'Horario' },
  { key: 'Evento', label: 'Evento' },
  { key: 'Mantenimiento', label: 'Mantenimiento' },
];

export default function AnunciosUsuario() {
  const [anuncios, setAnuncios] = useState<Anuncio[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState<string>('Todos');
  const [selectedAnuncio, setSelectedAnuncio] = useState<Anuncio | null>(null);

  useEffect(() => {
    const fetchAnuncios = async () => {
      try {
        const res = await apiFetch(`${API_URL.replace(/\/$/, '')}/anuncios`, { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data)) {
            setAnuncios(data);
          } else if (data && Array.isArray(data.anuncios)) {
            setAnuncios(data.anuncios);
          }
        }
      } catch (err) {
        console.error('Error cargando anuncios:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchAnuncios();
  }, [API_URL]);

  const normalizeStr = (str: string) =>
    (str || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');

  const getCategoryMeta = (rawCat?: string) => {
    const norm = normalizeStr(rawCat || '');
    if (norm.includes('promo')) {
      return {
        label: 'PROMOCIÓN',
        badgeClass: styles.badgePromo,
        textClass: styles.textPromo,
        icon: <FiZap size={12} />,
      };
    }
    if (norm.includes('horario')) {
      return {
        label: 'HORARIO ESPECIAL',
        badgeClass: styles.badgeHorario,
        textClass: styles.textHorario,
        icon: <FiClock size={12} />,
      };
    }
    if (norm.includes('mantenimiento') || norm.includes('cierre')) {
      return {
        label: 'MANTENIMIENTO',
        badgeClass: styles.badgeMantenimiento,
        textClass: styles.textMantenimiento,
        icon: <FiAlertTriangle size={12} />,
      };
    }
    return {
      label: 'EVENTO / CLASE',
      badgeClass: styles.badgeEvento,
      textClass: styles.textEvento,
      icon: <FiStar size={12} />,
    };
  };

  const formatDate = (rawDate: any) => {
    if (!rawDate) return 'Reciente';
    try {
      let d: Date;
      if (rawDate._seconds) d = new Date(rawDate._seconds * 1000);
      else if (rawDate.seconds) d = new Date(rawDate.seconds * 1000);
      else d = new Date(rawDate);

      if (isNaN(d.getTime())) return String(rawDate);
      return d.toLocaleDateString('es-CL', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
    } catch {
      return 'Reciente';
    }
  };

  const filteredAnuncios = useMemo(() => {
    if (selectedCategory === 'Todos') return anuncios;
    const target = normalizeStr(selectedCategory);
    return anuncios.filter((a) => {
      const cat = normalizeStr(a.categoria || a.tipo || a.type || '');
      const title = normalizeStr(a.titulo || a.title || '');
      return cat.includes(target) || title.includes(target);
    });
  }, [anuncios, selectedCategory]);

  if (loading) {
    return (
      <AnunciosSkeleton />
    );
  }

  if (anuncios.length === 0) {
    return null; // Oculta la sección limpiamente si no hay anuncios publicados
  }

  return (
    <section className={styles.boardSection} data-tour="inicio-anuncios">
      {/* CABECERA: título + contador, subtítulo, filtros y selector de vista */}
      <div className={styles.boardHeader}>
        <div className={styles.titleHeadingRow}>
          <span className={styles.megaphoneBox}>
            <FiVolume2 size={18} />
          </span>
          <h2 className={styles.boardTitle}>Tablón de anuncios</h2>
          <span className={styles.counterBadge}>{filteredAnuncios.length}</span>
        </div>
        <p className={styles.boardSubtitle}>
          Novedades, horarios y promociones exclusivas de tu sede FrameGym
        </p>
      </div>

      <div className={styles.topControlBar}>
        <div className={styles.pillsGroup}>
          {CATEGORIES.map((cat) => {
            const isActive = selectedCategory === cat.key;
            return (
              <button
                key={cat.key}
                type="button"
                onClick={() => setSelectedCategory(cat.key)}
                className={`${styles.categoryPill} ${
                  isActive ? styles.categoryPillActive : ''
                }`}
              >
                <span>{cat.label}</span>
              </button>
            );
          })}
        </div>

      </div>

      {/* VISTA EN TARJETAS: 2 columnas; si el total es impar, el último anuncio
          ocupa todo el ancho como fila compacta */}
      {filteredAnuncios.length === 0 ? (
          <div className={styles.emptyFilterState}>
            No hay anuncios en esta categoría por ahora.
          </div>
        ) : (
        <div className={styles.cardsGrid}>
          {filteredAnuncios.map((item, idx) => {
            const tituloAnuncio = item.titulo || item.title || 'Sin título';
            const bodyText =
              item.contenido || item.descripcion || item.mensaje || item.content || '';
            const imgSrc = item.imagenUrl || item.imageUrl || '/images/Tienda.jpg';
            const meta = getCategoryMeta(item.categoria || item.tipo || item.type || tituloAnuncio);
            const isWideLast =
              filteredAnuncios.length % 2 === 1 && idx === filteredAnuncios.length - 1;

            if (isWideLast) {
              return (
                <article
                  key={item.id}
                  className={`${styles.announcementCard} ${styles.wideCard}`}
                  style={{ animationDelay: `${idx * 60}ms` }}
                  onClick={() => setSelectedAnuncio(item)}
                >
                  <div className={styles.wideThumb}>
                    <img src={imgSrc} alt={tituloAnuncio} className={styles.cardImage} />
                  </div>
                  <div className={styles.wideInfo}>
                    <span className={`${styles.wideCategory} ${meta.textClass}`}>
                      {meta.icon}
                      {meta.label}
                    </span>
                    <h3 className={styles.wideTitle}>{tituloAnuncio}</h3>
                    {bodyText && <p className={styles.wideExcerpt}>{bodyText}</p>}
                  </div>
                  <button
                    type="button"
                    className={styles.wideLink}
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedAnuncio(item);
                    }}
                  >
                    Ver anuncio completo <FiArrowRight size={14} strokeWidth={2.6} />
                  </button>
                </article>
              );
            }

            return (
              <article
                key={item.id}
                className={styles.announcementCard}
                style={{ animationDelay: `${idx * 60}ms` }}
                onClick={() => setSelectedAnuncio(item)}
              >
                <div className={styles.cardSide}>
                  <div className={styles.cardImageWrapper}>
                    <img src={imgSrc} alt={tituloAnuncio} className={styles.cardImage} />
                  </div>
                  <span className={`${styles.categoryBlock} ${meta.badgeClass}`}>
                    {meta.icon}
                    <span>{meta.label}</span>
                  </span>
                  <span className={styles.brandTag}>FrameGym oficial</span>
                  <span className={styles.dateLabel}>
                    <FiCalendar size={12} />
                    {formatDate(item.fecha || item.createdAt)}
                  </span>
                </div>

                <div className={styles.cardBody}>
                  <h3 className={styles.cardTitle}>{tituloAnuncio}</h3>
                  <p className={styles.cardExcerpt}>{bodyText}</p>

                  <button
                    type="button"
                    className={styles.readMoreBtn}
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedAnuncio(item);
                    }}
                  >
                    <span>Ver anuncio completo</span>
                    <FiArrowRight size={15} strokeWidth={2.6} className={styles.readMoreArrow} />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* MODAL DE DETALLE: imagen ampliable + información estructurada */}
      <AnuncioDetailModal
        onClose={() => setSelectedAnuncio(null)}
        anuncio={
          selectedAnuncio
            ? (() => {
                const titulo = selectedAnuncio.titulo || selectedAnuncio.title || 'Sin título';
                const meta = getCategoryMeta(
                  selectedAnuncio.categoria || selectedAnuncio.tipo || selectedAnuncio.type || titulo,
                );
                return {
                  title: titulo,
                  body:
                    selectedAnuncio.contenido ||
                    selectedAnuncio.descripcion ||
                    selectedAnuncio.mensaje ||
                    selectedAnuncio.content ||
                    '',
                  imageUrl: selectedAnuncio.imagenUrl || selectedAnuncio.imageUrl || '/images/Tienda.jpg',
                  dateText: formatDate(selectedAnuncio.fecha || selectedAnuncio.createdAt),
                  categoryLabel: meta.label,
                  categoryIcon: meta.icon,
                  categoryBadgeClass: meta.badgeClass,
                };
              })()
            : null
        }
      />
    </section>
  );
}
/** Skeleton del tablón: misma cabecera de filtros y tarjetas que la vista real. */
export function AnunciosSkeleton() {
  return (
    <section className={styles.boardSection} aria-busy="true" aria-label="Cargando tablón de anuncios">
      <div className={styles.boardHeader}>
        <div className={styles.titleHeadingRow}>
          <span className={styles.megaphoneBox}><Bone w={18} h={18} r={5} /></span>
          <h2 className={styles.boardTitle}>Tablón de anuncios</h2>
        </div>
        <Bone w={320} h={11} />
      </div>
      <div className={styles.topControlBar}>
        <div className={styles.pillsGroup}>
          {[58, 96, 74, 66, 116].map((w, i) => <Bone key={i} w={w} h={30} r={999} />)}
        </div>
      </div>
      <div className={styles.cardsGrid}>
        {times(4, (i) => (
          <article key={i} className={styles.announcementCard}>
            <div className={styles.cardSide}>
              <div className={styles.cardImageWrapper}><Bone w="100%" h="100%" r={0} /></div>
              <Bone h={26} r={6} />
              <Bone w={100} h={10} />
              <Bone w={70} h={10} />
            </div>
            <div className={styles.cardBody}>
              <Bone w="85%" h={16} />
              <Bone w="60%" h={16} />
              <Bone h={10} style={{ marginTop: 6 }} />
              <Bone h={10} />
              <Bone w="70%" h={10} />
              <Bone h={34} r={8} style={{ marginTop: 'auto' }} />
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
