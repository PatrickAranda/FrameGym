'use client';

import React, { useState } from 'react';
import styles from './NavbarStaff.module.css';
import ThemeToggle from './theme/ThemeToggle';
import AtlasOpsChat from './ops/AtlasOpsChat';
import PanelMobileBar from './PanelMobileBar';
import {
  FiHome,
  FiCalendar,
  FiPlayCircle,
  FiUsers,
  FiMessageSquare,
  FiMapPin,
  FiLogOut,
} from 'react-icons/fi';

export type StaffTab = 'dashboard' | 'clases' | 'monitor' | 'alumnos' | 'chats';

interface NavbarStaffProps {
  activeTab: StaffTab;
  onSelectTab: (tab: StaffTab) => void;
  staffName: string;
  staffRole?: string;
  branchName: string;
  branchLocation: string;
  unreadChats?: number;
  activeMonitorCount?: number;
  onLogout: () => void;
}

export default function NavbarStaff({
  activeTab,
  onSelectTab,
  staffName,
  staffRole = 'Entrenador Staff',
  branchName,
  branchLocation,
  unreadChats = 0,
  activeMonitorCount = 0,
  onLogout,
}: NavbarStaffProps) {
  const menuItems: { id: StaffTab; label: string; icon: any; badge?: number }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: FiHome },
    { id: 'clases', label: 'Clases y sesiones', icon: FiCalendar },
    { id: 'monitor', label: 'Monitor de clases', icon: FiPlayCircle, badge: activeMonitorCount },
    { id: 'alumnos', label: 'Alumnos', icon: FiUsers, badge: unreadChats },
  ];

  const initials = (staffName || 'Coach')
    .split(' ')
    .filter(Boolean)
    .map((n) => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  // Menú lateral abierto en celular (en escritorio siempre se ve)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Elegir una sección también cierra el menú del celular
  const selectTab = (tab: StaffTab) => {
    setMobileMenuOpen(false);
    onSelectTab(tab);
  };

  return (
    <>
    <PanelMobileBar
      open={mobileMenuOpen}
      onToggle={setMobileMenuOpen}
      subtitle="Espacio del Coach"
    />
    <aside
      className={`${styles.sidebar} fg-dark-scope adm-sidebar ${
        mobileMenuOpen ? 'adm-sidebar-open' : ''
      }`}
    >
      <div className={styles.brandContainer} onClick={() => selectTab('dashboard')}>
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
          <span className={styles.brandSub}>Espacio del Coach</span>
        </div>
      </div>

      <nav className={styles.navMenu}>
        <span className={styles.navSectionLabel}>MENÚ PRINCIPAL</span>
        {menuItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              className={`${styles.navItem} ${isActive ? styles.activeNavItem : ''}`}
              onClick={() => selectTab(item.id)}
            >
              <Icon size={18} className={styles.navIcon} />
              <span className={styles.navLabelText}>{item.label}</span>
              {item.badge !== undefined && item.badge > 0 && (
                <span className={styles.chatBadge}>{item.badge}</span>
              )}
            </button>
          );
        })}
      </nav>

      <div className={styles.sidebarFooter}>
        <div className={styles.branchCard}>
          <div className={styles.branchHeaderRow}>
            <FiMapPin size={15} className={styles.branchPinIcon} />
            <span className={styles.branchLabelTag}>SEDE ASIGNADA</span>
          </div>
          <strong className={styles.branchTitleText}>{branchName}</strong>
          <span className={styles.branchAddressText}>{branchLocation}</span>
          <div className={styles.shiftActiveRow}>
            <span className={styles.shiftGreenDot} />
            <span>Turno activo</span>
          </div>
        </div>

        <div className={styles.profileRow}>
          <div className={styles.staffProfileCard}>
            <div className={styles.staffAvatar}>{initials}</div>
            <div className={styles.staffInfo}>
              <strong>{staffName}</strong>
              <span>{staffRole}</span>
            </div>
          </div>
          <ThemeToggle />
        </div>

        <button
          type="button"
          className={styles.logoutBtn}
          onClick={onLogout}
          title="Cerrar sesión"
        >
          <FiLogOut size={17} />
          <span>Cerrar sesión</span>
        </button>
      </div>
      {/* Atlas de operaciones: se dibuja en <body> con un portal. */}
      <AtlasOpsChat
        role="staff"
        userName={staffName}
        onSelectTab={(tab) => onSelectTab(tab as StaffTab)}
      />
    </aside>
    </>
  );
}