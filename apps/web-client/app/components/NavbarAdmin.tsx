'use client';

import React, { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import styles from './Navbaradmin.module.css';
import ThemeToggle from './theme/ThemeToggle';
import AtlasOpsChat from './ops/AtlasOpsChat';
import PanelMobileBar from './PanelMobileBar';
import {
  FiHome,
  FiUsers,
  FiCreditCard,
  FiShoppingBag,
  FiPackage,
  FiTruck,
  FiMapPin,
  FiActivity,
  FiCpu,
  FiBookOpen,
  FiHeart,
  FiBell,
  FiHelpCircle,
  FiLogOut,
} from 'react-icons/fi';
import { apiFetch } from '@/lib/api-fetch';

interface NavbarAdminProps {
  adminName?: string;
  adminRole?: string;
  onLogout?: () => void;
}

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';

export default function NavbarAdmin({
  adminName = 'Administrador',
  onLogout,
}: NavbarAdminProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [unresolvedCount, setUnresolvedCount] = useState<number>(0);
  // Menú lateral abierto en celular (en escritorio siempre se ve)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Ir a una sección también cierra el menú del celular
  const go = (path: string) => {
    setMobileMenuOpen(false);
    router.push(path);
  };

  useEffect(() => {
    let isMounted = true;

    const fetchUnresolvedReports = async () => {
      try {
        const [resSoporte, resMaquinas] = await Promise.all([
          apiFetch(`${API_URL}/soporte/admin/todos`).catch(() => null),
          apiFetch(`${API_URL}/soporte/admin/maquinas`).catch(() => null),
        ]);

        let totalPending = 0;

        if (resSoporte && resSoporte.ok) {
          const tickets = await resSoporte.json();
          if (Array.isArray(tickets)) {
            totalPending += tickets.filter((t: any) => !t.respuesta).length;
          }
        }

        if (resMaquinas && resMaquinas.ok) {
          const machineReports = await resMaquinas.json();
          if (Array.isArray(machineReports)) {
            totalPending += machineReports.filter(
              (r: any) =>
                String(r.estadoTicket || 'PENDIENTE').toUpperCase() !==
                'RESUELTO',
            ).length;
          }
        }

        if (isMounted) {
          setUnresolvedCount(totalPending);
        }
      } catch (error) {
        console.error('Error obteniendo conteo de reportes pendientes:', error);
      }
    };

    fetchUnresolvedReports();
    // Cada consulta lee todos los tickets y reportes: refrescar cada 2 min y
    // solo con la pestaña visible para no agotar la cuota de Firestore.
    const interval = setInterval(() => {
      if (!document.hidden) fetchUnresolvedReports();
    }, 120000);

    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, [pathname]);

  const mainMenuItems = [
    { label: 'Dashboard', path: '/admin/dashboard-admin', icon: FiHome },
    { label: 'Usuarios', path: '/admin/usuarios', icon: FiUsers },
    { label: 'Membresías', path: '/admin/membresias', icon: FiCreditCard },
  ];

  const storeMenuItems = [
    { label: 'Productos', path: '/admin/tienda', icon: FiShoppingBag },
    { label: 'Pedidos', path: '/admin/pedidos', icon: FiTruck },
    { label: 'Punto de Retiro', path: '/admin/punto-retiro', icon: FiMapPin },
  ];

  const systemMenuItems = [
    { label: 'Rutinas', path: '/admin/rutinas', icon: FiActivity },
    { label: 'Máquinas', path: '/admin/maquinas', icon: FiCpu },
    { label: 'Wikimuscle', path: '/admin/ejercicios', icon: FiBookOpen },
    { label: 'Nutriguia', path: '/admin/nutriguia', icon: FiHeart },
    { label: 'Anuncios', path: '/admin/anuncios', icon: FiBell },
    {
      label: 'Reportes',
      path: '/admin/reportes',
      icon: FiHelpCircle,
      badge: unresolvedCount,
    },
  ];

  return (
    <>
    <PanelMobileBar
      open={mobileMenuOpen}
      onToggle={setMobileMenuOpen}
      subtitle="Panel Admin"
    />
    <aside
      className={`${styles.sidebar} fg-dark-scope adm-sidebar ${
        mobileMenuOpen ? 'adm-sidebar-open' : ''
      }`}
    >
      <div
        className={styles.brandContainer}
        onClick={() => go('/admin/dashboard-admin')}
      >
        <div className={styles.logoWrapper}>
          <img
            src="/images/Mancuerna-Amarilla-Logo.jpg"
            alt="FrameGym Logo"
            className={styles.logoImg}
          />
        </div>
        <div className={styles.brandText}>
          <span className={styles.brandTitle}>
            <strong>FRAMEGYM FMS</strong>
          </span>
          <span className={styles.brandSub}>Panel Admin</span>
        </div>
      </div>

      <nav className={styles.navMenu}>
        <span className={styles.navSectionLabel}>MENÚ PRINCIPAL</span>
        {mainMenuItems.map((item) => {
          const Icon = item.icon;
          const isActive = pathname === item.path;
          return (
            <button
              key={item.path}
              type="button"
              className={`${styles.navItem} ${
                isActive ? styles.activeNavItem : ''
              }`}
              onClick={() => go(item.path)}
            >
              <Icon size={18} className={styles.navIcon} />
              <span className={styles.navLabelText}>{item.label}</span>
            </button>
          );
        })}

        <span className={styles.navSectionLabel} style={{ marginTop: '12px' }}>
          TIENDA Y LOGÍSTICA
        </span>
        <div className={styles.storeGroupBox}>
          {storeMenuItems.map((item) => {
            const Icon = item.icon;
            const isActive = pathname === item.path;
            return (
              <button
                key={item.path}
                type="button"
                className={`${styles.navItem} ${
                  isActive ? styles.activeNavItem : ''
                }`}
                onClick={() => go(item.path)}
              >
                <Icon size={17} className={styles.navIcon} />
                <span className={styles.navLabelText}>{item.label}</span>
              </button>
            );
          })}
        </div>

        <span className={styles.navSectionLabel} style={{ marginTop: '12px' }}>
          OPERACIONES GYM
        </span>
        {systemMenuItems.map((item) => {
          const Icon = item.icon;
          const isActive = pathname === item.path;
          return (
            <button
              key={item.path}
              type="button"
              className={`${styles.navItem} ${
                isActive ? styles.activeNavItem : ''
              }`}
              onClick={() => go(item.path)}
            >
              <Icon size={18} className={styles.navIcon} />
              <span className={styles.navLabelText}>{item.label}</span>
              {typeof item.badge === 'number' && item.badge > 0 && (
                <span className={styles.navBadgeCount}>{item.badge}</span>
              )}
            </button>
          );
        })}
      </nav>

      <div className={styles.sidebarFooter}>
        <div className={styles.profileRow}>
        <div className={styles.adminProfileCard}>
          <div className={styles.adminAvatar}>
            {adminName
              .split(' ')
              .map((n) => n[0])
              .join('')
              .slice(0, 2)
              .toUpperCase()}
          </div>
          <div className={styles.adminInfo}>
            <strong>{adminName}</strong>
            <span>Acceso total</span>
          </div>
        </div>
        <ThemeToggle />
        </div>

        <button
          type="button"
          className={styles.logoutBtn}
          onClick={onLogout || (() => router.push('/login'))}
          title="Cerrar sesión"
        >
          <FiLogOut size={17} />
          <span>Cerrar sesión</span>
        </button>
      </div>
      {/* Atlas de operaciones: se dibuja en <body> con un portal, en todas las vistas de admin. */}
      <AtlasOpsChat role="admin" />
    </aside>
    </>
  );
}