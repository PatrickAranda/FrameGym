'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { auth } from '@/lib/firebase';
import NavbarAdmin from '@/app/components/NavbarAdmin';
import { FiCreditCard as AdmTitleIcon } from 'react-icons/fi';
import AdminSkeleton from '@/app/admin/_components/AdminSkeleton';
import Toast from '@/app/components/toast/Toast';
import FancySelect from '@/app/components/ui/FancySelect';
import styles from './AdminMembresia.module.css';
import {
  FiTrash2,
  FiRefreshCw,
  FiPlus,
  FiUser,
  FiSave,
  FiX,
  FiCheck,
  FiClock,
  FiList,
} from 'react-icons/fi';
import { apiFetch } from '@/lib/api-fetch';

const BACKEND_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';

interface AdminPlan {
  id: string;
  name: string;
  price: number;
  features: string[];
  order?: number;
}

interface AdminUser {
  uid: string;
  nombre: string;
  apellido: string;
  email: string;
  planName: string;
  vencimiento: string;
  photoUrl?: string;
}

type ActionType =
  | 'RENEW_USER'
  | 'CHANGE_USER_PLAN'
  | 'REMOVE_USER_PLAN'
  | 'DELETE_PLAN'
  | 'UPDATE_PLAN_FEATURES';

interface ConfirmationState {
  type: ActionType;
  data: any;
}

export default function AdminMembresiaPage() {
  const router = useRouter();
  const [users, setUsers] = useState([] as AdminUser[]);
  const [plans, setPlans] = useState([] as AdminPlan[]);
  const [loading, setLoading] = useState(true);

  const [editingUserId, setEditingUserId] = useState(null as string | null);
  const [selectedNewPlanId, setSelectedNewPlanId] = useState('');

  // Estados del Formulario Avanzado de Creación de Planes
  const [newPlanName, setNewPlanName] = useState('');
  const [newPlanCategory, setNewPlanCategory] = useState('Acceso total');
  const [newBillingCycle, setNewBillingCycle] = useState('mensual');
  const [newPlanDescription, setNewPlanDescription] = useState('');
  const [newPlanPrice, setNewPlanPrice] = useState('');
  const [newEnrollmentFee, setNewEnrollmentFee] = useState('0');
  const [newMinCommitment, setNewMinCommitment] = useState('1');
  const [newAutoRenew, setNewAutoRenew] = useState(true);
  const [newAccessStart, setNewAccessStart] = useState('06:00');
  const [newAccessEnd, setNewAccessEnd] = useState('23:00');
  const [newPerks, setNewPerks] = useState(['acceso_app'] as string[]);
  const [newIsActive, setNewIsActive] = useState(true);

  const [toast, setToast] = useState({
    show: false,
    message: '',
    type: 'success' as 'success' | 'error',
  });

  const [pendingAction, setPendingAction] = useState(
    null as ConfirmationState | null,
  );

  const showToast = (message: string, type: 'success' | 'error') => {
    setToast({ show: true, message, type });
  };

  useEffect(() => {
    loadAllData();
  }, []);

  const loadAllData = async () => {
    setLoading(true);
    try {
      const [resUsers, resPlans] = await Promise.all([
        apiFetch(`${BACKEND_URL}/membership/admin/users-with-plans`),
        apiFetch(`${BACKEND_URL}/membership/admin_view_dummy`),
      ]);

      if (resUsers.ok) setUsers(await resUsers.json());
      if (resPlans.ok) {
        const data = await resPlans.json();
        setPlans(data.availablePlans || []);
      }
    } catch (error) {
      console.error('Error cargando admin:', error);
      showToast('Error al conectar con el servidor', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = async () => {
    await auth.signOut();
    router.push('/login');
  };

  const requestManualRenew = (uid: string, userName: string) => {
    setPendingAction({ type: 'RENEW_USER', data: { uid, userName } });
  };

  const startEditingUser = (user: AdminUser) => {
    setEditingUserId(user.uid);
    const currentPlan = plans.find((p) => p.name === user.planName);
    setSelectedNewPlanId(currentPlan ? currentPlan.id : '');
  };

  const requestSaveUserPlanChange = (user: AdminUser) => {
    if (!selectedNewPlanId) return;
    const newPlan = plans.find((p) => p.id === selectedNewPlanId);
    if (!newPlan) return;

    setPendingAction({
      type: 'CHANGE_USER_PLAN',
      data: { user, newPlan },
    });
  };

  const requestRemoveUserPlan = (uid: string, userName: string) => {
    setPendingAction({ type: 'REMOVE_USER_PLAN', data: { uid, userName } });
  };

  const handlePerkCheckboxChange = (perkValue: string) => {
    setNewPerks((prev) =>
      prev.includes(perkValue)
        ? prev.filter((p) => p !== perkValue)
        : [...prev, perkValue],
    );
  };

  const handleCreatePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPlanName || !newPlanPrice) {
      showToast('Completa al menos el nombre y precio base.', 'error');
      return;
    }

    const perkLabelsMap: { [key: string]: string } = {
      clases_grupales: 'Clases Grupales ilimitadas',
      pases_invitado: 'Pases de invitado mensuales',
      congelamiento: 'Derecho a congelamiento (hasta 30 días)',
      acceso_app: 'Acceso completo a rutinas y App móvil',
    };

    const compiledFeatures = [
      `Categoría: ${newPlanCategory}`,
      `Facturación: ${newBillingCycle}`,
      newPlanDescription ? newPlanDescription : 'Acceso general al gimnasio',
      ...newPerks.map((p) => perkLabelsMap[p] || p),
    ];

    try {
      await apiFetch(`${BACKEND_URL}/membership/admin/create-plan`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newPlanName.toUpperCase(),
          price: Number(newPlanPrice),
          features: compiledFeatures,
          recommended:
            newPlanCategory === 'VIP' || newBillingCycle === 'anual',
          order: plans.length + 1,
        }),
      });
      loadAllData();
      setNewPlanName('');
      setNewPlanPrice('');
      setNewPlanDescription('');
      setNewEnrollmentFee('0');
      setNewMinCommitment('1');
      setNewPerks(['acceso_app']);
      setNewIsActive(true);

      showToast('✅ Plan creado y configurado correctamente.', 'success');
    } catch {
      showToast('Error creando plan', 'error');
    }
  };

  const requestDeletePlan = (id: string, name: string) => {
    setPendingAction({ type: 'DELETE_PLAN', data: { id, name } });
  };

  const handlePlanChange = (id: string, field: string, value: any) => {
    setPlans((prev) =>
      prev.map((p) => (p.id === id ? { ...p, [field]: value } : p)),
    );
  };

  const handleFeaturesChange = (id: string, text: string) => {
    const featuresArray = text
      .split(',')
      .map((f) => f.trim())
      .filter((f) => f !== '');
    setPlans((prev) =>
      prev.map((p) => (p.id === id ? { ...p, features: featuresArray } : p)),
    );
  };

  const requestSavePlan = (plan: AdminPlan) => {
    setPendingAction({ type: 'UPDATE_PLAN_FEATURES', data: { plan } });
  };

  const executePendingAction = async () => {
    if (!pendingAction) return;

    const { type, data } = pendingAction;
    setLoading(true);
    setPendingAction(null);

    try {
      switch (type) {
        case 'RENEW_USER':
          await apiFetch(`${BACKEND_URL}/membership/admin/renew-manual`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ uid: data.uid }),
          });
          showToast('✅ Renovación exitosa.', 'success');
          break;

        case 'CHANGE_USER_PLAN':
          await apiFetch(`${BACKEND_URL}/membership/admin/assign-plan`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              uid: data.user.uid,
              planId: data.newPlan.id,
              planName: data.newPlan.name,
            }),
          });
          showToast('✅ Plan cambiado correctamente.', 'success');
          setEditingUserId(null);
          break;

        case 'REMOVE_USER_PLAN':
          await apiFetch(`${BACKEND_URL}/membership/admin/remove-user-plan`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ uid: data.uid }),
          });
          showToast('✅ Plan eliminado del usuario.', 'success');
          break;

        case 'DELETE_PLAN':
          await apiFetch(`${BACKEND_URL}/membership/admin/plan/${data.id}`, {
            method: 'DELETE',
          });
          showToast('Plan eliminado correctamente.', 'success');
          break;

        case 'UPDATE_PLAN_FEATURES':
          await apiFetch(`${BACKEND_URL}/membership/plan/${data.plan.id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              price: Number(data.plan.price),
              features: data.plan.features,
            }),
          });
          showToast('✅ Configuración del plan actualizada.', 'success');
          break;
      }
      await loadAllData();
    } catch (error) {
      console.error(error);
      showToast('Error de conexión o servidor.', 'error');
    } finally {
      setLoading(false);
    }
  };

  const getModalContent = () => {
    if (!pendingAction) return { title: '', msg: '' };
    const { type, data } = pendingAction;
    switch (type) {
      case 'RENEW_USER':
        return {
          title: 'Renovar Suscripción',
          msg: `¿Renovar a ${data.userName} por 30 días más?`,
        };
      case 'CHANGE_USER_PLAN':
        return {
          title: 'Cambiar Plan',
          msg: `¿Cambiar el plan de ${data.user.nombre} a "${data.newPlan.name}"?`,
        };
      case 'REMOVE_USER_PLAN':
        return {
          title: 'Quitar Plan',
          msg: `⚠️ ¿Dejar a ${data.userName} SIN PLAN? Perderá acceso inmediato.`,
        };
      case 'DELETE_PLAN':
        return {
          title: 'Eliminar Plan',
          msg: `🔥 ¿Estás seguro de borrar el plan "${data.name}" permanentemente?`,
        };
      case 'UPDATE_PLAN_FEATURES':
        return {
          title: 'Actualizar Plan',
          msg: `¿Guardar cambios de precio y beneficios para "${data.plan.name}"?`,
        };
      default:
        return { title: 'Confirmar', msg: '¿Estás seguro?' };
    }
  };

  if (loading && users.length === 0 && plans.length === 0) {
    return (
      <AdminSkeleton
        label="Cargando membresías"
        sub="Módulo de Facturación, Accesos y Soporte Atlas"
        title="Gestión de Membresías & Tickets"
        icon={AdmTitleIcon}
        layout="split"
      />
    );
  }

  return (
    <div className={styles.adminLayout}>
      <NavbarAdmin onLogout={handleLogout} />

      <div className={styles.mainViewport}>
        <header className={styles.topHeader}>
          <div className="adm-title-row">
            <span className="adm-title-icon" aria-hidden="true">
              <AdmTitleIcon size={22} />
            </span>
            <div className={styles.greetingBlock}>
              <span className={styles.greetingSub}>
                Módulo de Facturación, Accesos y Soporte Atlas
              </span>
              <h1 className={styles.greetingTitle}>
                Gestión de Membresías & Tickets
              </h1>
            </div>
          </div>

          <button
            type="button"
            onClick={loadAllData}
            className={styles.refreshTopBtn}
          >
            <FiRefreshCw size={15} /> Actualizar Panel
          </button>
        </header>

        <main className={`${styles.dashboardContent} fg-page-enter`}>
          <div className={styles.topSectionGrid}>
            {/* --- IZQUIERDA: USUARIOS CON PLAN --- */}
            <div className={styles.panelCard}>
              <h2 className={styles.columnTitle}>
                <span
                  style={{
                    marginRight: 10,
                    display: 'inline-flex',
                    verticalAlign: 'middle',
                  }}
                >
                  <FiUser />
                </span>
                Usuarios con Plan Activo ({users.length})
              </h2>

              {users.length === 0 ? (
                <p style={{ color: 'var(--fg-text-dim)', fontStyle: 'italic' }}>
                  No hay usuarios con plan activo.
                </p>
              ) : (
                users.map((user) => (
                  <div key={user.uid} className={styles.userCard}>
                    <div className={styles.userInfo}>
                      <div className={styles.avatarCircle}>
                        {user.photoUrl ? (
                          <img
                            src={user.photoUrl}
                            alt={user.nombre}
                            className={styles.avatarImg}
                          />
                        ) : (
                          user.nombre.charAt(0)
                        )}
                      </div>

                      {editingUserId === user.uid ? (
                        <div style={{ flex: 1, marginLeft: 10 }}>
                          <FancySelect
                            size="sm"
                            value={selectedNewPlanId}
                            onChange={(v) => setSelectedNewPlanId(v)}
                            placeholder="Seleccionar Plan..."
                            options={[
                              ...plans.map((p) => ({ value: String(p.id), label: <>{p.name}</> })),
                            ]}
                          />
                          <div className={styles.editActions}>
                            <button
                              className={styles.btnConfirm}
                              onClick={() => requestSaveUserPlanChange(user)}
                            >
                              <FiCheck /> OK
                            </button>
                            <button
                              className={styles.btnCancel}
                              onClick={() => setEditingUserId(null)}
                            >
                              <FiX /> Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className={styles.userDetails}>
                          <h4>
                            {user.nombre} {user.apellido}
                          </h4>
                          <p>{user.email}</p>
                          <span className={styles.userPlanBadge}>
                            {user.planName}
                          </span>
                          <span
                            style={{
                              fontSize: '0.7rem',
                              marginLeft: 5,
                              opacity: 0.8,
                            }}
                          >
                            Vence: {user.vencimiento}
                          </span>
                        </div>
                      )}
                    </div>

                    {editingUserId !== user.uid && (
                      <div className={styles.actions}>
                        <button
                          className={`${styles.btnAction} ${styles.btnRenew}`}
                          onClick={() =>
                            requestManualRenew(user.uid, user.nombre)
                          }
                          title="Renovar"
                        >
                          <FiClock />
                        </button>
                        <button
                          className={`${styles.btnAction} ${styles.btnManage}`}
                          onClick={() => startEditingUser(user)}
                          title="Cambiar Plan"
                        >
                          <FiRefreshCw />
                        </button>
                        <button
                          className={`${styles.btnAction} ${styles.btnDelete}`}
                          onClick={() =>
                            requestRemoveUserPlan(user.uid, user.nombre)
                          }
                          title="Eliminar"
                        >
                          <FiTrash2 />
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>

            {/* --- DERECHA: FORMULARIO AVANZADO DE CREACIÓN DE PLANES --- */}
            <div className={styles.panelCard}>
              <h2 className={styles.columnTitle}>
                <span
                  style={{
                    marginRight: 10,
                    display: 'inline-flex',
                    verticalAlign: 'middle',
                  }}
                >
                  <FiPlus />
                </span>
                Configurar Nuevo Plan
              </h2>
              <p
                style={{
                  marginBottom: '1.5rem',
                  color: 'var(--fg-text-muted)',
                  fontSize: '0.85rem',
                }}
              >
                Diseña las condiciones, restricciones y beneficios del nuevo
                plan de membresía.
              </p>

              <form onSubmit={handleCreatePlan} className={styles.createPlanForm}>
                <fieldset
                  style={{
                    border: '1px solid var(--fgt-border-255-255-255-008)',
                    borderRadius: '10px',
                    padding: '15px',
                    marginBottom: '15px',
                  }}
                >
                  <legend
                    style={{
                      color: 'var(--fg-gold-text)',
                      fontSize: '0.8rem',
                      fontWeight: 'bold',
                      textTransform: 'uppercase',
                      padding: '0 5px',
                    }}
                  >
                    1. Información General
                  </legend>

                  <div
                    className={styles.inputGroup}
                    style={{ marginBottom: '10px' }}
                  >
                    <label className={styles.label}>Nombre del Plan *</label>
                    <input
                      type="text"
                      className={styles.input}
                      placeholder="Ej: MEMBRESÍA ANUAL FULL"
                      required
                      value={newPlanName}
                      onChange={(e) => setNewPlanName(e.target.value)}
                    />
                  </div>

                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '1fr 1fr',
                      gap: '10px',
                    }}
                  >
                    <div className={styles.inputGroup}>
                      <label className={styles.label}>Categoría *</label>
                      <FancySelect
                        size="md"
                        value={newPlanCategory}
                        onChange={(v) => setNewPlanCategory(v)}
                        options={[
                          { value: 'Acceso total', label: 'Acceso total', text: 'Acceso total' },
                          { value: 'Horario restringido', label: 'Horario restringido', text: 'Horario restringido' },
                          { value: 'VIP', label: 'VIP', text: 'VIP' },
                          { value: 'Estudiante', label: 'Estudiante / Juvenil', text: 'Estudiante / Juvenil' },
                        ]}
                      />
                    </div>
                    <div className={styles.inputGroup}>
                      <label className={styles.label}>
                        Ciclo de Facturación *
                      </label>
                      <FancySelect
                        size="md"
                        value={newBillingCycle}
                        onChange={(v) => setNewBillingCycle(v)}
                        options={[
                          { value: 'mensual', label: 'Mensual (30 días)', text: 'Mensual (30 días)' },
                          { value: 'trimestral', label: 'Trimestral (90 días)', text: 'Trimestral (90 días)' },
                          { value: 'semestral', label: 'Semestral (180 días)', text: 'Semestral (180 días)' },
                          { value: 'anual', label: 'Anual (365 días)', text: 'Anual (365 días)' },
                        ]}
                      />
                    </div>
                  </div>

                  <div
                    className={styles.inputGroup}
                    style={{ marginTop: '10px' }}
                  >
                    <label className={styles.label}>Descripción Corta *</label>
                    <input
                      type="text"
                      className={styles.input}
                      placeholder="Ej: Acceso ilimitado 24/7 a máquinas y zonas de peso libre."
                      value={newPlanDescription}
                      onChange={(e) => setNewPlanDescription(e.target.value)}
                    />
                  </div>
                </fieldset>

                <fieldset
                  style={{
                    border: '1px solid var(--fgt-border-255-255-255-008)',
                    borderRadius: '10px',
                    padding: '15px',
                    marginBottom: '15px',
                  }}
                >
                  <legend
                    style={{
                      color: 'var(--fg-gold-text)',
                      fontSize: '0.8rem',
                      fontWeight: 'bold',
                      textTransform: 'uppercase',
                      padding: '0 5px',
                    }}
                  >
                    2. Precios y Compromiso
                  </legend>

                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '1fr 1fr',
                      gap: '10px',
                      marginBottom: '10px',
                    }}
                  >
                    <div className={styles.inputGroup}>
                      <label className={styles.label}>
                        Precio Base ($ CLP) *
                      </label>
                      <input
                        type="number"
                        className={styles.input}
                        placeholder="Ej: 25000"
                        required
                        min="0"
                        step="1"
                        value={newPlanPrice}
                        onChange={(e) => setNewPlanPrice(e.target.value)}
                      />
                    </div>
                    <div className={styles.inputGroup}>
                      <label className={styles.label}>
                        Costo de Matrícula ($)
                      </label>
                      <input
                        type="number"
                        className={styles.input}
                        min="0"
                        step="500"
                        value={newEnrollmentFee}
                        onChange={(e) => setNewEnrollmentFee(e.target.value)}
                      />
                    </div>
                  </div>

                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '1fr 1fr',
                      gap: '10px',
                      alignItems: 'center',
                    }}
                  >
                    <div className={styles.inputGroup}>
                      <label className={styles.label}>
                        Meses Compromiso Mínimo
                      </label>
                      <input
                        type="number"
                        className={styles.input}
                        min="0"
                        value={newMinCommitment}
                        onChange={(e) => setNewMinCommitment(e.target.value)}
                      />
                    </div>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        marginTop: '15px',
                        fontSize: '0.8rem',
                        color: 'var(--fg-text-soft)',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={newAutoRenew}
                        onChange={(e) => setNewAutoRenew(e.target.checked)}
                        style={{
                          accentColor: '#fbbf24',
                          width: '16px',
                          height: '16px',
                        }}
                      />
                      <span>Renovación Automática</span>
                    </div>
                  </div>
                </fieldset>

                <fieldset
                  style={{
                    border: '1px solid var(--fgt-border-255-255-255-008)',
                    borderRadius: '10px',
                    padding: '15px',
                    marginBottom: '15px',
                  }}
                >
                  <legend
                    style={{
                      color: 'var(--fg-gold-text)',
                      fontSize: '0.8rem',
                      fontWeight: 'bold',
                      textTransform: 'uppercase',
                      padding: '0 5px',
                    }}
                  >
                    3. Restricciones y Beneficios
                  </legend>

                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '1fr 1fr',
                      gap: '10px',
                      marginBottom: '12px',
                    }}
                  >
                    <div className={styles.inputGroup}>
                      <label className={styles.label}>Hora Inicio Acceso</label>
                      <input
                        type="time"
                        className={styles.input}
                        value={newAccessStart}
                        onChange={(e) => setNewAccessStart(e.target.value)}
                      />
                    </div>
                    <div className={styles.inputGroup}>
                      <label className={styles.label}>Hora Fin Acceso</label>
                      <input
                        type="time"
                        className={styles.input}
                        value={newAccessEnd}
                        onChange={(e) => setNewAccessEnd(e.target.value)}
                      />
                    </div>
                  </div>

                  <label
                    className={styles.label}
                    style={{ marginBottom: '6px', display: 'block' }}
                  >
                    Perks Incluidos:
                  </label>
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '1fr 1fr',
                      gap: '8px',
                      fontSize: '0.8rem',
                      color: 'var(--fg-text-soft)',
                    }}
                  >
                    <label
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px',
                        cursor: 'pointer',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={newPerks.includes('clases_grupales')}
                        onChange={() =>
                          handlePerkCheckboxChange('clases_grupales')
                        }
                        style={{ accentColor: '#fbbf24' }}
                      />
                      Clases Grupales
                    </label>
                    <label
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px',
                        cursor: 'pointer',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={newPerks.includes('pases_invitado')}
                        onChange={() =>
                          handlePerkCheckboxChange('pases_invitado')
                        }
                        style={{ accentColor: '#fbbf24' }}
                      />
                      Pases Invitado
                    </label>
                    <label
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px',
                        cursor: 'pointer',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={newPerks.includes('congelamiento')}
                        onChange={() =>
                          handlePerkCheckboxChange('congelamiento')
                        }
                        style={{ accentColor: '#fbbf24' }}
                      />
                      Congelamiento
                    </label>
                    <label
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px',
                        cursor: 'pointer',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={newPerks.includes('acceso_app')}
                        onChange={() => handlePerkCheckboxChange('acceso_app')}
                        style={{ accentColor: '#fbbf24' }}
                      />
                      Acceso a App
                    </label>
                  </div>
                </fieldset>

                <fieldset
                  style={{
                    border: '1px solid var(--fgt-border-255-255-255-008)',
                    borderRadius: '10px',
                    padding: '15px',
                    marginBottom: '15px',
                  }}
                >
                  <legend
                    style={{
                      color: 'var(--fg-gold-text)',
                      fontSize: '0.8rem',
                      fontWeight: 'bold',
                      textTransform: 'uppercase',
                      padding: '0 5px',
                    }}
                  >
                    4. Estado y Visibilidad
                  </legend>

                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '10px',
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={newIsActive}
                      onChange={(e) => setNewIsActive(e.target.checked)}
                      style={{
                        width: '18px',
                        height: '18px',
                        accentColor: '#fbbf24',
                      }}
                    />
                    <span
                      style={{
                        fontSize: '0.85rem',
                        color: 'var(--fg-text-3)',
                        fontWeight: '600',
                      }}
                    >
                      Plan Activo y Visible para Contratación Inmediata
                    </span>
                  </div>
                </fieldset>

                <button type="submit" className={styles.btnAdd}>
                  <FiPlus size={18} /> Guardar y Publicar Plan
                </button>
              </form>
            </div>
          </div>

          {/* ================= SECCIÓN INFERIOR (PLANES DISPONIBLES) ================= */}
          <div className={styles.bottomSection}>
            <h2 className={styles.sectionTitleBig}>
              <span
                style={{
                  marginRight: 10,
                  display: 'inline-flex',
                  verticalAlign: 'middle',
                }}
              >
                <FiList />
              </span>
              Planes Disponibles y Configuración
            </h2>

            <div className={styles.plansHorizontalGrid}>
              {plans.map((plan) => (
                <div key={plan.id} className={styles.planEditCard}>
                  <button
                    className={styles.btnDeletePlan}
                    onClick={() => requestDeletePlan(plan.id, plan.name)}
                    title="Borrar Plan"
                  >
                    <FiX />
                  </button>

                  <div className={styles.planHeader}>
                    <h3 className={styles.planTitleInput}>{plan.name}</h3>
                  </div>

                  <div className={styles.inputGroup}>
                    <label className={styles.label}>Precio ($CLP)</label>
                    <input
                      type="number"
                      className={styles.input}
                      value={plan.price}
                      onChange={(e) =>
                        handlePlanChange(plan.id, 'price', e.target.value)
                      }
                    />
                  </div>

                  <div className={styles.inputGroup}>
                    <label className={styles.label}>
                      Beneficios (Separar por comas)
                    </label>
                    <textarea
                      className={styles.textarea}
                      defaultValue={plan.features.join(', ')}
                      onBlur={(e) =>
                        handleFeaturesChange(plan.id, e.target.value)
                      }
                    />
                  </div>

                  <button
                    className={styles.btnSave}
                    onClick={() => requestSavePlan(plan)}
                  >
                    <FiSave /> Guardar Cambios
                  </button>
                </div>
              ))}
            </div>
          </div>
        </main>
      </div>

      {/* =================================================================
          MODAL PARA RESPONDER Y GESTIONAR TICKET DE MEMBRESÍA
         ================================================================= */}
      {toast.show && (
        <Toast
          message={toast.message}
          type={toast.type}
          onClose={() => setToast({ ...toast, show: false })}
        />
      )}

      {pendingAction && (
        <div className={styles.confirmOverlay}>
          <div className={styles.confirmCard}>
            <h3
              style={{ marginTop: 0, color: 'var(--fg-text)', fontSize: '1.15rem' }}
            >
              {getModalContent().title}
            </h3>
            <p
              style={{
                color: 'var(--fg-text-muted)',
                marginBottom: '1.5rem',
                lineHeight: '1.5',
                fontSize: '0.9rem',
              }}
            >
              {getModalContent().msg}
            </p>
            <div
              style={{ display: 'flex', gap: '10px', justifyContent: 'center' }}
            >
              <button
                onClick={() => setPendingAction(null)}
                className={styles.confirmCancelBtn}
              >
                Cancelar
              </button>
              <button
                onClick={executePendingAction}
                className={
                  pendingAction.type.includes('DELETE') ||
                  pendingAction.type.includes('REMOVE')
                    ? styles.confirmDangerBtn
                    : styles.confirmPrimaryBtn
                }
              >
                Confirmar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}