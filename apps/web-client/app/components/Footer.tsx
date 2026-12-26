"use client";

import Link from 'next/link';
import Image from 'next/image';
import styles from './Footer.module.css';
import logoMancuerna from '@/public/images/Mancuerna-Amarilla-Logo.jpg';
import {
  MapPin,
  Phone,
  Mail,
  Clock,
  ShieldCheck,
  ArrowUpRight,
} from 'lucide-react';

// --- Iconos SVG nativos de Redes Sociales ---
const InstagramIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
    <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
    <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
  </svg>
);

const FacebookIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" />
  </svg>
);

const YoutubeIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M2.5 17a24.12 24.12 0 0 1 0-10 2 2 0 0 1 1.4-1.4 49.56 49.56 0 0 1 16.2 0A2 2 0 0 1 21.5 7a24.12 24.12 0 0 1 0 10 2 2 0 0 1-1.4 1.4 49.55 49.55 0 0 1-16.2 0A2 2 0 0 1 2.5 17" />
    <path d="m10 15 5-3-5-3v6Z" />
  </svg>
);

export default function Footer() {
  const currentYear = new Date().getFullYear();

  return (
    <footer className={styles.footer}>
      <div className={styles.footerGlowLine} />

      <div className={styles.footerContainer}>
        {/* COLUMNA 1: IDENTIDAD DE MARCA Y REDES */}
        <div className={styles.brandCol}>
          <div className={styles.logo}>
            <Image
              src={logoMancuerna}
              alt="FrameGym Logo"
              width={40}
              height={40}
              className={styles.logoImage}
            />
            <Link href="/dashboard">
              FRAME<span>GYM</span>
            </Link>
          </div>

          <p className={styles.brandDesc}>
            Centro de Entrenamiento Integral y plataforma inteligente de alto rendimiento.
            Gestiona tus rutinas, nutrición, progreso antropométrico y suplementación en un
            solo ecosistema.
          </p>

          <div className={styles.socialRow}>
            <a
              href="https://instagram.com"
              target="_blank"
              rel="noreferrer"
              className={styles.socialIcon}
              aria-label="Instagram"
            >
              <InstagramIcon />
            </a>
            <a
              href="https://facebook.com"
              target="_blank"
              rel="noreferrer"
              className={styles.socialIcon}
              aria-label="Facebook"
            >
              <FacebookIcon />
            </a>
            <a
              href="https://youtube.com"
              target="_blank"
              rel="noreferrer"
              className={styles.socialIcon}
              aria-label="YouTube"
            >
              <YoutubeIcon />
            </a>
          </div>
        </div>

        {/* COLUMNA 2: NAVEGACIÓN PRINCIPAL */}
        <div className={styles.linksCol}>
          <h4 className={styles.colTitle}>Plataforma</h4>
          <ul className={styles.linkList}>
            <li>
              <Link href="/dashboard">Inicio & Sedes</Link>
            </li>
            <li>
              <Link href="/membresia">Planes y Membresías</Link>
            </li>
            <li>
              <Link href="/tienda">Tienda Oficial (Retiro QR)</Link>
            </li>
            <li>
              <Link href="/rutinas">Creador de Rutinas & FrameBot</Link>
            </li>
            <li>
              <Link href="/progreso">Evolución Corporal y Galería</Link>
            </li>
          </ul>
        </div>

        {/* COLUMNA 3: ECOSISTEMA WIKIMUSCLE Y ATLETA */}
        <div className={styles.linksCol}>
          <h4 className={styles.colTitle}>Herramientas Atleta</h4>
          <ul className={styles.linkList}>
            <li>
              <Link href="/wikimuscle">
                Biblioteca WikiMuscle <ArrowUpRight size={13} />
              </Link>
            </li>
            <li>
              <Link href="/wikimuscle/nutri-guia">NutriGuía y Planes de Dieta</Link>
            </li>
            <li>
              <Link href="/wikimuscle/calculadora-imc">Calculadora de IMC y Grasa</Link>
            </li>
            <li>
              <Link href="/mi-cuenta">Configuración de Mi Cuenta</Link>
            </li>
            <li>
              <Link href="/soporte">Centro de Ayuda y Soporte</Link>
            </li>
          </ul>
        </div>

        {/* COLUMNA 4: HORARIOS Y CONTACTO */}
        <div className={styles.contactCol}>
          <h4 className={styles.colTitle}>Contacto y Horarios</h4>

          <div className={styles.contactItem}>
            <MapPin size={16} className={styles.contactIcon} />
            <span>Sedes en Región Metropolitana, Santiago de Chile</span>
          </div>

          <div className={styles.contactItem}>
            <Clock size={16} className={styles.contactIcon} />
            <div>
              <strong style={{ color: '#f8fafc', display: 'block', fontSize: '0.82rem' }}>
                Lun a Vie: 06:00 – 23:00 hrs
              </strong>
              <span>Sáb, Dom y Festivos: 08:00 – 20:00 hrs</span>
            </div>
          </div>

          <div className={styles.contactItem}>
            <Phone size={16} className={styles.contactIcon} />
            <span>+56 2 2840 9900 / +56 9 7531 8642</span>
          </div>

          <div className={styles.contactItem}>
            <Mail size={16} className={styles.contactIcon} />
            <span>framegymcorp@gmail.com</span>
          </div>
        </div>
      </div>

      {/* BARRA INFERIOR DE COPYRIGHT Y SELLOS */}
      <div className={styles.bottomBar}>
        <div className={styles.bottomBarInner}>
          <p className={styles.copyright}>
            © {currentYear} <strong>FRAMEGYM CHILE</strong>. Todos los derechos reservados.
          </p>

          <div className={styles.securityBadge}>
            <ShieldCheck size={15} color="#facc15" />
            <span>Plataforma Protegida • Pagos Encriptados & Pase QR</span>
          </div>

          <div className={styles.legalLinks}>
            <Link href="/terminos">Términos y Condiciones</Link>
            <span>•</span>
            <Link href="/privacidad">Política de Privacidad</Link>
            <span>•</span>
            <Link href="/reglamento">Reglamento Interno</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}