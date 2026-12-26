'use client';

import { API_BASE_URL } from '@/lib/api-config';
import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import NavbarAdmin from '../../components/NavbarAdmin';
import { FiMapPin as AdmTitleIcon } from 'react-icons/fi';
import { SkeletonRows } from '@/app/admin/_components/AdminSkeleton';
import PickupQrScanner from '../../components/PickupQrScanner';
import Toast from '../../components/toast/Toast';
import styles from '../tienda/Tienda.module.css';
import {
  FiMapPin,
  FiCheckCircle,
  FiSearch,
  FiUser,
  FiPackage,
} from 'react-icons/fi';
import { apiFetch } from '@/lib/api-fetch';

const API_URL = `${API_BASE_URL}/tienda`;

const formatPriceCLP = (value: number | string) => {
  const num = Number(value || 0);
  return new Intl.NumberFormat('es-CL', {
    style: 'currency',
    currency: 'CLP',
    minimumFractionDigits: 0,
  }).format(num);
};

export default function AdminPuntoRetiroPage() {
  const router = useRouter();
  const [pickupOrders, setPickupOrders] = useState<any[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(true);
  const [manualCode, setManualCode] = useState('');
  const [verifiedOrder, setVerifiedOrder] = useState<any | null>(null);
  const [loadingVerify, setLoadingVerify] = useState(false);
  const [completingPickup, setCompletingPickup] = useState(false);

  const [toast, setToast] = useState<{
    show: boolean;
    message: string;
    type: 'success' | 'error';
  }>({
    show: false,
    message: '',
    type: 'success',
  });

  const showToast = (message: string, type: 'success' | 'error') => {
    setToast({ show: true, message, type });
  };

  const fetchPickupOrders = async () => {
    try {
      const res = await apiFetch(`${API_URL}/orders`);
      if (res.ok) {
        const all = await res.json();
        if (Array.isArray(all)) {
          setPickupOrders(all.filter((o) => o.deliveryMethod === 'pickup'));
        }
      }
    } catch (e) {
      console.error('Error cargando órdenes de retiro:', e);
    } finally {
      setOrdersLoading(false);
    }
  };

  useEffect(() => {
    fetchPickupOrders();
  }, []);

  const handleVerifyCode = async (e?: React.FormEvent, customCode?: string) => {
    if (e) e.preventDefault();
    const codeToCheck = (customCode ?? manualCode).trim();
    if (!codeToCheck) return;

    setLoadingVerify(true);
    try {
      const res = await apiFetch(`${API_URL}/orders/verify-qr`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: codeToCheck }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || 'Código QR no encontrado');
      }

      setVerifiedOrder(data);
      showToast(
        `Pedido #${data.invoiceFolio} verificado. Titular: ${data.customerName}`,
        'success',
      );
    } catch (err: any) {
      setVerifiedOrder(null);
      showToast(err.message || 'Código no válido', 'error');
    } finally {
      setLoadingVerify(false);
    }
  };

  const handleCompletePickup = async (orderId: string) => {
    setCompletingPickup(true);
    try {
      const res = await apiFetch(`${API_URL}/orders/${orderId}/pickup`, {
        method: 'PATCH',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Error al confirmar entrega');

      showToast(data.message, 'success');
      setVerifiedOrder((prev: any) =>
        prev ? { ...prev, pickupStatus: 'retirado' } : null,
      );
      await fetchPickupOrders();
    } catch (err: any) {
      showToast(err.message || 'No se pudo completar el retiro', 'error');
    } finally {
      setCompletingPickup(false);
    }
  };

  return (
    <div className={styles.adminLayout}>
      <NavbarAdmin onLogout={() => router.push('/login')} />

      <div className={styles.mainViewport}>
        <header className={styles.topHeader}>
          <div className="adm-title-row">
            <span className="adm-title-icon" aria-hidden="true">
              <AdmTitleIcon size={22} />
            </span>
            <div className={styles.greetingBlock}>
              <span className={styles.greetingSub}>
                Tienda y Logística › Recepción de Sucursal
              </span>
              <h1 className={styles.greetingTitle}>
                Punto de Retiro — Validación QR y Entrega a Clientes
              </h1>
            </div>
          </div>
        </header>

        <main className={`${styles.dashboardContent} fg-page-enter`}>
          <div className={styles.ordersSplitGrid}>
            {/* PANEL IZQUIERDO: ESCÁNER DE CÁMARA + VALIDADOR DE CÓDIGO Y TARJETA DE PROPIETARIO */}
            <div className={styles.formPanel}>
              <h2 className={styles.formTitle}>
                Verificar Código QR o Folio de Retiro
              </h2>

              <form
                onSubmit={(e) => handleVerifyCode(e)}
                className={styles.customTagRow}
                style={{ marginBottom: '20px' }}
              >
                <input
                  type="text"
                  className={styles.inputField}
                  placeholder="Ej. FG-PICKUP-UYASNQ-202701 o Folio 202701"
                  value={manualCode}
                  onChange={(e) => setManualCode(e.target.value)}
                />
                <button
                  type="submit"
                  disabled={loadingVerify}
                  className={styles.addTagBtn}
                >
                  <FiSearch size={15} />
                  <span>{loadingVerify ? 'Validando...' : 'Validar QR'}</span>
                </button>
              </form>

              {verifiedOrder && (
                <div className={styles.verifiedPickupCard}>
                  <div className={styles.verifiedPickupHeader}>
                    <span>
                      FOLIO Nº {verifiedOrder.invoiceFolio} • CÓDIGO:{' '}
                      {verifiedOrder.pickupCode}
                    </span>
                    <span
                      className={
                        verifiedOrder.pickupStatus === 'retirado'
                          ? styles.badgeGreen
                          : styles.badgeAmber
                      }
                    >
                      {verifiedOrder.pickupStatus === 'retirado'
                        ? '✓ RETIRO COMPLETADO'
                        : 'PENDIENTE DE RETIRO'}
                    </span>
                  </div>

                  <h3 className={styles.verifiedClientTitle}>
                    <FiUser size={18} color="var(--fg-gold-text)" /> Cliente:{' '}
                    {verifiedOrder.customerName}{' '}
                    {verifiedOrder.customerRut
                      ? `(${verifiedOrder.customerRut})`
                      : ''}
                  </h3>

                  <p className={styles.verifiedBranchLine}>
                    <FiMapPin size={14} /> Punto de Retiro Asignado:{' '}
                    <strong>
                      {verifiedOrder.pickupBranch?.Nombre || 'FrameGym'} (
                      {verifiedOrder.pickupBranch?.Comuna || ''})
                    </strong>
                  </p>

                  <div className={styles.itemsList}>
                    <small style={{ color: 'var(--fg-text-muted)', fontWeight: 700 }}>
                      PRODUCTOS A ENTREGAR:
                    </small>
                    {(verifiedOrder.items || []).map((it: any, idx: number) => (
                      <div key={idx} className={styles.itemRow}>
                        <span>
                          <strong>{it.quantity}x</strong> {it.name}
                        </span>
                        <strong>{formatPriceCLP(it.lineTotal || it.price)}</strong>
                      </div>
                    ))}
                  </div>

                  <div className={styles.verifiedFooterRow}>
                    <div>
                      <span style={{ fontSize: '0.78rem', color: 'var(--fg-text-muted)' }}>
                        Total Pagado:
                      </span>
                      <strong
                        style={{
                          display: 'block',
                          fontSize: '1.35rem',
                          color: 'var(--fg-gold-text)',
                        }}
                      >
                        {formatPriceCLP(verifiedOrder.totalAmount)}
                      </strong>
                    </div>

                    {verifiedOrder.pickupStatus !== 'retirado' && (
                      <button
                        type="button"
                        disabled={completingPickup}
                        onClick={() => handleCompletePickup(verifiedOrder.id)}
                        className={styles.confirmPickupGreenBtn}
                      >
                        <FiCheckCircle size={17} />
                        <span>
                          {completingPickup
                            ? 'Confirmando y enviando correo...'
                            : 'Confirmar Entrega de Productos'}
                        </span>
                      </button>
                    )}
                  </div>
                </div>
              )}

              <div style={{ marginTop: '24px' }}>
                <h3
                  style={{
                    fontSize: '0.95rem',
                    color: 'var(--fg-text-soft)',
                    marginBottom: '12px',
                  }}
                >
                  Escáner QR Integrado con Cámara
                </h3>
                <PickupQrScanner />
              </div>
            </div>

            {/* PANEL DERECHO: LISTA RÁPIDA DE PEDIDOS CON PUNTO DE RETIRO */}
            <aside className={styles.ordersPanel}>
              <h2 className={styles.formTitle}>
                Pedidos con Punto de Retiro ({pickupOrders.length})
              </h2>

              <div className={styles.ordersListContainer}>
                {ordersLoading && <SkeletonRows rows={4} />}
                {pickupOrders.map((order) => (
                  <div
                    key={order.id}
                    onClick={() => {
                      setManualCode(order.pickupCode || order.invoiceFolio);
                      setVerifiedOrder(order);
                    }}
                    className={styles.orderCard}
                    style={{ cursor: 'pointer' }}
                  >
                    <div className={styles.orderInfo}>
                      <span className={styles.orderId}>
                        #{order.invoiceFolio}
                      </span>
                      <span
                        className={
                          order.pickupStatus === 'retirado'
                            ? styles.badgeGreen
                            : styles.badgeAmber
                        }
                      >
                        {order.pickupStatus === 'retirado'
                          ? 'Entregado'
                          : 'Por Retirar'}
                      </span>
                    </div>
                    <p
                      style={{
                        margin: '4px 0',
                        fontSize: '0.85rem',
                        fontWeight: 700,
                        color: 'var(--fg-text)',
                      }}
                    >
                      {order.customerName}{' '}
                      {order.customerRut ? `(${order.customerRut})` : ''}
                    </p>
                    <span
                      style={{
                        display: 'block',
                        fontSize: '0.75rem',
                        color: 'var(--fgt-text-60a5fa)',
                        marginBottom: '6px',
                      }}
                    >
                      <FiPackage size={12} />{' '}
                      {order.pickupBranch?.Nombre || 'Sucursal FrameGym'}
                    </span>
                    <div className={styles.orderMeta}>
                      <span>{order.pickupCode}</span>
                      <strong>{formatPriceCLP(order.totalAmount)}</strong>
                    </div>
                  </div>
                ))}
              </div>
            </aside>
          </div>

          {toast.show && (
            <Toast
              message={toast.message}
              type={toast.type}
              onClose={() => setToast({ ...toast, show: false })}
            />
          )}
        </main>
      </div>
    </div>
  );
}