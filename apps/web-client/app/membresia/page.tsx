'use client';

import React, { useEffect, useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from '@/lib/firebase';
import Navbar from '@/app/components/Navbar';
import Toast from '@/app/components/toast/Toast';
import AtlasMembresiaChat from '@/app/components/AtlasMembresiaChat';
import styles from './Membresia.module.css';
import {
  FiLock,
  FiCreditCard,
  FiX,
  FiClock,
  FiCheckCircle,
  FiRefreshCw,
  FiTrash2,
  FiAlertTriangle,
  FiTrendingUp,
  FiInfo,
  FiShield,
  FiZap,
  FiExternalLink,
  FiCopy,
  FiSettings,
  FiChevronDown,
  FiMessageSquare,
} from 'react-icons/fi';
import { Dumbbell } from 'lucide-react';
import Footer from '../components/Footer';
import MembresiaSkeleton from './MembresiaSkeleton';
import { apiFetch } from '@/lib/api-fetch';

const BACKEND_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';

interface PlanDto {
  id: string;
  name: string;
  price: number;
  features: string[];
  recommended?: boolean;
}

interface PaymentHistoryItemDto {
  id: string;
  planId: string;
  planName: string;
  price: number;
  paymentDate: string;
  expirationDate: string;
  paymentMethod: string;
  status: 'PAGADO' | 'RENOVACIÓN ADMIN';
}

interface UpcomingChargeDto {
  cycleNumber: number;
  chargeDate: string;
  expirationDate: string;
  planName: string;
  price: number;
  paymentMethod?: string;
}

interface SavedCardDto {
  cardNumber: string;
  last4: string;
  expiry: string;
}

interface UserBranchDto {
  sucursal: string;
  direccion: string;
  nextPaymentDate?: string;
  currentPlanName?: string;
  currentPlanPrice?: number;
  lastPaymentMethod?: string;
  planStartDate?: string;
  savedCard?: SavedCardDto | null;
}

interface MembershipResponseDto {
  userBranch: UserBranchDto;
  availablePlans: PlanDto[];
  paymentHistory?: PaymentHistoryItemDto[];
  upcomingCharges?: UpcomingChargeDto[];
}

interface WebpayMembershipReceipt {
  buyOrder: string;
  authorizationCode: string;
  cardLast4: string;
  paymentType: string;
  installments: number;
  amount: number;
  planName: string;
  folio?: string;
  siiTrackId?: string;
  montoNeto?: number;
  montoIva?: number;
}

const CANCEL_REASONS = [
  'Costo mensual / Situación económica',
  'Falta de tiempo para entrenar',
  'Cambio de domicilio o lejanía de la sede',
  'Lesión o motivo de salud (Puedes congelar con Atlas)',
  'Inconformidad con equipamiento o horarios en mi sede',
  'Otro motivo personal',
];

export default function MembresiaPage() {
  const router = useRouter();
  // Viene de Mi Cuenta → "Solicitar cambio" de sede: abrimos el trámite en el chat.
  const [abrirCambioSede, setAbrirCambioSede] = useState(false);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('accion') === 'cambio-sede') {
      setAbrirCambioSede(true);
      params.delete('accion');
      const qs = params.toString();
      window.history.replaceState(null, '', `${window.location.pathname}${qs ? `?${qs}` : ''}`);
    }
  }, []);

  const [userUid, setUserUid] = useState(null as string | null);
  const [userEmail, setUserEmail] = useState('');
  const [userName, setUserName] = useState('Socio FrameGym');
  const [data, setData] = useState(null as MembershipResponseDto | null);
  const [loading, setLoading] = useState(true);

  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [selectedPlan, setSelectedPlan] = useState(null as PlanDto | null);
  const [loadingPay, setLoadingPay] = useState(false);
  const [verifyingWebpay, setVerifyingWebpay] = useState(false);

  // Menú desplegable "Gestionar Membresía" con explicación de consecuencias
  const [showManageMenu, setShowManageMenu] = useState(false);

  const [isRenewing, setIsRenewing] = useState(false);
  const [isUpgrading, setIsUpgrading] = useState(false);
  const [mostrarPlanesParaCambio, setMostrarPlanesParaCambio] = useState(false);

  // Modal de Cancelación con Feedback obligatorio + opción de Arreglo en Sede
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [cancelMode, setCancelMode] = useState(
    'cancel' as 'cancel' | 'arrangement',
  );
  const [cancelReason, setCancelReason] = useState(CANCEL_REASONS[0]);
  const [cancelFeedbackText, setCancelFeedbackText] = useState('');
  const [cancelingPlan, setCancelingPlan] = useState(false);

  const [webpayReceipt, setWebpayReceipt] = useState(
    null as WebpayMembershipReceipt | null,
  );

  const processedTokenRef = useRef(null as string | null);

  const [toast, setToast] = useState({
    show: false,
    message: '',
    type: 'success' as 'success' | 'error',
  });

  const showToast = (message: string, type: 'success' | 'error') => {
    setToast({ show: true, message, type });
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        router.push('/login');
        return;
      }
      setUserUid(user.uid);
      setUserEmail(user.email || '');
      setUserName(
        user.displayName || user.email?.split('@')[0] || 'Socio FrameGym',
      );
      await fetchData(user.uid);
    });
    return () => unsubscribe();
  }, [router]);

  // Detectar retorno desde Transbank Webpay Plus (?token_ws=... o ?TBK_TOKEN=...)
  useEffect(() => {
    if (!userUid || typeof window === 'undefined') return;

    const params = new URLSearchParams(window.location.search);
    const tokenWs = params.get('token_ws');
    const tbkToken = params.get('TBK_TOKEN');

    if (tbkToken && !tokenWs) {
      window.history.replaceState({}, '', window.location.pathname);
      showToast(
        'El pago en Webpay Plus fue anulado antes de completarse.',
        'error',
      );
      return;
    }

    if (tokenWs && processedTokenRef.current !== tokenWs) {
      processedTokenRef.current = tokenWs;
      window.history.replaceState({}, '', window.location.pathname);
      confirmarPagoWebpay(tokenWs, userUid);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userUid]);

  const confirmarPagoWebpay = async (tokenWs: string, uid: string) => {
    setVerifyingWebpay(true);
    try {
      const res = await apiFetch(`${BACKEND_URL}/transbank/commit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token_ws: tokenWs }),
      });

      const result = await res.json().catch(() => null);

      if (res.ok && result?.success) {
        setWebpayReceipt({
          buyOrder: result.buyOrder || 'FGM-TBK',
          authorizationCode: result.authorizationCode || '000000',
          cardLast4: result.cardLast4 || '6623',
          paymentType: result.paymentType || 'Webpay Plus',
          installments: Number(result.installments || 0),
          amount: Number(result.amount || 0),
          planName: result.planName || 'Membresía FrameGym',
          folio: result.folio || '',
          siiTrackId: result.siiTrackId || '',
          montoNeto: Number(result.montoNeto || 0),
          montoIva: Number(result.montoIva || 0),
        });
        showToast(
          result.message ||
            '¡Pago aprobado por Transbank Webpay Plus! Boleta SII enviada a tu correo.',
          'success',
        );
        setMostrarPlanesParaCambio(false);
        await fetchData(uid);
      } else {
        showToast(
          result?.message ||
            'La transacción fue rechazada por Transbank Webpay.',
          'error',
        );
      }
    } catch (error) {
      console.error('Error confirmando Webpay:', error);
      showToast(
        'Error al verificar la transacción con Transbank Webpay.',
        'error',
      );
    } finally {
      setVerifyingWebpay(false);
    }
  };

  const fetchData = async (uid: string) => {
    try {
      const res = await apiFetch(`${BACKEND_URL}/membership/${uid}`, {
        cache: 'no-store',
      });
      if (res.ok) {
        const jsonData: MembershipResponseDto = await res.json();
        setData(jsonData);
      }
    } catch (error) {
      console.error(error);
      showToast('Error al cargar información de membresía', 'error');
    } finally {
      setLoading(false);
    }
  };

  const getDaysRemaining = (dateString?: string) => {
    if (!dateString || dateString === '---') return null;
    const expiry = new Date(`${dateString}T23:59:59`);
    const today = new Date();
    const diffTime = expiry.getTime() - today.getTime();
    return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  };

  const getLoyaltyInfo = (startDateStr?: string) => {
    if (!startDateStr || startDateStr === '---') {
      return {
        cumplidoUnAnio: false,
        diasFaltantesAnio: 365,
        fechaCumpleAnio: '',
      };
    }
    const start = new Date(`${startDateStr}T00:00:00`);
    if (isNaN(start.getTime())) {
      return {
        cumplidoUnAnio: false,
        diasFaltantesAnio: 365,
        fechaCumpleAnio: '',
      };
    }
    const today = new Date();
    const diasTranscurridos = Math.floor(
      (today.getTime() - start.getTime()) / (1000 * 60 * 60 * 24),
    );
    const diasFaltantesAnio = Math.max(0, 365 - Math.max(0, diasTranscurridos));

    const oneYearDate = new Date(start);
    oneYearDate.setDate(start.getDate() + 365);

    return {
      cumplidoUnAnio: diasTranscurridos >= 365,
      diasFaltantesAnio,
      fechaCumpleAnio: oneYearDate.toISOString().split('T')[0],
    };
  };

  const calculateProgress = (dateString?: string, planName?: string) => {
    const daysRemaining = getDaysRemaining(dateString);
    if (daysRemaining === null || daysRemaining <= 0) return 0;
    const totalCycleDays = planName?.toLowerCase().includes('anual')
      ? 365
      : 30;
    if (daysRemaining > totalCycleDays) return 100;
    return Math.max(4, Math.min(100, (daysRemaining / totalCycleDays) * 100));
  };

  const handleRenew = () => {
    setShowManageMenu(false);
    if (!data?.availablePlans || !data?.userBranch?.currentPlanName) {
      showToast('No tienes un plan activo para renovar.', 'error');
      return;
    }
    const currentPlan = data.availablePlans.find(
      (p) => p.name === data.userBranch.currentPlanName,
    );

    if (currentPlan) {
      setIsRenewing(true);
      setIsUpgrading(false);
      setSelectedPlan(currentPlan);
      setShowPaymentModal(true);
    } else {
      showToast('No se encontró la información de tu plan actual.', 'error');
    }
  };

  const handleSelectPlan = (plan: PlanDto) => {
    const currentPrice = Number(data?.userBranch?.currentPlanPrice || 0);
    const tienePlanAsignado = Boolean(
      data?.userBranch?.currentPlanName &&
        data.userBranch.currentPlanName !== 'SIN PLAN ACTIVO',
    );
    const loyalty = getLoyaltyInfo(data?.userBranch?.planStartDate);

    if (
      tienePlanAsignado &&
      plan.price < currentPrice &&
      !loyalty.cumplidoUnAnio
    ) {
      showToast(
        `Restricción de fidelidad: Solo puedes cambiar a un plan de menor valor tras cumplir 1 año de permanencia (te faltan ${loyalty.diasFaltantesAnio} días).`,
        'error',
      );
      return;
    }

    const upgrading = tienePlanAsignado && plan.price > currentPrice;
    setIsRenewing(
      tienePlanAsignado && plan.name === data?.userBranch?.currentPlanName,
    );
    setIsUpgrading(upgrading);
    setSelectedPlan(plan);
    setShowPaymentModal(true);
  };

  // Enviar Solicitud de Arreglo a la colección soporte (Sin perder el plan)
  const handleSubmitBranchArrangement = async () => {
    if (!userUid) return;
    if (!cancelFeedbackText.trim()) {
      showToast(
        'Por favor detalla tu situación o qué arreglo deseas conversar con tu sede.',
        'error',
      );
      return;
    }

    setCancelingPlan(true);
    try {
      const res = await apiFetch(`${BACKEND_URL}/membership/tickets/create`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          uid: userUid,
          userName,
          userEmail,
          subtipo: 'ARREGLO_MEMBRESIA',
          titulo: `Solicitud de Arreglo en Sede (${
            data?.userBranch?.sucursal || 'FrameGym'
          })`,
          descripcion: `Motivo: ${cancelReason}. Detalle del socio: ${cancelFeedbackText.trim()}`,
          motivoBaja: cancelReason,
          sedeActual: data?.userBranch?.sucursal || 'FrameGym',
          planActual: data?.userBranch?.currentPlanName || 'Membresía',
        }),
      });

      if (res.ok) {
        showToast(
          '¡Ticket de arreglo creado en Soporte! Tu sede se comunicará contigo para darte una solución.',
          'success',
        );
        setShowCancelModal(false);
        setShowManageMenu(false);
        setCancelFeedbackText('');
      } else {
        showToast('No se pudo registrar el ticket de arreglo.', 'error');
      }
    } catch {
      showToast('Error de conexión al crear el ticket.', 'error');
    } finally {
      setCancelingPlan(false);
    }
  };

  // Confirmar Baja Definitiva guardando el Feedback en la colección soporte
  const handleCancelSubscription = async () => {
    if (!userUid) return;
    if (!cancelFeedbackText.trim()) {
      showToast(
        'Por favor escribe un breve comentario en el feedback antes de confirmar la baja.',
        'error',
      );
      return;
    }

    setCancelingPlan(true);
    try {
      const res = await apiFetch(
        `${BACKEND_URL}/membership/admin/remove-user-plan`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            uid: userUid,
            motivoBaja: cancelReason,
            feedback: cancelFeedbackText.trim(),
            sedeActual: data?.userBranch?.sucursal || 'FrameGym',
          }),
        },
      );

      if (res.ok) {
        showToast(
          'Tu suscripción ha sido cancelada, guardamos tu feedback y enviamos el comprobante a tu correo.',
          'success',
        );
        setShowCancelModal(false);
        setShowManageMenu(false);
        setMostrarPlanesParaCambio(false);
        setCancelFeedbackText('');
        await fetchData(userUid);
      } else {
        showToast(
          'No se pudo cancelar la suscripción. Intenta de nuevo.',
          'error',
        );
      }
    } catch (error) {
      console.error(error);
      showToast('Error de conexión al cancelar la suscripción.', 'error');
    } finally {
      setCancelingPlan(false);
    }
  };

  const redirectToTransbankForm = (url: string, token: string) => {
    const form = document.createElement('form');
    form.method = 'POST';
    form.action = url;

    const input = document.createElement('input');
    input.type = 'hidden';
    input.name = 'token_ws';
    input.value = token;

    form.appendChild(input);
    document.body.appendChild(form);
    form.submit();
  };

  const handleStartWebpayPayment = async () => {
    if (!selectedPlan || !userUid) return;

    setLoadingPay(true);
    try {
      const returnUrl = `${window.location.origin}/membresia`;
      const response = await apiFetch(
        `${BACKEND_URL}/transbank/membership/create`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            uid: userUid,
            planId: selectedPlan.id,
            planName: selectedPlan.name,
            price: selectedPlan.price,
            returnUrl,
          }),
        },
      );

      const resData = await response.json().catch(() => null);

      if (response.ok && resData?.url && resData?.token) {
        redirectToTransbankForm(resData.url, resData.token);
      } else {
        showToast(
          resData?.message ||
            'No se pudo iniciar la transacción con Transbank Webpay.',
          'error',
        );
        setLoadingPay(false);
      }
    } catch (error) {
      showToast('Error de conexión con la pasarela Transbank.', 'error');
      setLoadingPay(false);
    }
  };

  const handleCopyTestCard = (cardStr: string, label: string) => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(cardStr);
      showToast(`${label} (${cardStr}) copiada al portapapeles`, 'success');
    }
  };

  const handleLogout = async () => {
    await auth.signOut();
    router.push('/login');
  };

  if (loading || verifyingWebpay)
    return (
      <MembresiaSkeleton
        notice={
          verifyingWebpay
            ? 'Validando pago en Webpay Plus y emitiendo boleta SII...'
            : undefined
        }
      />
    );

  const diasRestantes = getDaysRemaining(data?.userBranch?.nextPaymentDate);
  const tienePlanAsignado = Boolean(
    data?.userBranch?.currentPlanName &&
      data.userBranch.currentPlanName !== 'SIN PLAN ACTIVO',
  );
  const planVencido =
    tienePlanAsignado && diasRestantes !== null && diasRestantes <= 0;
  const planVigente = tienePlanAsignado && !planVencido;
  const precioActualUsuario = Number(data?.userBranch?.currentPlanPrice || 0);
  const loyaltyInfo = getLoyaltyInfo(data?.userBranch?.planStartDate);

  const mostrarSeccionPlanes = !planVigente || mostrarPlanesParaCambio;

  const esPlanAnual =
    selectedPlan?.name?.toLowerCase().includes('anual') || false;
  const textoCiclo = esPlanAnual ? 'anual' : 'mensual';
  const textoCicloMayus = esPlanAnual ? 'Anual' : 'Mensual';

  const progressPercentage = calculateProgress(
    data?.userBranch?.nextPaymentDate,
    data?.userBranch?.currentPlanName,
  );

  return (
    <div className={styles.pageContainer}>
      <Navbar onLogout={handleLogout} />

      <main className={`${styles.mainContent} fg-page-enter`}>
        <h1 className={styles.pageTitle}>MEMBRESIA</h1>

        {/* =========================================================
            1. BARRA DE ESTADO CON DEGRADADO DE RUTINAS Y MANCUERNA EN LA PUNTA
           ========================================================= */}
        {data?.userBranch && (
          <div className={styles.topSection} data-tour="membresia-estado">
            <div className={styles.statusCard}>
              <div className={styles.statusHeader}>
                <div>
                  TU MEMBRESÍA VENCE EN:
                  <span className={styles.dateHighlight}>
                    {data.userBranch.nextPaymentDate}
                  </span>
                  <span
                    className={`${styles.planBadge} ${
                      planVencido ? styles.expiredBadge : ''
                    }`}
                  >
                    {planVencido
                      ? `${data.userBranch.currentPlanName} (VENCIDO)`
                      : data.userBranch.currentPlanName || 'SIN PLAN'}
                  </span>
                </div>

                {diasRestantes !== null && diasRestantes > 0 && (
                  <span className={styles.daysRemainingPill}>
                    {diasRestantes} días restantes
                  </span>
                )}
              </div>

              <div className={styles.progressBarBg}>
                <div
                  className={styles.progressBarFill}
                  style={{ width: `${progressPercentage}%` }}
                >
                  <div
                    className={styles.dumbbellProgressThumb}
                    title={`${Math.round(progressPercentage)}% de vigencia restante`}
                  >
                    <Dumbbell size={15} color="#050a18" strokeWidth={2.6} />
                  </div>
                </div>
              </div>

              {planVigente && diasRestantes !== null && diasRestantes <= 5 && (
                <p className={styles.autoNoticeText}>
                  ⏰ <strong>Aviso de Atlas:</strong> Quedan solo{' '}
                  <strong>{diasRestantes} día(s)</strong> para el vencimiento de
                  tu suscripción. Se ha enviado un recordatorio a tu correo.
                </p>
              )}

              {planVencido && (
                <p className={styles.expiredNoticeText}>
                  Tu membresía ha expirado. Puedes renovar tu plan actual o
                  seleccionar un nuevo plan disponible abajo.
                </p>
              )}
            </div>
          </div>
        )}

        {/* =========================================================
            2. TARJETA DEL PLAN ACTUAL + BOTÓN ÚNICO "GESTIONAR MEMBRESÍA"
           ========================================================= */}
        {data?.userBranch && (
          <div className={styles.currentPlanContainer}>
            <div className={styles.infoGroup}>
              <div className={styles.infoRow}>
                <p className={styles.infoLabel}>SUCURSAL ACTUAL:</p>
                <p className={styles.infoValue}>{data.userBranch.sucursal}</p>
              </div>
              <div className={styles.infoRow}>
                <p className={styles.infoLabel}>DIRECCIÓN:</p>
                <p className={styles.infoValue}>{data.userBranch.direccion}</p>
              </div>
              {tienePlanAsignado && (
                <div className={styles.infoRow}>
                  <p className={styles.infoLabel}>PRECIO ADQUIRIDO:</p>
                  <p className={styles.infoPriceValue}>
                    ${precioActualUsuario.toLocaleString('es-CL')} /{' '}
                    {data.userBranch.currentPlanName
                      ?.toLowerCase()
                      .includes('anual')
                      ? 'año'
                      : 'mes'}
                  </p>
                </div>
              )}
              {data.userBranch.lastPaymentMethod && (
                <div className={styles.infoRow}>
                  <p className={styles.infoLabel}>ÚLTIMO MEDIO DE PAGO:</p>
                  <p className={styles.infoValue}>
                    {data.userBranch.lastPaymentMethod}
                  </p>
                </div>
              )}
            </div>

            {tienePlanAsignado && (
              <div className={styles.manageDropdownWrapper}>
                <button
                  type="button"
                  className={styles.manageMainButton}
                  onClick={() => setShowManageMenu(!showManageMenu)}
                >
                  <FiSettings size={18} />
                  <span>GESTIONAR MEMBRESÍA</span>
                  <FiChevronDown
                    size={18}
                    style={{
                      transform: showManageMenu
                        ? 'rotate(180deg)'
                        : 'rotate(0deg)',
                      transition: 'transform 0.2s ease',
                    }}
                  />
                </button>
              </div>
            )}

            {/* MENÚ DESPLEGABLE CON EXPLICACIÓN DETALLADA Y CONSECUENCIAS */}
            {tienePlanAsignado && showManageMenu && (
              <div className={styles.manageMenuPanel}>
                <div className={styles.manageMenuHeader}>
                  <div>
                    <span className={styles.manageMenuKicker}>
                      CENTRO DE CONTROL DEL SOCIO
                    </span>
                    <h3>Opciones de Gestión y Consecuencias de tu Suscripción</h3>
                  </div>
                  <button
                    type="button"
                    className={styles.closeManageMenuBtn}
                    onClick={() => setShowManageMenu(false)}
                  >
                    <FiX size={18} />
                  </button>
                </div>

                <div className={styles.manageOptionsGrid}>
                  {/* OPCIÓN 1: RENOVAR */}
                  <div className={styles.manageOptionCard}>
                    <div className={styles.manageOptionTop}>
                      <span className={styles.manageIconGold}>
                        <FiClock size={18} />
                      </span>
                      <div>
                        <h4>1. Renovar mi Plan Actual</h4>
                        <span className={styles.consequenceTagPositive}>
                          Mantiene tu antigüedad de fidelidad
                        </span>
                      </div>
                    </div>
                    <p className={styles.manageOptionDesc}>
                      <strong>¿Qué significa y qué consecuencias tiene?</strong>{' '}
                      Extiende tu membresía{' '}
                      <strong>{data.userBranch.currentPlanName}</strong> por un
                      nuevo periodo mediante Transbank Webpay Plus, emitiendo tu
                      Boleta Electrónica SII (DTE 39) y conservando tus días
                      acumulados de fidelidad.
                    </p>
                    <button
                      type="button"
                      className={styles.manageActionGoldBtn}
                      onClick={handleRenew}
                    >
                      Renovar Suscripción Ahora
                    </button>
                  </div>

                  {/* OPCIÓN 2: CAMBIAR O MEJORAR PLAN */}
                  <div className={styles.manageOptionCard}>
                    <div className={styles.manageOptionTop}>
                      <span className={styles.manageIconBlue}>
                        <FiRefreshCw size={18} />
                      </span>
                      <div>
                        <h4>2. Cambiar o Mejorar de Plan</h4>
                        <span className={styles.consequenceTagInfo}>
                          Upgrade inmediato • Downgrade tras 1 año
                        </span>
                      </div>
                    </div>
                    <p className={styles.manageOptionDesc}>
                      <strong>¿Qué significa y qué consecuencias tiene?</strong>{' '}
                      Puedes subir a un plan de mayor valor (<em>Upgrade</em>) en
                      cualquier momento. Bajar a un plan de menor valor requiere
                      haber cumplido <strong>365 días de fidelidad</strong>.
                    </p>
                    <button
                      type="button"
                      className={styles.manageActionBlueBtn}
                      onClick={() => {
                        setMostrarPlanesParaCambio(!mostrarPlanesParaCambio);
                        setShowManageMenu(false);
                      }}
                    >
                      {mostrarPlanesParaCambio
                        ? 'Ocultar Catálogo de Planes'
                        : 'Ver Planes para Cambio / Upgrade'}
                    </button>
                  </div>

                  {/* OPCIÓN 3: SOLICITAR ARREGLO EN MI SEDE */}
                  <div className={styles.manageOptionCard}>
                    <div className={styles.manageOptionTop}>
                      <span className={styles.manageIconGreen}>
                        <FiMessageSquare size={18} />
                      </span>
                      <div>
                        <h4>3. Conversar un Arreglo en mi Sede</h4>
                        <span className={styles.consequenceTagPositive}>
                          Genera Ticket en Soporte sin perder tu plan
                        </span>
                      </div>
                    </div>
                    <p className={styles.manageOptionDesc}>
                      <strong>¿Qué significa y qué consecuencias tiene?</strong>{' '}
                      Si tienes un inconveniente económico, de horarios o con tu
                      sucursal, abre un ticket directo con administración para
                      acordar una solución online o presencial en recepción.
                    </p>
                    <button
                      type="button"
                      className={styles.manageActionGreenBtn}
                      onClick={() => {
                        setCancelMode('arrangement');
                        setShowCancelModal(true);
                      }}
                    >
                      Solicitar Arreglo con Soporte
                    </button>
                  </div>

                  {/* OPCIÓN 4: CANCELAR SUSCRIPCIÓN */}
                  <div className={styles.manageOptionCard}>
                    <div className={styles.manageOptionTop}>
                      <span className={styles.manageIconDanger}>
                        <FiTrash2 size={18} />
                      </span>
                      <div>
                        <h4>4. Cancelar Suscripción (Baja)</h4>
                        <span className={styles.consequenceTagDanger}>
                          Pérdida inmediata de acceso QR y antigüedad
                        </span>
                      </div>
                    </div>
                    <p className={styles.manageOptionDesc}>
                      <strong>¿Qué significa y qué consecuencias tiene?</strong>{' '}
                      Tu estado pasará a <em>SIN PLAN ACTIVO</em>, se detendrán
                      los cobros futuros y se reiniciará tu contador de
                      fidelidad. Requiere completar un breve feedback del motivo.
                    </p>
                    <button
                      type="button"
                      className={styles.manageActionDangerBtn}
                      onClick={() => {
                        setCancelMode('cancel');
                        setShowCancelModal(true);
                      }}
                    >
                      Proceder a Cancelar Suscripción
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {mostrarSeccionPlanes && (
          <section className={styles.plansSectionWrapper}>
            <div className={styles.plansHeaderRow}>
              <h2 className={styles.sectionTitle} style={{ margin: 0 }}>
                {mostrarPlanesParaCambio
                  ? 'CAMBIAR O MEJORAR MI PLAN'
                  : planVencido
                  ? 'RENUEVA O ELIGE UN PLAN DISPONIBLE'
                  : 'PLANES DISPONIBLES'}
              </h2>
              {mostrarPlanesParaCambio && (
                <button
                  type="button"
                  className={styles.closePlansBtn}
                  onClick={() => setMostrarPlanesParaCambio(false)}
                >
                  <FiX /> Cerrar catálogo de planes
                </button>
              )}
            </div>

            {tienePlanAsignado && (
              <div className={styles.loyaltyBanner}>
                <FiInfo
                  size={20}
                  style={{ flexShrink: 0, color: 'var(--fg-gold-text)' }}
                />
                <div>
                  <strong>Política de Cambio de Plan y Fidelidad:</strong>{' '}
                  Puedes mejorar tu suscripción a un{' '}
                  <strong>plan de mayor valor en cualquier momento</strong>. El
                  cambio a un <strong>plan de menor valor</strong> se habilita
                  tras cumplir <strong>1 año de fidelidad</strong>{' '}
                  {!loyaltyInfo.cumplidoUnAnio && (
                    <span>
                      (te faltan{' '}
                      <strong>{loyaltyInfo.diasFaltantesAnio} días</strong> —
                      disponible el{' '}
                      <strong>{loyaltyInfo.fechaCumpleAnio}</strong>).
                    </span>
                  )}
                </div>
              </div>
            )}

            <div className={styles.gridContainer}>
              {data?.availablePlans?.map((plan) => {
                const esPlanActual =
                  tienePlanAsignado &&
                  plan.name === data?.userBranch?.currentPlanName;
                const esPlanMasBarato =
                  tienePlanAsignado && plan.price < precioActualUsuario;
                const esPlanMasCaro =
                  tienePlanAsignado && plan.price > precioActualUsuario;
                const bloqueadoPorFidelidad =
                  esPlanMasBarato && !loyaltyInfo.cumplidoUnAnio;

                return (
                  <div
                    key={plan.id}
                    className={`${styles.card} ${
                      plan.recommended ? styles.recommended : ''
                    } ${bloqueadoPorFidelidad ? styles.cardLocked : ''}`}
                  >
                    <div>
                      {esPlanMasCaro && (
                        <div className={styles.upgradeTag}>
                          <FiTrendingUp /> MEJORA DISPONIBLE (DESDE EL PRÓXIMO
                          PERIODO)
                        </div>
                      )}
                      {bloqueadoPorFidelidad && (
                        <div className={styles.lockedTag}>
                          <FiLock /> REQUIERE 1 AÑO DE FIDELIDAD (
                          {loyaltyInfo.diasFaltantesAnio} DÍAS RESTANTES)
                        </div>
                      )}

                      <div className={styles.cardHeader}>
                        <h3 className={styles.cardTitle}>{plan.name}</h3>
                        <div className={styles.cardPrice}>
                          ${plan.price?.toLocaleString('es-CL')}
                        </div>
                      </div>
                      <ul className={styles.features}>
                        {plan.features?.map((feature, idx) => (
                          <li key={idx}>
                            <div
                              style={{
                                display: 'inline-flex',
                                marginRight: 5,
                              }}
                            >
                              •
                            </div>{' '}
                            {feature}
                          </li>
                        ))}
                      </ul>
                    </div>

                    <button
                      className={`${styles.selectButton} ${
                        bloqueadoPorFidelidad ? styles.selectButtonLocked : ''
                      }`}
                      onClick={() => handleSelectPlan(plan)}
                      disabled={bloqueadoPorFidelidad}
                    >
                      {bloqueadoPorFidelidad
                        ? 'BLOQUEADO POR FIDELIDAD (1 AÑO)'
                        : esPlanActual
                        ? 'RENOVAR ESTE PLAN'
                        : esPlanMasCaro
                        ? 'MEJORAR A ESTE PLAN'
                        : 'SELECCIONAR CON WEBPAY'}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* =========================================================
            3. PRÓXIMOS COBROS CON DEGRADADO AZUL Y NEGRO DE RUTINAS
           ========================================================= */}
        {planVigente &&
          data?.upcomingCharges &&
          data.upcomingCharges.length > 0 && (
            <section className={styles.billingSection} data-tour="membresia-cobros">
              <h2 className={styles.sectionTitle}>
                {data?.userBranch?.currentPlanName
                  ?.toLowerCase()
                  .includes('anual')
                  ? 'PRÓXIMOS COBROS ANUALES'
                  : 'PRÓXIMOS COBROS MENSUALES'}
              </h2>
              <div className={styles.upcomingGrid}>
                {data.upcomingCharges.map((charge) => {
                  const esCobroAnual = charge.planName
                    ?.toLowerCase()
                    .includes('anual');
                  return (
                    <div
                      key={charge.cycleNumber}
                      className={styles.upcomingCard}
                    >
                      <div className={styles.upcomingCardTop}>
                        <span className={styles.cycleBadge}>
                          <FiClock style={{ marginRight: 5 }} />
                          {charge.cycleNumber === 1
                            ? esCobroAnual
                              ? 'Próximo Cobro Anual'
                              : 'Próximo Cobro'
                            : esCobroAnual
                            ? `Año +${charge.cycleNumber}`
                            : `Mes +${charge.cycleNumber}`}
                        </span>
                        <span className={styles.upcomingPrice}>
                          ${Number(charge.price).toLocaleString('es-CL')}
                        </span>
                      </div>
                      <div className={styles.upcomingPlanName}>
                        <Dumbbell
                          size={16}
                          color="var(--fg-gold-text)"
                          style={{ marginRight: 7, verticalAlign: 'middle' }}
                        />
                        {charge.planName}
                      </div>
                      <div className={styles.upcomingDatesBox}>
                        <div className={styles.upcomingDateRow}>
                          <span>Fecha de Cobro:</span>
                          <strong>{charge.chargeDate}</strong>
                        </div>
                        <div className={styles.upcomingDateRow}>
                          <span>Nueva Fecha Vencimiento:</span>
                          <strong className={styles.expirationHighlight}>
                            {charge.expirationDate}
                          </strong>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

        <section className={styles.billingSection} data-tour="membresia-pagos">
          <h2 className={styles.sectionTitle}>
            HISTORIAL DE PAGOS DE MEMBRESÍAS
          </h2>
          {!data?.paymentHistory || data.paymentHistory.length === 0 ? (
            <div className={styles.emptyHistoryBox}>
              Aún no registras pagos de membresías anteriores en tu cuenta.
            </div>
          ) : (
            <div className={styles.tableContainer}>
              <table className={styles.historyTable}>
                <thead>
                  <tr>
                    <th>Fecha de Pago</th>
                    <th>Plan Adquirido</th>
                    <th>Fecha Vencimiento</th>
                    <th>Método de Pago</th>
                    <th>Precio Pagado</th>
                    <th>Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {data.paymentHistory.map((item) => (
                    <tr key={item.id}>
                      <td>{item.paymentDate}</td>
                      <td>
                        <strong className={styles.tablePlanName}>
                          {item.planName}
                        </strong>
                      </td>
                      <td>
                        <span className={styles.tableExpiration}>
                          {item.expirationDate}
                        </span>
                      </td>
                      <td>{item.paymentMethod}</td>
                      <td>
                        <strong className={styles.tablePrice}>
                          ${Number(item.price).toLocaleString('es-CL')}
                        </strong>
                      </td>
                      <td>
                        <span className={styles.paidBadge}>
                          <FiCheckCircle style={{ marginRight: 4 }} />
                          {item.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* =======================================================
           MODAL DE BAJA CON FEEDBACK Y OPCIÓN DE ARREGLO EN SEDE (TICKET SOPORTE)
           ======================================================= */}
        {showCancelModal && (
          <div
            className={styles.modalOverlay}
            onClick={() => !cancelingPlan && setShowCancelModal(false)}
          >
            <div
              className={styles.cancelFeedbackModalCard}
              onClick={(e) => e.stopPropagation()}
            >
              <div className={styles.cancelModalHeaderRow}>
                <div
                  className={styles.cancelIconCircle}
                  style={
                    cancelMode === 'arrangement'
                      ? {
                          background: 'rgba(16, 185, 129, 0.15)',
                          borderColor: 'rgba(16, 185, 129, 0.4)',
                          color: 'var(--fgt-text-34d399)',
                        }
                      : {}
                  }
                >
                  {cancelMode === 'arrangement' ? (
                    <FiMessageSquare size={28} />
                  ) : (
                    <FiAlertTriangle size={28} />
                  )}
                </div>
                <button
                  type="button"
                  className={styles.closeIcon}
                  onClick={() => setShowCancelModal(false)}
                >
                  <FiX size={18} />
                </button>
              </div>

              <h3 className={styles.cancelModalTitle}>
                {cancelMode === 'arrangement'
                  ? 'Solicitar un Arreglo con mi Sede'
                  : '¿Deseas cancelar tu suscripción o conversar un arreglo?'}
              </h3>
              <p className={styles.cancelModalText}>
                {cancelMode === 'arrangement'
                  ? `Generaremos un ticket prioritario en Soporte para tu sede (${data?.userBranch?.sucursal}) sin dar de baja tu plan ${data?.userBranch?.currentPlanName}.`
                  : `Antes de dar de baja tu plan ${data?.userBranch?.currentPlanName}, cuéntanos el motivo. Si quieres solucionarlo en tu sede (${data?.userBranch?.sucursal}), podemos abrir un ticket de arreglo con Soporte.`}
              </p>

              {/* SELECTOR DE MODO: CONVERSAR ARREGLO VS BAJA DEFINITIVA */}
              <div className={styles.cancelModeSwitch}>
                <button
                  type="button"
                  className={`${styles.cancelModeTab} ${
                    cancelMode === 'arrangement'
                      ? styles.cancelModeTabActiveGreen
                      : ''
                  }`}
                  onClick={() => setCancelMode('arrangement')}
                >
                  🤝 Quiero conversar un arreglo en mi sede (Ticket Soporte)
                </button>
                <button
                  type="button"
                  className={`${styles.cancelModeTab} ${
                    cancelMode === 'cancel'
                      ? styles.cancelModeTabActiveRed
                      : ''
                  }`}
                  onClick={() => setCancelMode('cancel')}
                >
                  🗑️ Quiero darme de baja definitivamente
                </button>
              </div>

              <div className={styles.feedbackFormBox}>
                <label className={styles.feedbackLabel}>
                  1. Selecciona el motivo principal:
                </label>
                <select
                  className={styles.feedbackSelect}
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                >
                  {CANCEL_REASONS.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>

                <label className={styles.feedbackLabel} style={{ marginTop: 12 }}>
                  {cancelMode === 'arrangement'
                    ? '2. Cuéntanos qué arreglo o apoyo necesitas de tu sede:'
                    : '2. Tu feedback es obligatorio para mejorar nuestra sede:'}
                </label>
                <textarea
                  rows={3}
                  className={styles.feedbackTextarea}
                  placeholder={
                    cancelMode === 'arrangement'
                      ? 'Ej: Necesito ajustar mi fecha de pago o revisar una situación en recepción de mi sede...'
                      : 'Cuéntanos brevemente por qué te das de baja o qué podríamos mejorar en tu sede...'
                  }
                  value={cancelFeedbackText}
                  onChange={(e) => setCancelFeedbackText(e.target.value)}
                />
              </div>

              <div className={styles.cancelModalActions}>
                <button
                  type="button"
                  className={styles.keepPlanBtn}
                  onClick={() => setShowCancelModal(false)}
                  disabled={cancelingPlan}
                >
                  VOLVER ATRÁS
                </button>

                {cancelMode === 'arrangement' ? (
                  <button
                    type="button"
                    className={styles.arrangementSubmitBtn}
                    onClick={handleSubmitBranchArrangement}
                    disabled={cancelingPlan}
                  >
                    {cancelingPlan
                      ? 'CREANDO TICKET...'
                      : 'ENVIAR TICKET DE ARREGLO A SOPORTE'}
                  </button>
                ) : (
                  <button
                    type="button"
                    className={styles.confirmCancelBtn}
                    onClick={handleCancelSubscription}
                    disabled={cancelingPlan}
                  >
                    {cancelingPlan
                      ? 'PROCESANDO BAJA...'
                      : 'ENVIAR FEEDBACK Y CANCELAR PLAN'}
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* =======================================================
           MODAL DE PAGO OFICIAL TRANSBANK WEBPAY PLUS + TARJETAS DE PRUEBA
           ======================================================= */}
        {showPaymentModal && selectedPlan && (
          <div
            className={styles.modalOverlay}
            onClick={() => !loadingPay && setShowPaymentModal(false)}
          >
            <div
              className={styles.modalWindow}
              onClick={(e) => e.stopPropagation()}
            >
              <div className={styles.modalHeader}>
                <div className={styles.modalHeaderTitleGroup}>
                  <span className={styles.stepPill}>WEBPAY PLUS REST</span>
                  <h2>
                    PASARELA DE PAGO TRANSBANK ({textoCicloMayus.toUpperCase()})
                  </h2>
                </div>
                <button
                  type="button"
                  className={styles.closeIcon}
                  disabled={loadingPay}
                  onClick={() => setShowPaymentModal(false)}
                >
                  <FiX size={20} />
                </button>
              </div>

              <div className={styles.modalBody}>
                <div className={styles.formSection}>
                  <div className={styles.secureLabel}>
                    <FiShield
                      size={18}
                      style={{ color: 'var(--fgt-text-34d399)', flexShrink: 0 }}
                    />
                    <span>
                      Conexión oficial con <strong>Transbank Webpay Plus</strong>{' '}
                      • Emisión automática de{' '}
                      <strong>Boleta Electrónica SII (DTE 39)</strong> y Voucher
                      PDF
                    </span>
                  </div>

                  <div className={styles.transbankHeroBox}>
                    <div className={styles.transbankBrandHeader}>
                      <div>
                        <span className={styles.tbkBadge}>
                          TRANSBANK OFICIAL CHILE
                        </span>
                        <h3 className={styles.tbkTitle}>Webpay Plus</h3>
                      </div>
                      <div className={styles.tbkCardsPills}>
                        <span>Redcompra</span>
                        <span>Visa</span>
                        <span>Mastercard</span>
                        <span>Prepago</span>
                      </div>
                    </div>

                    <div className={styles.tbkStepsList}>
                      <div className={styles.tbkStepItem}>
                        <span className={styles.tbkStepNum}>1</span>
                        <div>
                          <strong>Redirección Segura al Portal Webpay</strong>
                          <small>
                            Serás derivado al formulario bancario certificado de
                            Transbank.
                          </small>
                        </div>
                      </div>
                      <div className={styles.tbkStepItem}>
                        <span className={styles.tbkStepNum}>2</span>
                        <div>
                          <strong>Elige Débito, Crédito o Prepago</strong>
                          <small>
                            Paga al contado o en cuotas con cualquier banco
                            nacional.
                          </small>
                        </div>
                      </div>
                      <div className={styles.tbkStepItem}>
                        <span className={styles.tbkStepNum}>3</span>
                        <div>
                          <strong>
                            Activación Inmediata + Boleta SII y Voucher PDF
                          </strong>
                          <small>
                            Al retornar, tu plan queda activo al instante y
                            recibes tu Boleta Electrónica SII adjunta por correo.
                          </small>
                        </div>
                      </div>
                    </div>
                  </div>

                  {isUpgrading && (
                    <div className={styles.upgradeNoticeModal}>
                      <strong>Aviso de Mejora de Plan (Upgrade):</strong> El
                      nuevo monto {textoCiclo} de{' '}
                      <strong>
                        ${selectedPlan.price?.toLocaleString('es-CL')}
                      </strong>{' '}
                      quedará activo de inmediato y se proyectará en tus
                      próximos ciclos.
                    </div>
                  )}

                  <div className={styles.tbkSandboxHelper}>
                    <div className={styles.tbkSandboxTitle}>
                      <FiCreditCard size={15} color="var(--fg-gold-text)" />
                      <span>
                        Tarjetas Oficiales de Prueba Transbank (Integración)
                      </span>
                    </div>

                    <div className={styles.tbkSandboxGrid}>
                      <div className={styles.tbkSandboxCard}>
                        <div>
                          <small>VISA CRÉDITO APROBADA</small>
                          <strong>4051 8856 0044 6623</strong>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            handleCopyTestCard(
                              '4051885600446623',
                              'Tarjeta Visa Crédito',
                            )
                          }
                          className={styles.copyCardBtn}
                        >
                          <FiCopy size={13} /> Copiar Crédito
                        </button>
                      </div>

                      <div className={styles.tbkSandboxCard}>
                        <div>
                          <small>REDCOMPRA DÉBITO APROBADA</small>
                          <strong>4051 8842 3993 7763</strong>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            handleCopyTestCard(
                              '4051884239937763',
                              'Tarjeta Redcompra Débito',
                            )
                          }
                          className={styles.copyCardBtn}
                        >
                          <FiCopy size={13} /> Copiar Débito
                        </button>
                      </div>

                      <div className={styles.tbkSandboxMeta}>
                        <span>
                          Fecha: <strong>12/28</strong>
                        </span>
                        <span>
                          CVV: <strong>123</strong>
                        </span>
                        <span>
                          RUT Banco: <strong>11111111-1</strong>
                        </span>
                        <span>
                          Clave Banco: <strong>123</strong>
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className={styles.buttonsRow}>
                    <button
                      type="button"
                      disabled={loadingPay}
                      onClick={() => setShowPaymentModal(false)}
                      className={styles.btnBack}
                    >
                      CANCELAR
                    </button>
                    <button
                      type="button"
                      disabled={loadingPay}
                      onClick={handleStartWebpayPayment}
                      className={styles.btnPay}
                    >
                      <FiExternalLink size={17} />
                      <span>
                        {loadingPay
                          ? 'CONECTANDO CON WEBPAY...'
                          : `IR A PAGAR $${selectedPlan.price?.toLocaleString(
                              'es-CL',
                            )} EN WEBPAY`}
                      </span>
                    </button>
                  </div>
                </div>

                <div className={styles.summarySection}>
                  <div className={styles.summaryCardBox}>
                    <div className={styles.summaryTitle}>
                      <FiZap style={{ color: 'var(--fg-gold-text)' }} /> RESUMEN DE
                      SUSCRIPCIÓN
                    </div>

                    <div className={styles.summaryPlanBanner}>
                      <span className={styles.summaryPlanBadge}>
                        {textoCicloMayus}
                      </span>
                      <h4>{selectedPlan.name}</h4>
                      <p>Sede: {data?.userBranch?.sucursal || 'FrameGym'}</p>
                    </div>

                    <div className={styles.summaryRow}>
                      <span>
                        {isUpgrading
                          ? 'Modalidad: Mejora de Plan'
                          : isRenewing
                          ? `Modalidad: Renovación (${textoCiclo})`
                          : `Suscripción (${textoCicloMayus})`}
                      </span>
                      <strong>
                        ${selectedPlan.price?.toLocaleString('es-CL')}
                      </strong>
                    </div>

                    <div className={styles.summaryRow}>
                      <span>Pasarela Bancaria</span>
                      <strong style={{ color: 'var(--fgt-text-38bdf8)' }}>
                        Webpay Plus REST
                      </strong>
                    </div>

                    <div className={styles.summaryRow}>
                      <span>Documento Tributario</span>
                      <strong style={{ color: 'var(--fg-gold-text)' }}>
                        Boleta SII (DTE 39)
                      </strong>
                    </div>

                    <div className={styles.summaryRow}>
                      <span>Activación inmediata</span>
                      <strong style={{ color: 'var(--fgt-text-34d399)' }}>GRATIS</strong>
                    </div>

                    {selectedPlan.features &&
                      selectedPlan.features.length > 0 && (
                        <div className={styles.summaryPerksBox}>
                          <span className={styles.summaryPerksTitle}>
                            INCLUYE EN TU PLAN:
                          </span>
                          <ul>
                            {selectedPlan.features
                              .slice(0, 4)
                              .map((feat, i) => (
                                <li key={i}>
                                  <FiCheckCircle
                                    size={13}
                                    style={{
                                      color: 'var(--fg-gold-text)',
                                      flexShrink: 0,
                                    }}
                                  />
                                  <span>{feat}</span>
                                </li>
                              ))}
                          </ul>
                        </div>
                      )}

                    <div className={styles.divider}></div>

                    <div className={styles.totalRow}>
                      <span className={styles.totalText}>Total a Pagar</span>
                      <span className={styles.totalAmount}>
                        ${selectedPlan.price?.toLocaleString('es-CL')}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* COMPROBANTE DE TRANSACCIÓN APROBADA POR TRANSBANK WEBPAY + BOLETA SII */}
        {webpayReceipt && (
          <div
            className={styles.modalOverlay}
            onClick={() => setWebpayReceipt(null)}
          >
            <div
              className={styles.cancelModalCard}
              onClick={(e) => e.stopPropagation()}
            >
              <div
                className={styles.cancelIconCircle}
                style={{
                  background: 'rgba(16, 185, 129, 0.16)',
                  color: 'var(--fgt-text-34d399)',
                  borderColor: 'rgba(16, 185, 129, 0.4)',
                }}
              >
                <FiCheckCircle size={34} />
              </div>
              <h3 className={styles.cancelModalTitle}>
                ¡Pago Aprobado en Webpay Plus!
              </h3>
              <p className={styles.cancelModalText}>
                Tu membresía <strong>{webpayReceipt.planName}</strong> ya está
                activa. Enviamos tu{' '}
                <strong>
                  Boleta Electrónica SII PDF
                  {webpayReceipt.folio
                    ? ` (Folio Nº ${webpayReceipt.folio})`
                    : ''}
                </strong>{' '}
                y Voucher Transbank a tu correo.
              </p>

              <div className={styles.tbkReceiptDetails}>
                {webpayReceipt.folio && (
                  <div>
                    <span>Folio Boleta SII (DTE 39):</span>
                    <strong style={{ color: 'var(--fg-gold-text)' }}>
                      Nº {webpayReceipt.folio}
                    </strong>
                  </div>
                )}
                {webpayReceipt.siiTrackId && (
                  <div>
                    <span>Track ID SII:</span>
                    <strong>{webpayReceipt.siiTrackId}</strong>
                  </div>
                )}
                <div>
                  <span>Orden de Compra TBK:</span>
                  <strong>{webpayReceipt.buyOrder}</strong>
                </div>
                <div>
                  <span>Código Autorización:</span>
                  <strong style={{ color: 'var(--fgt-text-34d399)' }}>
                    {webpayReceipt.authorizationCode}
                  </strong>
                </div>
                <div>
                  <span>Medio de Pago:</span>
                  <strong>
                    {webpayReceipt.paymentType} •••• {webpayReceipt.cardLast4}
                  </strong>
                </div>
                {webpayReceipt.montoNeto ? (
                  <div>
                    <span>Neto / IVA (19%):</span>
                    <strong>
                      ${webpayReceipt.montoNeto.toLocaleString('es-CL')} / $
                      {(webpayReceipt.montoIva || 0).toLocaleString('es-CL')}
                    </strong>
                  </div>
                ) : null}
                <div>
                  <span>Monto Total Pagado:</span>
                  <strong style={{ color: 'var(--fg-gold-text)' }}>
                    ${webpayReceipt.amount.toLocaleString('es-CL')}
                  </strong>
                </div>
              </div>

              <button
                type="button"
                className={styles.btnPay}
                style={{ width: '100%', marginTop: '1rem' }}
                onClick={() => setWebpayReceipt(null)}
              >
                ENTENDIDO
              </button>
            </div>
          </div>
        )}

        {toast.show && (
          <Toast
            message={toast.message}
            type={toast.type}
            onClose={() => setToast({ ...toast, show: false })}
          />
        )}
      </main>

      {/* AGENTE ATLAS DE MEMBRESÍAS */}
      {userUid && (
        <AtlasMembresiaChat
          uid={userUid}
          userName={userName}
          userEmail={userEmail}
          currentPlanName={
            data?.userBranch?.currentPlanName || 'SIN PLAN ACTIVO'
          }
          currentBranchName={data?.userBranch?.sucursal || 'Sucursal FrameGym'}
          autoStartBranchChange={abrirCambioSede && !!data?.userBranch}
          daysRemaining={diasRestantes}
          shape="hexagon"
          onTriggerRenew={handleRenew}
          onTriggerChangePlan={() => setMostrarPlanesParaCambio(true)}
          onTriggerArrangementModal={() => {
            setCancelMode('arrangement');
            setShowCancelModal(true);
          }}
          onTicketCreated={() =>
            showToast(
              'Tu solicitud quedó registrada en la bandeja de Soporte de Membresías.',
              'success',
            )
          }
        />
      )}

      <Footer />
    </div>
  );
}