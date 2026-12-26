import { Lock } from 'lucide-react';
import styles from './Onboarding.module.css';

/** Candado junto a un enlace del navbar mientras no hay membresía activa. */
export default function NavLockBadge() {
  return (
    <span className={styles.navLock} aria-label="Bloqueado">
      <Lock size={11} strokeWidth={2.6} aria-hidden />
    </span>
  );
}
