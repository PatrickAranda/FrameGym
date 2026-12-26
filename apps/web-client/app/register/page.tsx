"use client";

import ThemeToggle from '../components/theme/ThemeToggle';
import React, { useState, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import { auth } from "../../lib/firebase";
import {
  signInWithEmailAndPassword,
} from "firebase/auth";
import styles from "./Register.module.css";
import Link from "next/link";
import Image from "next/image";
import logoMancuerna from "@/public/images/Mancuerna-Amarilla-Logo.jpg";
import Toast from "@/app/components/toast/Toast";
import { accountApi } from "@/lib/services/account.api";
import { homeRouteFor } from "@/lib/home-route";
import { TERMINOS_SECCIONES } from "@/app/data/legal";

import {
  FiUser,
  FiCreditCard,
  FiMail,
  FiPhone,
  FiMapPin,
  FiLock,
  FiEye,
  FiEyeOff,
  FiArrowRight,
  FiShield,
  FiTrendingUp,
  FiRefreshCw,
  FiChevronDown,
  FiCheckCircle,
  FiCheck,
  FiFileText,
  FiX,
} from "react-icons/fi";
import { apiFetch } from '@/lib/api-fetch';

// Comunas de la Región Metropolitana de Santiago
const COMUNAS_RM = [
  "Alhué",
  "Buin",
  "Calera de Tango",
  "Cerrillos",
  "Cerro Navia",
  "Colina",
  "Conchalí",
  "Curacaví",
  "El Bosque",
  "El Monte",
  "Estación Central",
  "Huechuraba",
  "Independencia",
  "Isla de Maipo",
  "La Cisterna",
  "La Florida",
  "La Granja",
  "La Pintana",
  "La Reina",
  "Lampa (Batuco)",
  "Las Condes",
  "Lo Barnechea",
  "Lo Espejo",
  "Lo Prado",
  "Macul",
  "Maipú",
  "María Pinto",
  "Melipilla",
  "Ñuñoa",
  "Padre Hurtado",
  "Paine",
  "Pedro Aguirre Cerda",
  "Peñaflor",
  "Peñalolén",
  "Pirque",
  "Providencia",
  "Pudahuel",
  "Puente Alto",
  "Quilicura",
  "Quinta Normal",
  "Recoleta",
  "Renca",
  "San Bernardo",
  "San Joaquín",
  "San José de Maipo",
  "San Miguel",
  "San Pedro",
  "San Ramón",
  "Santiago Centro",
  "Talagante",
  "Tiltil",
  "Vitacura",
];

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000";

// Secciones del modal de Términos y Condiciones: fuente única en app/data/legal.ts

// Formateador automático de RUT (solo números, máx 9 dígitos -> XX.XXX.XXX-X)
function formatNumericRut(rawInput: string): string {
  const digits = rawInput.replace(/\D/g, "").slice(0, 9);
  if (digits.length === 0) return "";
  if (digits.length === 1) return digits;

  const body = digits.slice(0, -1);
  const dv = digits.slice(-1);
  const formattedBody = body.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${formattedBody}-${dv}`;
}

export default function RegisterPage() {
  const router = useRouter();

  const [nombreCompleto, setNombreCompleto] = useState("");
  const [rut, setRut] = useState("");
  const [email, setEmail] = useState("");
  const [phoneDigits, setPhoneDigits] = useState(""); // 8 dígitos después de +569
  const [comuna, setComuna] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  // Estado del Spinner personalizado de Comunas
  const [isComunaOpen, setIsComunaOpen] = useState(false);
  const comunaDropdownRef = useRef<HTMLDivElement | null>(null);

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Estados para Términos y Condiciones con validación de lectura completa
  const [tcChecked, setTcChecked] = useState(false);
  const [showTCModal, setShowTCModal] = useState(false);
  const [hasScrolledToBottom, setHasScrolledToBottom] = useState(false);
  const tcScrollRef = useRef<HTMLDivElement | null>(null);

  const [toast, setToast] = useState<{
    show: boolean;
    message: string;
    type: "success" | "error";
  }>({
    show: false,
    message: "",
    type: "success",
  });

  // Paso 2: verificación del correo con un enlace (vence en 24 h)
  const [step, setStep] = useState<"form" | "verify">("form");
  const [sentTo, setSentTo] = useState("");
  const [resendIn, setResendIn] = useState(0);
  const [sendingCode, setSendingCode] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [verified, setVerified] = useState(false);

  const showToast = (message: string, type: "success" | "error") => {
    setToast({ show: true, message, type });
  };

  // Cuenta regresiva para reenviar el enlace
  useEffect(() => {
    if (resendIn <= 0) return;
    const t = window.setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => window.clearTimeout(t);
  }, [resendIn]);

  const sendVerificationCode = async () => {
    setSendingCode(true);
    try {
      const res = await accountApi.sendEmailVerify();
      setSentTo(res.sentTo);
      setResendIn(res.resendIn ?? 60);
      return true;
    } catch (err: unknown) {
      showToast((err as Error)?.message || "No pudimos enviar el enlace. Intenta de nuevo.", "error");
      return false;
    } finally {
      setSendingCode(false);
    }
  };

  /** Revisa si el usuario ya abrió el enlace (puede hacerlo en otra pestaña o en el celular). */
  const checkVerified = async (silent = false) => {
    const user = auth.currentUser;
    if (!user || verifying || verified) return;
    if (!silent) setVerifying(true);
    try {
      await user.reload();
      if (auth.currentUser?.emailVerified) {
        await auth.currentUser.getIdToken(true);
        const dest = await homeRouteFor(auth.currentUser.uid);
        setVerified(true);
        showToast(
          dest === "/form-per"
            ? "¡Correo verificado! Vamos a personalizar tu experiencia."
            : "¡Correo verificado! Bienvenido a FrameGym.",
          "success",
        );
        setTimeout(() => router.push(dest), 1800);
      } else if (!silent) {
        showToast("Aún no vemos tu correo verificado. Abre el enlace que te enviamos.", "error");
      }
    } catch {
      if (!silent) showToast("No pudimos revisar tu cuenta. Intenta de nuevo.", "error");
    } finally {
      if (!silent) setVerifying(false);
    }
  };

  // Mientras espera, revisa cada 5 s si el enlace ya se abrió.
  useEffect(() => {
    if (step !== "verify" || !sentTo || verified) return;
    const t = window.setInterval(() => checkVerified(true), 5000);
    return () => window.clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, sentTo, verified]);

  // Cerrar el menú desplegable de comunas al hacer clic fuera
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        comunaDropdownRef.current &&
        !comunaDropdownRef.current.contains(e.target as Node)
      ) {
        setIsComunaOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // 1. Nombre: solo letras y espacios
  const handleNombreChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const clean = e.target.value.replace(/[^a-zA-ZáéíóúÁÉÍÓÚñÑüÜ\s]/g, "");
    setNombreCompleto(clean);
  };

  // 2. RUT: solo números, formato automático XX.XXX.XXX-X
  const handleRutChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setRut(formatNumericRut(e.target.value));
  };

  // 3. Teléfono: máximo 8 dígitos numéricos después del prefijo fijo +56 9
  const handlePhoneChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const onlyNums = e.target.value.replace(/\D/g, "").slice(0, 8);
    setPhoneDigits(onlyNums);
  };

  // 4. Detectar cuando el usuario llega hasta el final del scroll en el modal de TyC
  const handleTermsScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    const reachedBottom =
      el.scrollTop + el.clientHeight >= el.scrollHeight - 20;
    if (reachedBottom) {
      setHasScrolledToBottom(true);
    }
  };

  const handleOpenTermsModal = () => {
    setShowTCModal(true);
  };

  const handleCheckboxInteraction = () => {
    if (!hasScrolledToBottom) {
      showToast(
        "Debes abrir y leer los Términos y Condiciones hasta el final para poder marcar la casilla.",
        "error"
      );
      setShowTCModal(true);
      return;
    }
    setTcChecked((prev) => !prev);
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!nombreCompleto.trim() || nombreCompleto.trim().length < 3) {
      showToast("Ingresa tu nombre completo válido (solo letras).", "error");
      return;
    }

    const rawRutDigits = rut.replace(/\D/g, "");
    if (rawRutDigits.length < 8 || rawRutDigits.length > 9) {
      showToast("Ingresa un RUT válido (ej. 12.345.678-9).", "error");
      return;
    }

    if (phoneDigits.length !== 8) {
      showToast(
        "El número telefónico debe contener exactamente 8 dígitos después de +56 9.",
        "error"
      );
      return;
    }

    if (!comuna) {
      showToast("Selecciona tu comuna de la Región Metropolitana.", "error");
      return;
    }

    const hasUpperCase = /[A-Z]/.test(password);
    const hasNumber = /\d/.test(password);
    if (password.length < 8 || !hasUpperCase || !hasNumber) {
      showToast(
        "La contraseña debe tener al menos 8 caracteres, una mayúscula y un número.",
        "error"
      );
      return;
    }

    if (password !== confirmPassword) {
      showToast("Las contraseñas no coinciden.", "error");
      return;
    }

    if (!tcChecked) {
      showToast(
        "Debes leer y aceptar los Términos y Condiciones para crear tu cuenta.",
        "error"
      );
      return;
    }

    setIsSubmitting(true);

    try {
      const [nombre, ...apellidoParts] = nombreCompleto.trim().split(/\s+/);
      const apellido = apellidoParts.join(" ");
      const fullPhone = `+569${phoneDigits}`;

      const response = await apiFetch(`${API_URL}/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nombre: nombre || "",
          apellido: apellido || "",
          rut,
          email: email.trim(),
          telefono: fullPhone,
          comuna,
          password,
          "form-per": 0,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || "Error desconocido desde el servidor.");
      }

      // Iniciamos sesión y pedimos el enlace de verificación: es el mismo
      // correo de "Verificar correo" de Mi Cuenta, enviado por nuestro backend.
      await signInWithEmailAndPassword(auth, email.trim(), password);
      setStep("verify");
      setIsSubmitting(false);
      const sent = await sendVerificationCode();
      if (sent) {
        showToast("¡Cuenta creada! Te enviamos un enlace a tu correo.", "success");
      }
    } catch (err: unknown) {
      showToast((err as Error)?.message || "Ocurrió un error en el registro.", "error");
      setIsSubmitting(false);
    }
  };

  return (
    <div className={styles.container}>
      {/* =================================================================
          MODAL DE TÉRMINOS Y CONDICIONES AMPLIO Y ESTILIZADO
         ================================================================= */}
      {showTCModal && (
        <div
          className={styles.tcBackdrop}
          onClick={() => setShowTCModal(false)}
        >
          <div
            className={styles.tcModal}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={styles.tcModalTopBar}>
              <div className={styles.tcModalHeader}>
                <span className={styles.tcModalKicker}>
                  <FiFileText size={13} /> DOCUMENTO OFICIAL • FRAMEGYM FMS 2026
                </span>
                <h2>Términos y Condiciones de Uso</h2>
              </div>
              <button
                type="button"
                className={styles.tcCloseIconBtn}
                onClick={() => setShowTCModal(false)}
                aria-label="Cerrar modal"
              >
                <FiX size={20} />
              </button>
            </div>

            <div
              ref={tcScrollRef}
              onScroll={handleTermsScroll}
              className={styles.tcContentMinimalScroll}
            >
              <div className={styles.tcIntroBanner}>
                Al registrarse y crear una cuenta en{" "}
                <strong>FrameGym</strong>, usted declara haber leído,
                comprendido y aceptado íntegramente las siguientes normativas
                que regulan el uso de nuestras instalaciones y plataforma
                digital:
              </div>

              <div className={styles.tcSectionsList}>
                {TERMINOS_SECCIONES.map((sec) => (
                  <div key={sec.num} className={styles.tcSectionCard}>
                    <div className={styles.tcSectionHeader}>
                      <span className={styles.tcSectionNum}>{sec.num}</span>
                      <h3>{sec.titulo}</h3>
                    </div>
                    <ul className={styles.tcBulletList}>
                      {sec.items.map((item, idx) => (
                        <li key={idx}>{item}</li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>

              <div className={styles.tcEndFooterNote}>
                Fin del documento oficial — FrameGym Chile © 2026.
              </div>
            </div>

            <div
              className={`${styles.tcScrollMsg} ${
                hasScrolledToBottom ? styles.tcScrollUnlocked : ""
              }`}
            >
              {hasScrolledToBottom ? (
                <>
                  <FiCheckCircle size={17} /> Has leído todo el documento. Ya
                  puedes aceptar los Términos y Condiciones.
                </>
              ) : (
                <>
                  Desliza hasta el final del documento para habilitar el botón
                  de aceptación.
                </>
              )}
            </div>

            <div className={styles.tcModalActions}>
              <button
                type="button"
                onClick={() => setShowTCModal(false)}
                className={styles.tcDeclineButton}
              >
                Cerrar
              </button>
              <button
                type="button"
                disabled={!hasScrolledToBottom}
                onClick={() => {
                  setTcChecked(true);
                  setShowTCModal(false);
                }}
                className={styles.tcAcceptButton}
              >
                Aceptar Términos y Condiciones
              </button>
            </div>
          </div>
        </div>
      )}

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
              TU PRÓXIMA <br />
              VERSIÓN <br />
              EMPIEZA AQUÍ.
            </h1>

            <p className={styles.description}>
              Dale dirección a tu esfuerzo.
              <br />
              Nosotros te acompañamos en el camino.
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
          PANEL DERECHO (FORMULARIO DE REGISTRO OSCURO)
         ================================================================= */}
      <main className={styles.formPanel}>
        <div className={styles.topAuthSwitch}>
          <span>¿Ya tienes una cuenta?</span>
          <Link href="/login">Inicia sesión</Link>
          <ThemeToggle className={styles.topThemeToggle} />
        </div>

        <div className={styles.formContainer}>
          {step === "verify" ? (
            <div className={styles.verifyCard} key="verify">
              <span className={styles.verifyIcon}>
                {verified ? <FiCheckCircle size={26} /> : <FiMail size={26} />}
              </span>
              <span className={styles.formKicker}>VERIFICA TU CORREO</span>
              <h2 className={styles.formTitle}>
                {verified ? "¡Correo verificado!" : "Revisa tu bandeja"}
              </h2>
              <p className={styles.formSubtitle}>
                {verified
                  ? "Te llevamos a personalizar tu experiencia..."
                  : sentTo
                    ? <>Enviamos un enlace a <strong>{sentTo}</strong>. Ábrelo para activar tu cuenta (vence en 24 horas). Esta página se actualizará sola.</>
                    : sendingCode
                      ? "Enviando tu enlace de verificación..."
                      : "Pide tu enlace de verificación para activar tu cuenta."}
              </p>

              {!verified && (
                <>
                  <button
                    type="button"
                    className={`${styles.submitButton} ${styles.verifyButton}`}
                    disabled={!sentTo || verifying}
                    onClick={() => checkVerified()}
                  >
                    <span>{verifying ? "Revisando..." : "Ya lo verifiqué"}</span>
                    <FiArrowRight size={18} />
                  </button>

                  <div className={styles.verifyActions}>
                    <button
                      type="button"
                      className={styles.verifyLinkBtn}
                      disabled={resendIn > 0 || sendingCode}
                      onClick={async () => {
                        if (await sendVerificationCode()) {
                          showToast("Te enviamos un enlace nuevo.", "success");
                        }
                      }}
                    >
                      <FiRefreshCw size={14} />
                      {resendIn > 0 ? `Reenviar enlace en ${resendIn} s` : "Reenviar enlace"}
                    </button>
                    <button
                      type="button"
                      className={styles.verifyLinkBtn}
                      onClick={() => router.push("/form-per")}
                    >
                      Verificar más tarde
                      <FiArrowRight size={14} />
                    </button>
                  </div>

                  <p className={styles.verifyHint}>
                    <FiShield size={13} /> ¿No llegó? Revisa spam. También puedes verificarlo después desde Mi Cuenta.
                  </p>
                </>
              )}
            </div>
          ) : (
          <>
          <div className={styles.formHeaderBlock}>
            <span className={styles.formKicker}>EMPIEZA TU CAMBIO</span>
            <h2 className={styles.formTitle}>Crea tu cuenta</h2>
            <p className={styles.formSubtitle}>
              Tu entrenamiento, tus metas, tu mejor versión.
            </p>
          </div>

          <form onSubmit={handleRegister} className={styles.form}>
            {/* Nombre Completo (Solo letras) */}
            <div className={styles.inputGroup}>
              <label htmlFor="nombreCompleto">Nombre completo</label>
              <div className={styles.inputWrapper}>
                <span className={styles.inputIcon}>
                  <FiUser />
                </span>
                <input
                  id="nombreCompleto"
                  type="text"
                  placeholder="Ej. Ana Pérez"
                  value={nombreCompleto}
                  onChange={handleNombreChange}
                  maxLength={50}
                  required
                />
              </div>
            </div>

            {/* RUT (Solo números + puntos y guion automáticos) */}
            <div className={styles.inputGroup}>
              <label htmlFor="rut">RUT</label>
              <div className={styles.inputWrapper}>
                <span className={styles.inputIcon}>
                  <FiCreditCard />
                </span>
                <input
                  id="rut"
                  type="text"
                  inputMode="numeric"
                  placeholder="12.345.678-9"
                  value={rut}
                  onChange={handleRutChange}
                  maxLength={12}
                  required
                />
              </div>
            </div>

            {/* Correo Electrónico */}
            <div className={`${styles.inputGroup} ${styles.fullWidth}`}>
              <label htmlFor="email">Correo electrónico</label>
              <div className={styles.inputWrapper}>
                <span className={styles.inputIcon}>
                  <FiMail />
                </span>
                <input
                  id="email"
                  type="email"
                  placeholder="nombre@correo.cl"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  maxLength={80}
                  required
                />
              </div>
            </div>

            {/* Número Telefónico (Prefijo +56 9 perfectamente alineado en bloque) */}
            <div className={styles.inputGroup}>
              <label htmlFor="telefono">Número telefónico</label>
              <div className={styles.phoneFieldGroup}>
                <span className={styles.phoneIconBox}>
                  <FiPhone />
                </span>
                <span className={styles.phonePrefixBadge}>+56 9</span>
                <input
                  id="telefono"
                  type="tel"
                  inputMode="numeric"
                  className={styles.phoneCleanInput}
                  placeholder="1234 5678"
                  value={phoneDigits}
                  onChange={handlePhoneChange}
                  maxLength={8}
                  required
                />
              </div>
            </div>

            {/* Comuna (Dropdown personalizado con scrollbar oscuro/dorado) */}
            <div className={styles.inputGroup} ref={comunaDropdownRef}>
              <label>Comuna</label>
              <div className={styles.customSelectWrapper}>
                <button
                  type="button"
                  className={`${styles.customSelectTrigger} ${
                    isComunaOpen ? styles.customSelectTriggerOpen : ""
                  }`}
                  onClick={() => setIsComunaOpen((prev) => !prev)}
                >
                  <span className={styles.inputIcon}>
                    <FiMapPin />
                  </span>
                  <span
                    className={
                      comuna
                        ? styles.selectedComunaText
                        : styles.placeholderComunaText
                    }
                  >
                    {comuna || "Selecciona tu comuna"}
                  </span>
                  <span
                    className={`${styles.selectChevron} ${
                      isComunaOpen ? styles.selectChevronRotated : ""
                    }`}
                  >
                    <FiChevronDown />
                  </span>
                </button>

                {isComunaOpen && (
                  <div className={styles.customSelectDropdown}>
                    {COMUNAS_RM.map((c) => {
                      const isSelected = comuna === c;
                      return (
                        <button
                          key={c}
                          type="button"
                          className={`${styles.customSelectOption} ${
                            isSelected ? styles.customSelectOptionActive : ""
                          }`}
                          onClick={() => {
                            setComuna(c);
                            setIsComunaOpen(false);
                          }}
                        >
                          <span>{c}</span>
                          {isSelected && <FiCheck size={15} color="#f5c518" />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Contraseña (con ojo y límite de 24 caracteres) */}
            <div className={styles.inputGroup}>
              <label htmlFor="password">Contraseña</label>
              <div className={styles.inputWrapper}>
                <span className={styles.inputIcon}>
                  <FiLock />
                </span>
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  placeholder="Crea una contraseña"
                  value={password}
                  onChange={(e) => setPassword(e.target.value.slice(0, 24))}
                  minLength={8}
                  maxLength={24}
                  required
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

            {/* Confirma tu contraseña (con ojo y límite de 24 caracteres) */}
            <div className={styles.inputGroup}>
              <label htmlFor="confirmPassword">Confirma tu contraseña</label>
              <div className={styles.inputWrapper}>
                <span className={styles.inputIcon}>
                  <FiLock />
                </span>
                <input
                  id="confirmPassword"
                  type={showConfirmPassword ? "text" : "password"}
                  placeholder="Repite tu contraseña"
                  value={confirmPassword}
                  onChange={(e) =>
                    setConfirmPassword(e.target.value.slice(0, 24))
                  }
                  minLength={8}
                  maxLength={24}
                  required
                />
                <button
                  type="button"
                  className={styles.eyeButton}
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  tabIndex={-1}
                  aria-label="Mostrar u ocultar confirmación de contraseña"
                >
                  {showConfirmPassword ? <FiEye /> : <FiEyeOff />}
                </button>
              </div>
            </div>

            <div className={`${styles.fullWidth} ${styles.passwordHint}`}>
              Usa al menos 8 caracteres, una mayúscula y un número (máx. 24
              caracteres).
            </div>

            {/* Casilla de Términos y Condiciones bloqueada hasta leer al fondo */}
            <div className={`${styles.fullWidth} ${styles.termsRow}`}>
              <div className={styles.tcCheckboxLabel}>
                <input
                  type="checkbox"
                  checked={tcChecked}
                  onChange={handleCheckboxInteraction}
                  className={`${styles.tcCheckboxInput} ${
                    hasScrolledToBottom ? styles.tcCheckboxEnabled : ""
                  }`}
                />
                <span>He leído y acepto los </span>
                <button
                  type="button"
                  onClick={handleOpenTermsModal}
                  className={styles.tcLinkBtn}
                >
                  Términos y Condiciones.
                </button>
              </div>
            </div>

            <button
              type="submit"
              className={`${styles.submitButton} ${styles.fullWidth}`}
              disabled={!tcChecked || isSubmitting}
            >
              <span>
                {isSubmitting ? "Creando cuenta..." : "Crear mi cuenta"}
              </span>
              <FiArrowRight size={18} />
            </button>

            <div className={`${styles.fullWidth} ${styles.securityNote}`}>
              <FiShield size={14} />
              <span>
                Tus datos están protegidos. Tu progreso es personal.
              </span>
            </div>
          </form>
          </>
          )}
        </div>

        <footer className={styles.formFooter}>
          <span>© 2026 FRAMEGYM</span>
          <div className={styles.formFooterLinks}>
            <button
              type="button"
              onClick={handleOpenTermsModal}
              className={styles.footerLinkBtn}
            >
              Privacidad
            </button>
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