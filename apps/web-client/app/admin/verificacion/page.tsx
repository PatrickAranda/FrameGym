"use client";

import React, { useCallback, useEffect, useState, useRef, KeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import styles from "./verificacion.module.css";
import Toast from "@/app/components/toast/Toast";
import ThemeToggle from "@/app/components/theme/ThemeToggle";
import { auth } from "@/lib/firebase";
import { accountApi, AccountApiError } from "@/lib/services/account.api";

import {
  FiCheck,
  FiShield,
  FiArrowRight,
  FiArrowLeft,
  FiLock,
  FiEye,
  FiEyeOff,
} from "react-icons/fi";

export default function VerificationPage() {
  const router = useRouter();

  // Estado para los 6 dígitos y visibilidad tipo contraseña
  const [code, setCode] = useState(["", "", "", "", "", ""]);
  const [showCode, setShowCode] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [toast, setToast] = useState<{
    show: boolean;
    message: string;
    type: "success" | "error";
  }>({
    show: false,
    message: "",
    type: "success",
  });

  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);

  const showToast = (message: string, type: "success" | "error") => {
    setToast({ show: true, message, type });
  };

  // El código lo genera el servidor y llega al correo de la cuenta admin.
  const [sentTo, setSentTo] = useState("");
  const [isSending, setIsSending] = useState(false);
  const requestedRef = useRef(false);

  const sendCode = useCallback(async () => {
    setIsSending(true);
    try {
      await auth.authStateReady();
      const res = await accountApi.sendAdminAccessCode();
      setSentTo(res.sentTo);
      showToast(`Código enviado a ${res.sentTo}.`, "success");
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : "No se pudo enviar el código.",
        "error",
      );
      if (error instanceof AccountApiError && [401, 403].includes(error.status)) {
        router.replace("/login");
      }
    } finally {
      setIsSending(false);
    }
  }, [router]);

  useEffect(() => {
    if (requestedRef.current) return;
    requestedRef.current = true;
    void sendCode();
  }, [sendCode]);

  const handleChange = (index: number, value: string) => {
    const cleanDigit = value.replace(/\D/g, "");
    if (!cleanDigit && value !== "") return;

    const newCode = [...code];
    newCode[index] = cleanDigit.slice(-1);
    setCode(newCode);

    if (cleanDigit && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleKeyDown = (index: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && !code[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    e.preventDefault();
    const pastedData = e.clipboardData.getData("text").replace(/\D/g, "");
    const digits = pastedData.slice(0, 6).split("");

    const newCode = [...code];
    digits.forEach((digit, i) => {
      if (i < 6) newCode[i] = digit;
    });
    setCode(newCode);

    const nextEmpty = newCode.findIndex((c) => !c);
    if (nextEmpty !== -1) {
      inputRefs.current[nextEmpty]?.focus();
    } else {
      inputRefs.current[5]?.focus();
    }
  };

  const handleVerification = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    const accessCode = code.join("");

    if (accessCode.length !== 6) {
      showToast("Por favor ingresa los 6 dígitos completos.", "error");
      setIsSubmitting(false);
      return;
    }

    try {
      await accountApi.verifyAdminAccessCode(accessCode);
      showToast("¡Código verificado! Redirigiendo...", "success");
      setTimeout(() => {
        router.push("/admin/dashboard-admin");
      }, 1000);
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : "Código de acceso incorrecto.",
        "error",
      );
      setCode(["", "", "", "", "", ""]);
      inputRefs.current[0]?.focus();
      setIsSubmitting(false);
    }
  };

  return (
    <div className={styles.container}>
      <div className="adm-theme-corner">
        <ThemeToggle />
      </div>
      <div className={styles.contentWrapper}>
        {/* =================================================================
            COLUMNA IZQUIERDA (INFORMACIÓN DE SEGURIDAD Y PASOS)
           ================================================================= */}
        <section className={`${styles.infoPanel} fg-page-enter`}>
          <div className={styles.kickerRow}>
            <span className={styles.kickerLine} />
            <span className={styles.kickerText}>SOLO ADMINISTRADORES</span>
          </div>

          <h1 className={styles.headline}>
            Tu gestión, <br />
            bajo protección.
          </h1>

          <p className={styles.description}>
            Un último paso para confirmar tu identidad y acceder de forma segura
            a la administración de FRAMEGYM.
          </p>

          {/* Stepper Vertical */}
          <div className={styles.stepsContainer}>
            <div className={styles.stepItem}>
              <div className={styles.stepIndicatorCol}>
                <div className={styles.stepCircleDone}>
                  <FiCheck size={15} />
                </div>
                <div className={styles.stepConnectorLine} />
              </div>
              <div className={styles.stepTextCol}>
                <strong>Credenciales confirmadas</strong>
                <span>Tu cuenta ha sido identificada.</span>
              </div>
            </div>

            <div className={styles.stepItem}>
              <div className={styles.stepIndicatorCol}>
                <div className={styles.stepCircleActive}>02</div>
              </div>
              <div className={styles.stepTextCol}>
                <strong>Verificación de identidad</strong>
                <span>Confirma tu código de acceso único.</span>
              </div>
            </div>
          </div>

          <div className={styles.leftDivider} />

          <div className={styles.leftSecurityNote}>
            <FiShield size={16} className={styles.shieldNoteIcon} />
            <p>
              Una capa adicional de seguridad para proteger tu equipo y la
              información de tu gimnasio.
            </p>
          </div>
        </section>

        {/* =================================================================
            COLUMNA DERECHA (TARJETA DE VERIFICACIÓN DE ADMINISTRADOR)
           ================================================================= */}
        <section className={styles.cardPanel}>
          <form onSubmit={handleVerification} className={styles.verificationCard}>
            <div className={styles.cardTopRow}>
              <div className={styles.shieldBadgeBox}>
                <FiShield size={22} />
              </div>
              <span className={styles.stepPill}>Paso 2 de 2</span>
            </div>

            <h2 className={styles.cardTitle}>
              Verificación de <br />
              administrador
            </h2>

            <p className={styles.cardSubtitle}>
              {sentTo
                ? `Ingresa el código de 6 dígitos que enviamos a ${sentTo}.`
                : "Te enviaremos un código de 6 dígitos al correo de tu cuenta."}
            </p>

            <div className={styles.codeSection}>
              <div className={styles.codeLabelRow}>
                <label htmlFor="code-0">Código de verificación</label>
                <div className={styles.codeMetaRight}>
                  <span>6 dígitos</span>
                  <button
                    type="button"
                    className={styles.eyeToggleBtn}
                    onClick={() => setShowCode((prev) => !prev)}
                    tabIndex={-1}
                    title={showCode ? "Ocultar código" : "Mostrar código"}
                    aria-label={showCode ? "Ocultar código" : "Mostrar código"}
                  >
                    {showCode ? <FiEye size={16} /> : <FiEyeOff size={16} />}
                  </button>
                </div>
              </div>

              {/* 6 CASILLAS EN FORMATO CONTRASEÑA CON VISUALIZACIÓN DE OJO */}
              <div className={styles.codeInputContainer}>
                {code.map((digit, index) => (
                  <input
                    key={index}
                    ref={(el) => {
                      inputRefs.current[index] = el;
                    }}
                    id={`code-${index}`}
                    type={showCode ? "text" : "password"}
                    inputMode="numeric"
                    maxLength={1}
                    placeholder="-"
                    value={digit}
                    onChange={(e) => handleChange(index, e.target.value)}
                    onKeyDown={(e) => handleKeyDown(index, e)}
                    onPaste={index === 0 ? handlePaste : undefined}
                    className={`${styles.codeInput} ${
                      digit ? styles.codeInputFilled : ""
                    }`}
                    autoComplete="off"
                  />
                ))}
              </div>

              <span className={styles.codeHint}>
                Introduce tu código de acceso único para continuar.
              </span>
            </div>

            <button
              type="submit"
              className={styles.submitButton}
              disabled={isSubmitting}
            >
              <span>
                {isSubmitting ? "Verificando código..." : "Verificar código"}
              </span>
              <FiArrowRight size={17} />
            </button>

            <button
              type="button"
              onClick={sendCode}
              disabled={isSending}
              className={styles.backToLoginBtn}
            >
              <span>{isSending ? "Enviando código..." : "Reenviar código"}</span>
            </button>

            <button
              type="button"
              onClick={() => router.push("/login")}
              className={styles.backToLoginBtn}
            >
              <FiArrowLeft size={15} />
              <span>Volver al inicio de sesión</span>
            </button>

            <div className={styles.cardBottomDivider} />

            <div className={styles.cardFooterNote}>
              <FiLock size={13} />
              <span>Por tu seguridad, no compartas este código.</span>
            </div>
          </form>
        </section>
      </div>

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