'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { RobotHead } from 'robot-heads';
import type { RobotHeadState } from 'robot-heads';
import { FiArrowUpRight, FiCopy, FiCheck, FiSend, FiX, FiTrash2 } from 'react-icons/fi';
import { auth } from '@/lib/firebase';
import { ATLAS_OPS_ROBOT } from '../agents/agentIdentity';
import styles from './AtlasOpsChat.module.css';
import { apiFetch } from '@/lib/api-fetch';

const ATLAS_PYTHON_URL = process.env.NEXT_PUBLIC_ATLAS_URL || 'http://localhost:8000';

/** Clave con la que la vista de Anuncios recoge el borrador que dejó Atlas. */
export const ATLAS_ANUNCIO_DRAFT_KEY = 'fg_atlas_anuncio_draft';

export type OpsRole = 'admin' | 'staff';

interface OpsLink {
  label: string;
  href: string;
}

interface OpsDraft {
  type: string;
  title: string;
  content: string;
}

interface OpsMessage {
  id: string;
  role: 'user' | 'atlas';
  text: string;
  links?: OpsLink[];
  draft?: OpsDraft;
  tab?: string;
  error?: boolean;
}

const QUICK_ACTIONS: Record<OpsRole, string[]> = {
  admin: [
    'Resumen operativo de hoy',
    'Membresías que vencen esta semana',
    'Tickets de soporte pendientes',
    'Máquinas fuera de servicio',
    'Asistencia de las clases',
    'Redacta un anuncio de horario especial',
  ],
  staff: [
    '¿Cómo viene mi jornada?',
    'Mi agenda de la semana',
    'Clases sin asistencia registrada',
    'Solicitudes de sesión pendientes',
    'Máquinas fuera de servicio en mi sede',
  ],
};

const STAFF_TAB_LABEL: Record<string, string> = {
  clases: 'Ir a Clases y sesiones',
  monitor: 'Ir a Monitor de clases',
  alumnos: 'Ir a Alumnos',
};

/* --------------------------------------------------------------- */
/* Texto con **negrita**, _cursiva_ y viñetas, sin HTML inyectado. */
/* --------------------------------------------------------------- */
function renderInline(line: string, keyBase: string) {
  const parts = line.split(/(\*\*[^*]+\*\*|_[^_]+_)/g);
  return parts.map((p, i) => {
    if (p.startsWith('**') && p.endsWith('**') && p.length > 4) {
      return <strong key={`${keyBase}-${i}`}>{p.slice(2, -2)}</strong>;
    }
    if (p.startsWith('_') && p.endsWith('_') && p.length > 2) {
      return <em key={`${keyBase}-${i}`}>{p.slice(1, -1)}</em>;
    }
    return <React.Fragment key={`${keyBase}-${i}`}>{p}</React.Fragment>;
  });
}

function OpsText({ text }: { text: string }) {
  const lines = text.split('\n');
  return (
    <>
      {lines.map((raw, i) => {
        const line = raw.replace(/^\s*[-*]\s+/, '• ');
        if (!line.trim()) return <div key={i} className={styles.gap} />;
        const isBullet = line.trimStart().startsWith('• ');
        const isSub = !isBullet && /^\s{2,}/.test(raw);
        return (
          <p
            key={i}
            className={`${styles.line} ${isBullet ? styles.bullet : ''} ${isSub ? styles.sub : ''}`}
          >
            {renderInline(isBullet ? line.trimStart().slice(2) : line.trim(), `l${i}`)}
          </p>
        );
      })}
    </>
  );
}

let idSeq = 0;
const nextId = () => `ops-${Date.now()}-${idSeq++}`;

interface AtlasOpsChatProps {
  role: OpsRole;
  userName?: string;
  /** Solo staff: cambia de pestaña en el panel del coach. */
  onSelectTab?: (tab: string) => void;
}

/**
 * Atlas para las vistas de admin y staff.
 *
 * No consulta nada al montarse ni hace polling: solo llama al microservicio
 * cuando alguien envía un mensaje, y el backend responde desde su caché de
 * lecturas. Así no suma lecturas de Firestore por estar abierto en el panel.
 */
export default function AtlasOpsChat({ role, userName, onSelectTab }: AtlasOpsChatProps) {
  const router = useRouter();
  const [mounted, setMounted] = useState(false);
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [messages, setMessages] = useState<OpsMessage[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, busy]);

  const firstName =
    (userName || auth.currentUser?.displayName || '').trim().split(' ')[0] ||
    (role === 'admin' ? 'Admin' : 'Coach');

  const send = useCallback(
    async (raw: string) => {
      const text = raw.trim();
      if (!text || busy) return;
      const history = messages
        .filter((m) => !m.error)
        .slice(-6)
        .map((m) => ({ role: m.role === 'user' ? 'user' : 'model', text: m.text }));
      setMessages((prev) => [...prev, { id: nextId(), role: 'user', text }]);
      setInput('');
      setBusy(true);

      try {
        const token = await auth.currentUser?.getIdToken();
        const res = await apiFetch(`${ATLAS_PYTHON_URL}/atlas/operaciones`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({ message: text, role, userName: firstName, history }),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        setMessages((prev) => [
          ...prev,
          {
            id: nextId(),
            role: 'atlas',
            text: String(data.reply || 'Sin respuesta.'),
            links: Array.isArray(data.links) ? data.links : undefined,
            draft: data.draft && data.draft.title ? data.draft : undefined,
            tab: typeof data.tab === 'string' ? data.tab : undefined,
          },
        ]);
      } catch {
        setMessages((prev) => [
          ...prev,
          {
            id: nextId(),
            role: 'atlas',
            text: 'No pude conectarme con Atlas. Revisa que el servicio esté activo (puerto 8000) e inténtalo de nuevo.',
            error: true,
          },
        ]);
      } finally {
        setBusy(false);
      }
    },
    [busy, messages, role, firstName],
  );

  const copy = async (m: OpsMessage) => {
    const body = m.draft ? `${m.draft.title}\n\n${m.draft.content}` : m.text.replace(/\*\*/g, '');
    try {
      await navigator.clipboard.writeText(body);
      setCopiedId(m.id);
      setTimeout(() => setCopiedId((c) => (c === m.id ? null : c)), 1600);
    } catch {
      /* sin permiso de portapapeles */
    }
  };

  const openDraft = (d: OpsDraft) => {
    try {
      sessionStorage.setItem(ATLAS_ANUNCIO_DRAFT_KEY, JSON.stringify(d));
    } catch {
      /* modo privado */
    }
    setOpen(false);
    router.push('/admin/anuncios');
  };

  const robotState: RobotHeadState = busy ? 'thinking' : ATLAS_OPS_ROBOT.state;
  const { shape, color, trimColor, screenColor, antenna } = ATLAS_OPS_ROBOT;
  const look = { shape, color, trimColor, screenColor, antenna };

  if (!mounted) return null;

  return createPortal(
    <div className={styles.root} data-ops-role={role}>
      {!open && (
        <button
          type="button"
          className={styles.trigger}
          onClick={() => setOpen(true)}
          aria-label="Abrir Atlas, asistente de operaciones"
          title="Atlas · Operaciones"
        >
          <RobotHead {...look} state={robotState} size={54} interactive floorShadow={false} />
        </button>
      )}

      {open && (
        <section className={styles.panel} role="dialog" aria-label="Atlas, asistente de operaciones">
          <header className={styles.header}>
            <div className={styles.headerRobot}>
              <RobotHead {...look} state={robotState} size={42} interactive floorShadow={false} />
            </div>
            <div className={styles.headerText}>
              <span className={styles.title}>Atlas</span>
              <span className={styles.subtitle}>
                {busy ? 'Revisando datos…' : role === 'admin' ? 'Operaciones · Administración' : 'Operaciones · Coach'}
              </span>
            </div>
            {messages.length > 0 && (
              <button
                type="button"
                className={styles.iconBtn}
                onClick={() => setMessages([])}
                aria-label="Limpiar conversación"
                title="Limpiar conversación"
              >
                <FiTrash2 size={15} />
              </button>
            )}
            <button
              type="button"
              className={styles.iconBtn}
              onClick={() => setOpen(false)}
              aria-label="Cerrar Atlas"
              title="Cerrar (Esc)"
            >
              <FiX size={17} />
            </button>
          </header>

          <div className={styles.body} ref={listRef}>
            {messages.length === 0 && (
              <div className={styles.empty}>
                <p className={styles.emptyTitle}>Hola, {firstName}.</p>
                <p className={styles.emptyText}>
                  {role === 'admin'
                    ? 'Consulto socios, membresías, soporte, máquinas y clases con los datos del panel, y te dejo borradores de anuncios.'
                    : 'Reviso tu agenda, la asistencia, tus alumnos Advance, las solicitudes de sesión y las máquinas de tu sede.'}
                </p>
                <div className={styles.quick}>
                  {QUICK_ACTIONS[role].map((q) => (
                    <button key={q} type="button" className={styles.chip} onClick={() => send(q)}>
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((m) => (
              <div
                key={m.id}
                className={`${styles.msg} ${m.role === 'user' ? styles.user : styles.atlas} ${
                  m.error ? styles.error : ''
                }`}
              >
                <div className={styles.bubble}>
                  {m.role === 'user' ? m.text : <OpsText text={m.text} />}
                </div>
                {m.role === 'atlas' && !m.error && (
                  <div className={styles.actions}>
                    {m.draft && role === 'admin' && (
                      <button type="button" className={styles.primaryAction} onClick={() => openDraft(m.draft!)}>
                        Abrir en Anuncios <FiArrowUpRight size={13} />
                      </button>
                    )}
                    {m.tab && role === 'staff' && onSelectTab && STAFF_TAB_LABEL[m.tab] && (
                      <button
                        type="button"
                        className={styles.action}
                        onClick={() => {
                          onSelectTab(m.tab!);
                          setOpen(false);
                        }}
                      >
                        {STAFF_TAB_LABEL[m.tab]} <FiArrowUpRight size={13} />
                      </button>
                    )}
                    {role === 'admin' &&
                      m.links?.map((l) => (
                        <button
                          key={l.href}
                          type="button"
                          className={styles.action}
                          onClick={() => {
                            setOpen(false);
                            router.push(l.href);
                          }}
                        >
                          {l.label} <FiArrowUpRight size={13} />
                        </button>
                      ))}
                    <button
                      type="button"
                      className={styles.action}
                      onClick={() => copy(m)}
                      aria-label="Copiar respuesta"
                    >
                      {copiedId === m.id ? <FiCheck size={13} /> : <FiCopy size={13} />}
                      {copiedId === m.id ? 'Copiado' : 'Copiar'}
                    </button>
                  </div>
                )}
              </div>
            ))}

            {busy && (
              <div className={`${styles.msg} ${styles.atlas}`}>
                <div className={`${styles.bubble} ${styles.typing}`} aria-label="Atlas está escribiendo">
                  <span />
                  <span />
                  <span />
                </div>
              </div>
            )}
          </div>

          <form
            className={styles.composer}
            onSubmit={(e) => {
              e.preventDefault();
              send(input);
            }}
          >
            <textarea
              ref={inputRef}
              className={styles.input}
              value={input}
              rows={1}
              maxLength={600}
              placeholder={role === 'admin' ? 'Pregunta por socios, vencimientos, soporte…' : 'Pregunta por tu agenda, alumnos…'}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  send(input);
                }
              }}
            />
            <button type="submit" className={styles.send} disabled={busy || !input.trim()} aria-label="Enviar">
              <FiSend size={16} />
            </button>
          </form>
        </section>
      )}
    </div>,
    document.body,
  );
}
