import Link from 'next/link';
import Image from 'next/image';
import { ArrowLeft, ExternalLink, FileText, Mail, Scale } from 'lucide-react';
import Footer from '@/app/components/Footer';
import ThemeToggle from '@/app/components/theme/ThemeToggle';
import logoMancuerna from '@/public/images/Mancuerna-Amarilla-Logo.jpg';
import {
  LEGAL_CONTACTO,
  LEGAL_DOCS,
  LEGAL_FECHA,
  LEGAL_VERSION,
  LEYES_DATOS,
  type LegalDoc,
} from '@/app/data/legal';
import styles from './LegalDocument.module.css';

/**
 * Página pública de un documento legal (Términos, Privacidad, Reglamento).
 * Usa los tokens --fg-* para respetar los temas claro y oscuro.
 */
export default function LegalDocument({ slug }: { slug: LegalDoc['slug'] }) {
  const doc = LEGAL_DOCS.find((d) => d.slug === slug)!;

  return (
    <div className={styles.page}>
      <header className={styles.topBar}>
        <Link href="/" className={styles.brand}>
          <Image src={logoMancuerna} alt="FrameGym Logo" width={34} height={34} className={styles.brandLogo} />
          <span>
            FRAME<em>GYM</em>
          </span>
        </Link>
        <div className={styles.topActions}>
          <Link href="/dashboard" className={styles.backLink}>
            <ArrowLeft size={15} /> Volver
          </Link>
          <ThemeToggle />
        </div>
      </header>

      <main className={styles.content}>
        <nav className={styles.tabs} aria-label="Documentos legales">
          {LEGAL_DOCS.map((d) => (
            <Link
              key={d.slug}
              href={d.href}
              className={`${styles.tab} ${d.slug === slug ? styles.tabActive : ''}`}
              aria-current={d.slug === slug ? 'page' : undefined}
            >
              {d.label}
            </Link>
          ))}
        </nav>

        <section className={styles.hero}>
          <span className={styles.kicker}>
            <FileText size={13} /> {doc.kicker}
          </span>
          <h1 className={styles.title}>{doc.titulo}</h1>
          <p className={styles.subtitle}>{doc.resumen}</p>
          <p className={styles.meta}>
            {LEGAL_VERSION} • Última actualización: {LEGAL_FECHA}
          </p>
        </section>

        <section className={`fg-gradient-card ${styles.lawBox}`} aria-labelledby="marco-legal">
          <div className={styles.lawHeader}>
            <span className="fg-icon-badge">
              <Scale size={18} />
            </span>
            <h2 id="marco-legal">Marco legal de protección de datos</h2>
          </div>
          <div className={styles.lawGrid}>
            {LEYES_DATOS.map((ley) => (
              <a key={ley.numero} href={ley.url} target="_blank" rel="noreferrer" className={styles.lawItem}>
                <strong>
                  {ley.numero} <ExternalLink size={13} />
                </strong>
                <span className={styles.lawName}>{ley.nombre}</span>
                <small>{ley.detalle}</small>
              </a>
            ))}
          </div>
        </section>

        <div className={styles.sections}>
          {doc.secciones.map((sec) => (
            <article key={sec.num} className={`fg-gradient-card ${styles.sectionCard}`}>
              <div className={styles.sectionHeader}>
                <span className={styles.sectionNum}>{sec.num}</span>
                <h2>{sec.titulo}</h2>
              </div>
              <ul className={styles.itemList}>
                {sec.items.map((item, i) => (
                  <li key={i}>{item}</li>
                ))}
              </ul>
            </article>
          ))}
        </div>

        <aside className={styles.contactBox}>
          <Mail size={18} />
          <p>
            ¿Dudas o solicitudes sobre tus datos personales? Escríbenos a{' '}
            <a href={`mailto:${LEGAL_CONTACTO}`}>{LEGAL_CONTACTO}</a> o abre un ticket en el{' '}
            <Link href="/soporte">Centro de Ayuda y Soporte</Link>.
          </p>
        </aside>
      </main>

      <Footer />
    </div>
  );
}
