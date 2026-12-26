'use client';

import { API_BASE_URL } from '@/lib/api-config';
import React, { useEffect, useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import NavbarAdmin from '../../components/NavbarAdmin';
import { FiTruck as AdmTitleIcon } from 'react-icons/fi';
import AdminSkeleton from '@/app/admin/_components/AdminSkeleton';
import Toast from '../../components/toast/Toast';
import styles from '../tienda/Tienda.module.css';
import {
  FiTruck,
  FiPackage,
  FiSearch,
  FiClock,
  FiCheckCircle,
  FiMapPin,
  FiMail,
  FiUser,
  FiPhone,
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

export default function AdminPedidosPage() {
  const router = useRouter();
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterType, setFilterType] = useState<'ALL' | 'delivery' | 'pickup'>(
    'ALL',
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedOrder, setSelectedOrder] = useState<any | null>(null);
  const [updatingStatus, setUpdatingStatus] = useState(false);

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

  const fetchOrders = async () => {
    try {
      const res = await apiFetch(`${API_URL}/orders`);
      if (res.ok) {
        const data = await res.json();
        setOrders(Array.isArray(data) ? data : []);
      }
    } catch (e) {
      console.error('Error cargando historial de pedidos:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOrders();
  }, []);

  const handleUpdateShippingStatus = async (
    orderId: string,
    newStatus: 'en_preparacion' | 'enviado_blueexpress',
  ) => {
    setUpdatingStatus(true);
    try {
      const res = await apiFetch(`${API_URL}/orders/${orderId}/shipping-status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ shippingStatus: newStatus }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || 'No se pudo actualizar el pedido');
      }

      showToast(data.message, 'success');
      await fetchOrders();
      setSelectedOrder((prev: any) =>
        prev ? { ...prev, shippingStatus: newStatus } : null,
      );
    } catch (err: any) {
      showToast(err.message || 'Error actualizando estado', 'error');
    } finally {
      setUpdatingStatus(false);
    }
  };

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      if (filterType !== 'ALL' && o.deliveryMethod !== filterType) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const folioMatch = String(o.invoiceFolio || '')
          .toLowerCase()
          .includes(q);
        const nameMatch = String(o.customerName || '')
          .toLowerCase()
          .includes(q);
        const emailMatch = String(o.customerEmail || '')
          .toLowerCase()
          .includes(q);
        if (!folioMatch && !nameMatch && !emailMatch) return false;
      }
      return true;
    });
  }, [orders, filterType, searchQuery]);

  if (loading) {
    return (
      <AdminSkeleton
        label="Cargando pedidos"
        sub="Tienda y Logística › Historial de Ventas"
        title="Gestión de Pedidos y Preparación de Envíos"
        icon={AdmTitleIcon}
        layout="split"
      />
    );
  }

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
                Tienda y Logística › Historial de Ventas y Despacho BlueExpress
              </span>
              <h1 className={styles.greetingTitle}>
                Gestión de Pedidos y Preparación de Envíos
              </h1>
            </div>
          </div>
        </header>

        <main className={`${styles.dashboardContent} fg-page-enter`}>
          <div className={styles.inventoryFiltersBox}>
            <div className={styles.adminSearchBox}>
              <FiSearch className={styles.adminSearchIcon} />
              <input
                type="text"
                placeholder="Buscar por Folio (#823179), nombre del cliente o correo..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className={styles.adminSearchInput}
              />
            </div>

            <div className={styles.categoryPillsBar}>
              <button
                type="button"
                onClick={() => setFilterType('ALL')}
                className={`${styles.categoryPill} ${
                  filterType === 'ALL' ? styles.categoryPillActive : ''
                }`}
              >
                Todos los Pedidos ({orders.length})
              </button>
              <button
                type="button"
                onClick={() => setFilterType('delivery')}
                className={`${styles.categoryPill} ${
                  filterType === 'delivery' ? styles.categoryPillActive : ''
                }`}
              >
                <FiTruck size={14} /> Despacho a Domicilio / BlueExpress (
                {orders.filter((o) => o.deliveryMethod === 'delivery').length})
              </button>
              <button
                type="button"
                onClick={() => setFilterType('pickup')}
                className={`${styles.categoryPill} ${
                  filterType === 'pickup' ? styles.categoryPillActive : ''
                }`}
              >
                <FiPackage size={14} /> Punto de Retiro en Sucursal (
                {orders.filter((o) => o.deliveryMethod === 'pickup').length})
              </button>
            </div>
          </div>

          <div className={styles.ordersSplitGrid}>
            {/* LISTA ESTILO ACTIVIDAD RECIENTE DE DASHBOARD ADMIN */}
            <div className={styles.formPanel}>
              <h2 className={styles.formTitle}>
                Historial de Pedidos ({filteredOrders.length})
              </h2>

              <div className={styles.activityFeedList}>
                {filteredOrders.map((order) => {
                  const isPickup = order.deliveryMethod === 'pickup';
                  const name =
                    order.customerName ||
                    order.customerEmail ||
                    'Cliente FrameGym';
                  const initials = name
                    .split(' ')
                    .map((w: string) => w[0])
                    .join('')
                    .slice(0, 2)
                    .toUpperCase();

                  const shipStatus = order.shippingStatus;
                  const pickupStatus = order.pickupStatus;

                  return (
                    <div
                      key={order.id}
                      onClick={() => setSelectedOrder(order)}
                      className={`${styles.activityOrderRow} ${
                        selectedOrder?.id === order.id
                          ? styles.activityOrderRowActive
                          : ''
                      }`}
                    >
                      <div className={styles.activityOrderLeft}>
                        <div
                          className={styles.activityOrderAvatar}
                          style={{
                            backgroundColor: isPickup
                              ? 'rgba(139, 149, 166, 0.16)'
                              : 'rgba(245, 185, 33, 0.16)',
                            color: isPickup ? 'var(--fgt-text-60a5fa)' : 'var(--fg-gold-text)',
                          }}
                        >
                          {initials}
                        </div>

                        <div className={styles.activityOrderText}>
                          <strong>{name}</strong>
                          <span>
                            Pedido #{order.invoiceFolio || order.id.slice(0, 6)}{' '}
                            ({isPickup ? 'Punto de Retiro en Sucursal' : 'Despacho a Domicilio'})
                          </span>
                        </div>
                      </div>

                      <div className={styles.activityOrderRight}>
                        <strong className={styles.orderAmountGold}>
                          {formatPriceCLP(order.totalAmount)}
                        </strong>
                        {isPickup ? (
                          <span
                            className={
                              pickupStatus === 'retirado'
                                ? styles.badgeGreen
                                : styles.badgeBlue
                            }
                          >
                            {pickupStatus === 'retirado'
                              ? '✓ Retirado en Sede'
                              : 'QR Pendiente Retiro'}
                          </span>
                        ) : (
                          <span
                            className={
                              shipStatus === 'enviado_blueexpress'
                                ? styles.badgeGreen
                                : shipStatus === 'en_preparacion'
                                ? styles.badgeAmber
                                : styles.badgeMuted
                            }
                          >
                            {shipStatus === 'enviado_blueexpress'
                              ? '🚚 En BlueExpress'
                              : shipStatus === 'en_preparacion'
                              ? '📦 En Preparación'
                              : '⏳ Pendiente Preparar'}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}

                {!loading && filteredOrders.length === 0 && (
                  <p style={{ textAlign: 'center', color: 'var(--fg-text-dim)', padding: '24px' }}>
                    No se encontraron pedidos.
                  </p>
                )}
              </div>
            </div>

            {/* PANEL LATERAL DE GESTIÓN DE PREPARACIÓN Y BLUEEXPRESS */}
            <aside className={styles.ordersPanel}>
              {selectedOrder ? (
                <div className={styles.orderDetailBox}>
                  <div className={styles.orderDetailHeader}>
                    <span className={styles.orderId}>
                      FOLIO #{selectedOrder.invoiceFolio || selectedOrder.id.slice(0, 6)}
                    </span>
                    <span style={{ fontSize: '0.78rem', color: 'var(--fg-text-muted)' }}>
                      {new Date(selectedOrder.createdAt).toLocaleString('es-CL')}
                    </span>
                  </div>

                  <h3 style={{ margin: '10px 0 4px 0', color: 'var(--fg-text)' }}>
                    {selectedOrder.customerName || 'Cliente FrameGym'}
                  </h3>

                  <div className={styles.customerMetaStack}>
                    <span>
                      <FiMail size={13} /> {selectedOrder.customerEmail}
                    </span>
                    {selectedOrder.customerRut && (
                      <span>
                        <FiUser size={13} /> RUT: {selectedOrder.customerRut}
                      </span>
                    )}
                    {selectedOrder.customerPhone && (
                      <span>
                        <FiPhone size={13} /> {selectedOrder.customerPhone}
                      </span>
                    )}
                  </div>

                  <div className={styles.itemsList}>
                    <h4 style={{ fontSize: '0.8rem', color: 'var(--fg-text-muted)', textTransform: 'uppercase' }}>
                      Productos de la Orden
                    </h4>
                    {(selectedOrder.items || []).map((it: any, i: number) => (
                      <div key={i} className={styles.itemRow}>
                        <span>
                          <strong>{it.quantity}x</strong> {it.name}
                        </span>
                        <strong>{formatPriceCLP(it.lineTotal || it.price)}</strong>
                      </div>
                    ))}
                    <div className={styles.modalTotal}>
                      <span>Total Pagado</span>
                      <span style={{ color: 'var(--fg-gold-text)' }}>
                        {formatPriceCLP(selectedOrder.totalAmount)}
                      </span>
                    </div>
                  </div>

                  {/* LOGÍSTICA EXCLUSIVA PARA PEDIDOS SIN QR (DESPACHO A DOMICILIO) */}
                  {selectedOrder.deliveryMethod === 'delivery' ? (
                    <div className={styles.logisticsActionCard}>
                      <h4>
                        <FiTruck size={15} color="var(--fg-gold-text)" /> Gestión de Envío a
                        Domicilio (BlueExpress)
                      </h4>
                      <p className={styles.addressBoxText}>
                        <FiMapPin size={13} /> Destino:{' '}
                        <strong>
                          {selectedOrder.shippingAddress?.address},{' '}
                          {selectedOrder.shippingAddress?.comuna} (
                          {selectedOrder.shippingAddress?.region})
                        </strong>
                      </p>

                      <div className={styles.logisticsButtonsStack}>
                        <button
                          type="button"
                          disabled={
                            updatingStatus ||
                            selectedOrder.shippingStatus === 'en_preparacion' ||
                            selectedOrder.shippingStatus ===
                              'enviado_blueexpress'
                          }
                          onClick={() =>
                            handleUpdateShippingStatus(
                              selectedOrder.id,
                              'en_preparacion',
                            )
                          }
                          className={styles.prepStartBtn}
                        >
                          <FiClock size={15} />
                          <span>
                            {selectedOrder.shippingStatus ===
                              'en_preparacion' ||
                            selectedOrder.shippingStatus ===
                              'enviado_blueexpress'
                              ? '✓ 1. Preparación Iniciada (Correo enviado)'
                              : '1. Marcar Inicio de Preparación (Enviar Correo)'}
                          </span>
                        </button>

                        <button
                          type="button"
                          disabled={
                            updatingStatus ||
                            selectedOrder.shippingStatus ===
                              'enviado_blueexpress'
                          }
                          onClick={() =>
                            handleUpdateShippingStatus(
                              selectedOrder.id,
                              'enviado_blueexpress',
                            )
                          }
                          className={styles.blueExpressBtn}
                        >
                          <FiCheckCircle size={15} />
                          <span>
                            {selectedOrder.shippingStatus ===
                            'enviado_blueexpress'
                              ? '✓ 2. Orden Lista y Derivada a BlueExpress'
                              : '2. Marcar Orden Lista • Derivar a BlueExpress'}
                          </span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className={styles.pickupRedirectCard}>
                      <p>
                        Este pedido tiene <strong>Punto de Retiro con QR</strong>{' '}
                        en{' '}
                        <strong>
                          {selectedOrder.pickupBranch?.Nombre || 'Sucursal'}
                        </strong>
                        .
                      </p>
                      <button
                        type="button"
                        onClick={() => router.push('/admin/punto-retiro')}
                        className={styles.submitBtn}
                      >
                        Ir a Punto de Retiro para Validar QR
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div style={{ textAlign: 'center', padding: '40px 16px', color: 'var(--fg-text-dim)' }}>
                  <FiTruck size={36} color="var(--fg-gold-text)" />
                  <h4 style={{ color: 'var(--fg-text)', margin: '12px 0 6px 0' }}>
                    Selecciona un pedido de la lista
                  </h4>
                  <p style={{ fontSize: '0.84rem', margin: 0 }}>
                    Podrás revisar sus productos e iniciar la preparación o derivación a BlueExpress.
                  </p>
                </div>
              )}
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