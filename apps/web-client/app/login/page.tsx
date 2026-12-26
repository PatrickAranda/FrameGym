"use client";

import ThemeToggle from '../components/theme/ThemeToggle';
import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { auth, db } from "../../lib/firebase";
import {
  signInWithEmailAndPassword,
  signOut,
} from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000";
import styles from "./Login.module.css";
import Link from "next/link";
import Image from "next/image";
import logoMancuerna from "@/public/images/Mancuerna-Amarilla-Logo.jpg";
import Toast from "@/app/components/toast/Toast";

import {
  FiMail,
  FiLock,
  FiEye,
  FiEyeOff,
  FiArrowRight,
  FiShield,
  FiTrendingUp,
  FiAlertCircle,
  FiClock,
} from "react-icons/fi";
import { apiFetch } from '@/lib/api-fetch';

const LOCKOUT_DURATION_MS = 5 * 60 * 1000; // 5 minutos en milisegundos
const MAX_ATTEMPTS = 5;

interface LoginSecurityRecord {
  attempts: number;
  lockoutUntil: number | null;
}

function getSecurityMap(): Record<string, LoginSecurityRecord> {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem("framegym_login_security");
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveSecurityMap(map: Record<string, LoginSecurityRecord>) {
  if (typeof window === "undefined") return;
  localStorage.setItem("framegym_login_security", JSON.stringify(map));
}

function formatMMSS(msRemaining: number): string {
  const totalSecs = Math.max(0, Math.ceil(msRemaining / 1000));
  const mins = Math.floor(totalSecs / 60);
  const secs = totalSecs % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export default function LoginPage() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [sendingReset, setSendingReset] = useState(false);

  // Estados de protección de intentos fallidos y bloqueo de 5 minutos
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [lockoutRemainingMs, setLockoutRemainingMs] = useState(0);
  const [showRecoveryPrompt, setShowRecoveryPrompt] = useState(false);

  const [toast, setToast] = useState<{
    show: boolean;
    message: string;
    type: "success" | "error";
  }>({
    show: false,
    message: "",
    type: "success",
  });

  const showToast = (message: string, type: "success" | "error") => {
    setToast({ show: true, message, type });
  };

  const normalizedEmail = email.trim().toLowerCase();

  // Sincronizar estado de intentos/bloqueo para el correo ingresado
  useEffect(() => {
    if (!normalizedEmail) {
      setFailedAttempts(0);
      setLockoutRemainingMs(0);
      setShowRecoveryPrompt(false);
      return;
    }

    const checkLockStatus = () => {
      const map = getSecurityMap();
      const record = map[normalizedEmail];
      if (!record) {
        setFailedAttempts(0);
        setLockoutRemainingMs(0);
        setShowRecoveryPrompt(false);
        return;
      }

      const now = Date.now();
      if (record.lockoutUntil && record.lockoutUntil > now) {
        setLockoutRemainingMs(record.lockoutUntil - now);
        setFailedAttempts(record.attempts);
        setShowRecoveryPrompt(true);
      } else if (record.lockoutUntil && record.lockoutUntil <= now) {
        // Expiraron los 5 minutos de bloqueo: reiniciar contador
        delete map[normalizedEmail];
        saveSecurityMap(map);
        setFailedAttempts(0);
        setLockoutRemainingMs(0);
        setShowRecoveryPrompt(false);
      } else {
        setFailedAttempts(record.attempts);
        setLockoutRemainingMs(0);
        setShowRecoveryPrompt(record.attempts >= 1);
      }
    };

    checkLockStatus();
    const timer = setInterval(checkLockStatus, 1000);
    return () => clearInterval(timer);
  }, [normalizedEmail]);

  // Enviar correo de recuperación de contraseña
  const handlePasswordRecovery = async () => {
    if (!normalizedEmail) {
      showToast(
        "Ingresa primero tu correo electrónico en el campo de arriba para recuperar tu contraseña.",
        "error"
      );
      return;
    }

    setSendingReset(true);
    try {
      // El backend genera el enlace de Firebase y lo envía con la plantilla
      // de FrameGym (mismo envío que el código de Mi Cuenta).
      const res = await apiFetch(`${API_URL}/auth/password-reset`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: normalizedEmail }),
      });
      if (!res.ok) throw new Error("reset");
      showToast(
        `Te enviamos un enlace a ${normalizedEmail} para restablecer tu contraseña.`,
        "success"
      );
    } catch {
      showToast(
        "No se pudo enviar el correo de recuperación. Verifica que el correo esté bien escrito.",
        "error"
      );
    } finally {
      setSendingReset(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!normalizedEmail) return;

    // Verificar si el correo está bloqueado por 5 minutos
    const map = getSecurityMap();
    const currentRecord = map[normalizedEmail];
    if (
      currentRecord?.lockoutUntil &&
      currentRecord.lockoutUntil > Date.now()
    ) {
      const left = formatMMSS(currentRecord.lockoutUntil - Date.now());
      showToast(
        `Has superado los 5 intentos fallidos. Por seguridad, vuelve a intentarlo en ${left} minutos.`,
        "error"
      );
      return;
    }

    setIsSubmitting(true);

    try {
      // 1. INICIAR SESIÓN EN FIREBASE
      const userCredential = await signInWithEmailAndPassword(
        auth,
        normalizedEmail,
        password
      );
      const user = userCredential.user;

      // Limpiar historial de intentos fallidos al ingresar con éxito
      const cleanMap = getSecurityMap();
      delete cleanMap[normalizedEmail];
      saveSecurityMap(cleanMap);

      // 2. ADMIN CHECK
      if (normalizedEmail === "framegymcorp@gmail.com") {
        showToast("Bienvenido Admin. Redirigiendo...", "success");
        setTimeout(() => router.push("/admin/verificacion"), 1000);
        return;
      }

      // 3. USER & STAFF CHECK EN FIRESTORE
      const userDocRef = doc(db, "users", user.uid);
      const userDoc = await getDoc(userDocRef);

      if (userDoc.exists()) {
        const userData = userDoc.data();

        if (
          userData["deshabilitado"] === "On" ||
          userData["inactivo"] === "on"
        ) {
          await signOut(auth);
          showToast(
            "Tu cuenta está deshabilitada, contacta con el administrador.",
            "error"
          );
          setIsSubmitting(false);
          return;
        }

        // 4. DETECCIÓN DE ROL STAFF / COACH
        const userRole = String(userData["role"] || userData["rol"] || "")
          .toLowerCase()
          .trim();
        if (
          userRole === "staff" ||
          userRole === "coach" ||
          userRole === "entrenador"
        ) {
          showToast(
            `¡Bienvenido Coach ${userData["nombre"] || ""}!`,
            "success"
          );
          setTimeout(() => {
            router.push("/staff/dashboard");
          }, 900);
          return;
        }

        // 5. FLUJO NORMAL DE ATLETA / USUARIO
        showToast("¡Bienvenido de vuelta!", "success");

        setTimeout(() => {
          if (userData["form-per"] === 1) {
            router.push("/dashboard");
          } else {
            router.push("/form-per");
          }
        }, 1000);
      } else {
        showToast("Bienvenido. Configura tu perfil.", "success");
        setTimeout(() => router.push("/form-per"), 1000);
      }
    } catch (err: any) {
      console.error("Error login:", err);

      // Registrar intento fallido para este correo
      const secMap = getSecurityMap();
      const prevAttempts = secMap[normalizedEmail]?.attempts || 0;
      const nextAttempts = prevAttempts + 1;

      if (nextAttempts >= MAX_ATTEMPTS) {
        const lockUntil = Date.now() + LOCKOUT_DURATION_MS;
        secMap[normalizedEmail] = {
          attempts: nextAttempts,
          lockoutUntil: lockUntil,
        };
        saveSecurityMap(secMap);
        setFailedAttempts(nextAttempts);
        setLockoutRemainingMs(LOCKOUT_DURATION_MS);
        setShowRecoveryPrompt(true);

        showToast(
          "Has alcanzado el 5.° intento fallido. El inicio de sesión quedó bloqueado por 5 minutos. Vuelve más tarde.",
          "error"
        );
      } else {
        secMap[normalizedEmail] = {
          attempts: nextAttempts,
          lockoutUntil: null,
        };
        saveSecurityMap(secMap);
        setFailedAttempts(nextAttempts);
        setShowRecoveryPrompt(true);

        showToast(
          `Contraseña incorrecta (Intento ${nextAttempts} de ${MAX_ATTEMPTS}). ¿Deseas recuperar tu contraseña?`,
          "error"
        );
      }

      setIsSubmitting(false);
    }
  };

  const isLockedOut = lockoutRemainingMs > 0;

  return (
    <div className={styles.container}>
      {/* =================================================================
          PANEL IZQUIERDO (CON IMAGEN /images/atleta.jpg Y ESTÉTICA FIGMA)
         ================================================================= */}
      <aside className={`${styles.infoPanel} fg-dark-scope`}>
        <div className={styles.athleteBgOverlay} />

        <div className={styles.infoTopContent}>
          <Link href="/" className={styles.logoBadge}>
            <Image
              src={logoMancuerna}
              alt="FrameGym Logo"
              width={34}
              height={34}
              className={styles.logoImg}
              priority
            />
            <span className={styles.logoText}>
              FRAME<span className={styles.logoAccent}>GYM</span>
            </span>
          </Link>

          <div className={styles.heroTextBlock}>
            <div className={styles.kickerRow}>
              <span className={styles.kickerLine} />
              <span className={styles.kickerLabel}>
                ENTRENA. EVOLUCIONA. REPITE.
              </span>
            </div>

            <h1 className={styles.headline}>
              VUELVE A <br />
              SUPERARTE.
            </h1>

            <p className={styles.description}>
              Retoma tu ritmo. Tu siguiente logro
              <br />
              empieza con una sesión más.
            </p>
          </div>
        </div>

        <div className={styles.infoBottomContent}>
          <div className={styles.sessionHighlightCard}>
            <div className={styles.sessionIconBox}>
              <FiTrendingUp size={20} />
            </div>
            <div>
              <strong>Cada sesión cuenta.</strong>
              <p>Tu progreso merece ser parte de tu rutina.</p>
            </div>
          </div>

          <div className={styles.bottomDivider} />
          <span className={styles.disciplineCaption}>
            DISCIPLINA HOY. RESULTADOS MAÑANA.
          </span>
        </div>
      </aside>

      {/* =================================================================
          PANEL DERECHO (FORMULARIO DE LOGIN OSCURO SEGÚN BOCETO FIGMA)
         ================================================================= */}
      <main className={styles.formPanel}>
        <div className={styles.topAuthSwitch}>
          <span>¿Aún no tienes una cuenta?</span>
          <Link href="/register">Regístrate aquí</Link>
          <ThemeToggle className={styles.topThemeToggle} />
        </div>

        <div className={styles.formContainer}>
          <div className={styles.formHeaderBlock}>
            <span className={styles.formKicker}>SIGUE DONDE LO DEJASTE</span>
            <h2 className={styles.formTitle}>Inicia sesión</h2>
            <p className={styles.formSubtitle}>
              Qué bueno verte de vuelta. Vamos por más.
            </p>
          </div>

          <form onSubmit={handleLogin} className={styles.form}>
            {/* Correo Electrónico */}
            <div className={styles.inputGroup}>
              <label htmlFor="email">Correo electrónico</label>
              <div className={styles.inputWrapper}>
                <span className={styles.inputIcon}>
                  <FiMail />
                </span>
                <input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  maxLength={80}
                  placeholder="nombre@correo.cl"
                />
              </div>
            </div>

            {/* Contraseña con Ojo y Límite de Caracteres */}
            <div className={styles.inputGroup}>
              <label htmlFor="password">Contraseña</label>
              <div className={styles.inputWrapper}>
                <span className={styles.inputIcon}>
                  <FiLock />
                </span>
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value.slice(0, 24))}
                  required
                  minLength={6}
                  maxLength={24}
                  disabled={isLockedOut}
                  placeholder="Ingresa tu contraseña"
                />
                <button
                  type="button"
                  className={styles.eyeButton}
                  onClick={() => setShowPassword(!showPassword)}
                  tabIndex={-1}
                  aria-label="Mostrar u ocultar contraseña"
                >
                  {showPassword ? <FiEye /> : <FiEyeOff />}
                </button>
              </div>
            </div>

            {/* Fila Recordarme + ¿Olvidaste tu contraseña? */}
            <div className={styles.optionsRow}>
              <label className={styles.rememberLabel}>
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className={styles.rememberCheckbox}
                />
                <span>Recordarme</span>
              </label>

              <button
                type="button"
                onClick={handlePasswordRecovery}
                disabled={sendingReset}
                className={styles.forgotPasswordBtn}
              >
                {sendingReset
                  ? "Enviando enlace..."
                  : "¿Olvidaste tu contraseña?"}
              </button>
            </div>

            {/* AVISO DE BLOQUEO AL 5.° INTENTO FALLIDO (5 MINUTOS) */}
            {isLockedOut && (
              <div className={styles.lockoutBanner}>
                <div className={styles.lockoutHeader}>
                  <FiClock size={18} />
                  <strong>
                    Ingreso bloqueado temporalmente ({formatMMSS(lockoutRemainingMs)})
                  </strong>
                </div>
                <p>
                  Has realizado 5 intentos fallidos con este correo. Por motivos
                  de seguridad, no puedes intentarlo durante al menos 5 minutos.
                  Vuelve más tarde o recupera tu contraseña.
                </p>
              </div>
            )}

            {/* AVISO AL 1.ER INTENTO FALLIDO PREGUNTANDO SI QUIERE RECUPERAR CONTRASEÑA */}
            {!isLockedOut && showRecoveryPrompt && failedAttempts > 0 && (
              <div className={styles.recoveryPromptBanner}>
                <div className={styles.recoveryPromptText}>
                  <FiAlertCircle size={17} />
                  <span>
                    Contraseña incorrecta (Intento{" "}
                    <strong>
                      {failedAttempts}/{MAX_ATTEMPTS}
                    </strong>
                    ). ¿Quieres recuperar tu contraseña?
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handlePasswordRecovery}
                  disabled={sendingReset}
                  className={styles.recoveryActionBtn}
                >
                  {sendingReset
                    ? "Enviando correo..."
                    : "Sí, recuperar contraseña"}
                </button>
              </div>
            )}

            <button
              type="submit"
              className={styles.submitButton}
              disabled={isSubmitting || isLockedOut}
            >
              <span>
                {isLockedOut
                  ? `Bloqueado (${formatMMSS(lockoutRemainingMs)})`
                  : isSubmitting
                  ? "Ingresando..."
                  : "Ingresar"}
              </span>
              <FiArrowRight size={18} />
            </button>

            <div className={styles.securityDivider} />

            <div className={styles.securityNote}>
              <FiShield size={14} />
              <span>Un acceso seguro a tus entrenamientos y a tu progreso.</span>
            </div>
          </form>
        </div>

        <footer className={styles.formFooter}>
          <span>© 2026 FRAMEGYM</span>
          <div className={styles.formFooterLinks}>
            <Link href="/privacidad">Privacidad</Link>
            <a href="mailto:framegymcorp@gmail.com">¿Necesitas ayuda?</a>
          </div>
        </footer>
      </main>

      {toast.show && (
        <Toast
          message={toast.message}
          type={toast.type}
          onClose={() => setToast({ ...toast, show: false })}
        />
      )}
    </div>
  );
}