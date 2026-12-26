'use client';

import { API_BASE_URL } from '@/lib/api-config';
import { useEffect, useState } from 'react';
import { auth } from '../../lib/firebase';
import { onAuthStateChanged, User } from 'firebase/auth';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import styles from './Dashboard.module.css';
import Image from 'next/image';
import AnunciosUsuario from '../components/AnunciosUsuarios';
import MisClasesInicio from '../components/MisClasesInicio';
import { FiZap, FiArrowRight } from 'react-icons/fi';
import DashboardSkeleton from './DashboardSkeleton';
import { apiFetch } from '@/lib/api-fetch';

interface UserProfile {
  nombre: string;
  apellido: string;
  email: string;
}

const API_TIENDA = `${API_BASE_URL}/tienda`;

export default function DashboardPage() {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [discountEvent, setDiscountEvent] = useState<any>(null);
  const router = useRouter();

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      if (currentUser) {
        setUser(currentUser);
        try {
          const token = await currentUser.getIdToken();
          const response = await apiFetch(`${API_BASE_URL}/auth/profile`, {
            headers: { Authorization: `Bearer ${token}` },
          });

          if (!response.ok) throw new Error('No se pudo obtener el perfil.');

          const userProfileData = await response.json();
          setProfile(userProfileData);
        } catch (error) {
          console.error(error);
        }

        // Consultar si existe un Evento Temporal de Descuento activo en la Tienda
        try {
          const eventRes = await apiFetch(`${API_TIENDA}/discount-event`);
          if (eventRes.ok) {
            const eventData = await eventRes.json();
            if (eventData?.isCurrentlyActive) {
              setDiscountEvent(eventData);
            } else {
              setDiscountEvent(null);
            }
          }
        } catch (err) {
          console.error('Error consultando evento de tienda:', err);
        }
      } else {
        router.push('/login');
      }
    });
    return () => unsubscribe();
  }, [router]);

  const handleLogout = async () => {
    try {
      await auth.signOut();
      router.push('/login');
    } catch (error) {
      console.error('Error al cerrar sesión:', error);
    }
  };

  if (!user || !profile) {
    return (
      <DashboardSkeleton />
    );
  }

  return (
    <div className={styles.pageContainer}>
      <Navbar onLogout={handleLogout} />

      <main className={`${styles.mainContent} fg-page-enter`}>
        <div className={styles.textWrapper} data-tour="inicio-saludo">
          <h1 className={styles.pageTitle}>HOLA, {profile.nombre}</h1>
          <p className={styles.subtitle}>
            ¡Bienvenido de vuelta al entrenamiento! 💪
          </p>
        </div>

        {/* Banner de Evento Temporal de Descuento Masivo (cuando está activo) */}
        {discountEvent && discountEvent.isCurrentlyActive && (
          <section className={styles.eventAnnouncementBanner}>
            <div className={styles.eventBannerLeft}>
              <span className={styles.eventLiveTag}>
                <FiZap size={14} /> EVENTO TEMPORAL ACTIVO
              </span>
              <h3>
                {discountEvent.eventName} — ¡HASTA {discountEvent.discountPercent}% OFF EN PRODUCTOS SELECCIONADOS!
              </h3>
              <p>
                Válido desde{' '}
                {new Date(discountEvent.startTime).toLocaleString('es-CL')} hasta{' '}
                {new Date(discountEvent.endTime).toLocaleString('es-CL')}
              </p>
            </div>

            <Link href="/tienda" className={styles.eventFilterBtn}>
              <span>VER OFERTAS DEL EVENTO</span>
              <span className={styles.eventArrowCircle}>
                <FiArrowRight size={16} strokeWidth={2.8} />
              </span>
            </Link>
          </section>
        )}

        {/* Sección de Anuncios del Gimnasio */}
        <AnunciosUsuario />

        {/* Mis clases/sesiones y clases disponibles para unirse */}
        <MisClasesInicio />

        {/* Banner con enlace directo a /tienda */}
        <section className={styles.bannerWrapper} data-tour="inicio-tienda">
          <Link
            href="/tienda"
            className={styles.bannerContainer}
            style={{ display: 'block', width: '100%' }}
          >
            <Image
              src="/images/Tienda.jpg"
              alt="Banner publicitario Tienda"
              fill
              style={{ objectFit: 'cover', cursor: 'pointer' }}
              priority
            />
          </Link>
        </section>
      </main>

      <Footer />
    </div>
  );
}