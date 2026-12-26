'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import NavbarAdmin from '@/app/components/NavbarAdmin';
import { FiUsers as AdmTitleIcon } from 'react-icons/fi';
import { SkeletonRows } from '@/app/admin/_components/AdminSkeleton';
import FancySelect from '@/app/components/ui/FancySelect';
import {
  KpiChartPanel,
  KpiGrid,
  PERIOD_LABELS,
  buildBuckets,
  countByBucket,
  growthPct,
  int as kpiInt,
  useKpiPin,
  type KpiDef,
} from '@/app/admin/_components/AdminKpi';

type UserMetricKey = 'total' | 'members' | 'inactive' | 'deleted';
import Toast from '@/app/components/toast/Toast';
import styles from './Usuarios.module.css';
import {
  FiSearch,
  FiUsers,
  FiUserCheck,
  FiUserX,
  FiUserMinus,
  FiMapPin,
  FiCreditCard,
  FiCalendar,
  FiActivity,
  FiShield,
  FiEdit3,
  FiTrash2,
  FiPower,
  FiSave,
  FiX,
  FiRefreshCw,
} from 'react-icons/fi';

import { db } from '@/lib/firebase';
import {
  collection,
  getDocs,
  doc,
  updateDoc,
  deleteDoc,
  addDoc,
  serverTimestamp,
} from 'firebase/firestore';
import { getDocsCached } from '@/lib/firestoreCache';
import { apiFetch } from '@/lib/api-fetch';

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';

interface SucursalOption {
  id: string;
  nombre: string;
  comuna: string;
  direccion?: string;
}

interface MembresiaOption {
  id: string;
  name: string;
  price: number;
}

interface UserData {
  id: string;
  nombre: string;
  apellido: string;
  nombreCompleto: string;
  email: string;
  rut: string;
  profilePic?: string;
  role: 'admin' | 'usuario' | 'socio' | 'staff';
  inactivo: 'on' | 'off';
  deshabilitado?: string;
  sucursalId: string;
  sucursalNombre: string;
  sucursalComuna: string;
  planName: string;
  hasActivePlan: boolean;
  vencimiento: string;
  fechaNacimiento: string;
  fechaRegistroDate: Date | null;
  fechaRegistroStr: string;
  medidas: { estatura: number; peso: number } | null;
  objetivo: string;
  rawPersonalizacion?: any;
}

type ActionType = 'TOGGLE_STATUS' | 'DELETE_USER';

function parseFirestoreDate(raw: any): Date | null {
  if (!raw) return null;
  if (raw instanceof Date) return isNaN(raw.getTime()) ? null : raw;
  if (typeof raw?.toDate === 'function') return raw.toDate();
  if (raw?.seconds) return new Date(raw.seconds * 1000);
  if (raw?._seconds) return new Date(raw._seconds * 1000);
  if (typeof raw === 'string' || typeof raw === 'number') {
    const d = new Date(raw);
    if (!isNaN(d.getTime())) return d;
  }
  return null;
}

export default function UsuariosPage() {
  const router = useRouter();

  const [users, setUsers] = useState<UserData[]>([]);
  const [sucursales, setSucursales] = useState<SucursalOption[]>([]);
  const [membresias, setMembresias] = useState<MembresiaOption[]>([]);
  const [deletedCount, setDeletedCount] = useState<number>(0);
  const [deletedDates, setDeletedDates] = useState<Date[]>([]);
  const pin = useKpiPin<UserMetricKey>('total');
  const [loading, setLoading] = useState(true);

  // Filtro de periodo del gráfico
  const [period, setPeriod] = useState('30d');

  // Filtros del buscador
  const [searchTerm, setSearchTerm] = useState('');
  const [branchFilter, setBranchFilter] = useState('ALL');
  const [membershipFilter, setMembershipFilter] = useState('ALL');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');

  // Modal de Expediente y Edición
  const [selectedUser, setSelectedUser] = useState<UserData | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [savingRole, setSavingRole] = useState(false);
  const [editForm, setEditForm] = useState<{
    nombre: string;
    apellido: string;
    rut: string;
    email: string;
    objetivo: string;
    sucursalId: string;
    fechaNacimiento: string;
    estatura: number | '';
    peso: number | '';
  }>({
    nombre: '',
    apellido: '',
    rut: '',
    email: '',
    objetivo: '',
    sucursalId: '',
    fechaNacimiento: '',
    estatura: '',
    peso: '',
  });

  const [toast, setToast] = useState<{
    show: boolean;
    message: string;
    type: 'success' | 'error';
  }>({
    show: false,
    message: '',
    type: 'success',
  });
  const [pendingAction, setPendingAction] = useState<{
    type: ActionType;
    user: UserData;
  } | null>(null);

  const showToast = (message: string, type: 'success' | 'error') => {
    setToast({ show: true, message, type });
  };

  // =========================================================================
  // CARGA DIRECTA DESDE FIRESTORE EXCLUYENDO `role: "admin"`
  // =========================================================================
  const loadAllData = async () => {
    setLoading(true);
    try {
      const [usersSnap, sucSnap, memSnap, bajasSnap] = await Promise.all([
        getDocs(collection(db, 'users')),
        getDocsCached('sucursales').catch(() => null),
        getDocs(collection(db, 'membresias')).catch(() => null),
        getDocs(collection(db, 'users_bajas')).catch(() => null),
      ]);

      // 1. Procesar Sucursales
      const branchesList: SucursalOption[] = [];
      const branchesMap: Record<string, SucursalOption> = {};
      if (sucSnap) {
        sucSnap.forEach((docSnap) => {
          const d = docSnap.data();
          const item: SucursalOption = {
            id: docSnap.id,
            nombre: d.Nombre || d.nombre || `Sucursal ${docSnap.id}`,
            comuna: d.Comuna || d.comuna || '',
            direccion: d.Dirección || d.direccion || '',
          };
          branchesList.push(item);
          branchesMap[docSnap.id] = item;
        });
      }
      setSucursales(branchesList);

      // 2. Procesar Membresías
      const memList: MembresiaOption[] = [];
      const plansMap: Record<string, string> = {};
      if (memSnap) {
        memSnap.forEach((docSnap) => {
          const d = docSnap.data();
          const name = d.name || d.nombre || docSnap.id;
          const item: MembresiaOption = {
            id: docSnap.id,
            name,
            price: Number(d.price || d.precio || 0),
          };
          memList.push(item);
          plansMap[docSnap.id] = name;
        });
      }
      setMembresias(memList);

      // 3. Conteo de Bajas
      if (bajasSnap) {
        setDeletedCount(bajasSnap.size);
        const dates: Date[] = [];
        bajasSnap.docs.forEach((b) => {
          const raw = b.data().deletedAt;
          const d = raw?.toDate ? raw.toDate() : raw ? new Date(raw) : null;
          if (d && !isNaN(d.getTime())) dates.push(d);
        });
        setDeletedDates(dates);
      }

      // 4. Procesar Usuarios (EXCLUYENDO A LOS QUE TENGAN role: 'admin')
      const loadedUsers: UserData[] = [];

      usersSnap.forEach((docSnap) => {
        const data = docSnap.data();

        // EXCLUSIÓN ESTRICTA DE ADMINISTRADORES (role: "admin")
        const rawRoleCheck = String(data.role || '').toLowerCase().trim();
        if (rawRoleCheck === 'admin' || rawRoleCheck === 'administrador') {
          return; // No se incluye en la lista ni en las métricas de clientes
        }

        const nombre =
          data.nombre ||
          data.profile?.nombre ||
          data.personalizacion?.nombre ||
          'Sin Nombre';
        const apellido =
          data.apellido ||
          data.profile?.apellido ||
          data.personalizacion?.apellido ||
          '';
        const email = data.email || data.profile?.email || '';
        const rut =
          data.rut ||
          data.profile?.rut ||
          data.personalizacion?.rut ||
          'S/R';
        const profilePic = data.profile?.photoUrl || data.photoUrl || '';

        const objetivo =
          data.personalizacion?.objetivo ||
          data.objetivo ||
          'Sin objetivo definido';

        const rawMed = data.personalizacion?.medidas || data.medidas || null;
        const medidas = rawMed
          ? {
              estatura: Number(rawMed.estatura || rawMed.altura || 0),
              peso: Number(rawMed.peso || 0),
            }
          : null;

        const fechaNacimiento =
          data.personalizacion?.fechaNacimiento ||
          data.fechaNacimiento ||
          data.profile?.fechaNacimiento ||
          'No registrada';

        const regDate =
          parseFirestoreDate(data.fechaRegistro) ||
          parseFirestoreDate(data.FechaRegistro) ||
          parseFirestoreDate(data.createdAt);

        const fechaRegistroStr = regDate
          ? regDate.toLocaleDateString('es-CL', {
              day: '2-digit',
              month: 'short',
              year: 'numeric',
            })
          : 'Sin fecha';

        const rawSucursalId = String(
          data.personalizacion?.sucursal ||
            data.personalizacion?.sucursalId ||
            data.sucursalId ||
            data.sucursal ||
            '',
        ).trim();

        let sucursalNombre = 'Sin sucursal asignada';
        let sucursalComuna = '';

        if (rawSucursalId && branchesMap[rawSucursalId]) {
          sucursalNombre = branchesMap[rawSucursalId].nombre;
          sucursalComuna = branchesMap[rawSucursalId].comuna;
        } else if (rawSucursalId) {
          sucursalNombre = `Sucursal #${rawSucursalId}`;
        }

        const rawPlan =
          data.planName ||
          (data.planId && plansMap[data.planId]) ||
          data.membresia ||
          data.plan ||
          'SIN PLAN ACTIVO';

        const hasActivePlan =
          Boolean(rawPlan) &&
          String(rawPlan).toUpperCase().trim() !== 'SIN PLAN ACTIVO' &&
          String(rawPlan).toUpperCase().trim() !== 'NINGUNO';

        const parsedVenc =
          parseFirestoreDate(data.vencimiento) ||
          parseFirestoreDate(data.fechaVencimiento) ||
          parseFirestoreDate(data.planExpiresAt);

        let vencimientoStr = 'Sin plan vigente';
        if (parsedVenc) {
          vencimientoStr = parsedVenc.toLocaleDateString('es-CL');
        } else if (typeof data.vencimiento === 'string' && data.vencimiento.trim()) {
          vencimientoStr = data.vencimiento;
        } else if (hasActivePlan && regDate) {
          const nextMonth = new Date(regDate);
          nextMonth.setDate(nextMonth.getDate() + 30);
          vencimientoStr = nextMonth.toLocaleDateString('es-CL');
        } else if (hasActivePlan) {
          vencimientoStr = 'Suscripción Activa';
        }

        const isInactive =
          String(data.inactivo || '').toLowerCase() === 'on' ||
          String(data.deshabilitado || '').toLowerCase() === 'on';

        let role: 'admin' | 'usuario' | 'socio' | 'staff' = 'usuario';
        if (rawRoleCheck === 'staff') role = 'staff';
        else if (rawRoleCheck === 'socio') role = 'socio';
        else if (hasActivePlan && !data.role) role = 'socio';

        loadedUsers.push({
          id: docSnap.id,
          nombre,
          apellido,
          nombreCompleto: `${nombre} ${apellido}`.trim(),
          email,
          rut,
          profilePic,
          role,
          inactivo: isInactive ? 'on' : 'off',
          deshabilitado: isInactive ? 'On' : 'Off',
          sucursalId: rawSucursalId,
          sucursalNombre,
          sucursalComuna,
          planName: hasActivePlan ? String(rawPlan).toUpperCase() : 'SIN PLAN ACTIVO',
          hasActivePlan,
          vencimiento: vencimientoStr,
          fechaNacimiento,
          fechaRegistroDate: regDate,
          fechaRegistroStr,
          medidas,
          objetivo,
          rawPersonalizacion: data.personalizacion || {},
        });
      });

      setUsers(loadedUsers);
    } catch (error) {
      console.error('Error cargando usuarios desde Firestore:', error);
      showToast('Error al cargar la colección de usuarios', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAllData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // =========================================================================
  // CÁLCULO DINÁMICO DE MÉTRICAS Y CURVA DEL GRÁFICO SEGÚN PERIODO
  // =========================================================================
  const metrics = useMemo(() => {
    let days = 30;
    if (period === '7d') days = 7;
    else if (period === '90d') days = 90;
    else if (period === '1y') days = 365;

    const now = new Date();
    const cutoffDate = new Date(now);
    cutoffDate.setDate(now.getDate() - days);
    const prevCutoff = new Date(cutoffDate);
    prevCutoff.setDate(prevCutoff.getDate() - days);

    const buckets = buildBuckets(period, now);
    const inPeriod = (d: Date | null | undefined) => !!d && d >= cutoffDate;
    const inPrev = (d: Date | null | undefined) => !!d && d >= prevCutoff && d < cutoffDate;
    const countIn = (dates: (Date | null | undefined)[]) => ({
      now: dates.filter(inPeriod).length,
      prev: dates.filter(inPrev).length,
    });

    const allReg = users.map((u) => u.fechaRegistroDate);
    const planReg = users.filter((u) => u.hasActivePlan).map((u) => u.fechaRegistroDate);
    const inactiveReg = users.filter((u) => u.inactivo === 'on').map((u) => u.fechaRegistroDate);

    const cTotal = countIn(allReg);
    const cPlan = countIn(planReg);
    const cInactive = countIn(inactiveReg);
    const cDeleted = countIn(deletedDates);

    return {
      totalUsers: users.length,
      newUsersInPeriod: cTotal.now,
      activeMembers: users.filter((u) => u.hasActivePlan).length,
      inactiveUsersCount: users.filter((u) => u.inactivo === 'on').length,
      deletedUsersCount: deletedCount,
      periodCounts: { total: cTotal.now, members: cPlan.now, inactive: cInactive.now, deleted: cDeleted.now },
      growth: {
        total: growthPct(cTotal.now, cTotal.prev),
        members: growthPct(cPlan.now, cPlan.prev),
        inactive: growthPct(cInactive.now, cInactive.prev),
        deleted: growthPct(cDeleted.now, cDeleted.prev),
      },
      series: {
        total: countByBucket(allReg, buckets),
        members: countByBucket(planReg, buckets),
        inactive: countByBucket(inactiveReg, buckets),
        deleted: countByBucket(deletedDates, buckets),
      },
    };
  }, [users, period, deletedCount, deletedDates]);

  const userKpis: KpiDef<UserMetricKey>[] = [
    {
      key: 'total',
      title: 'Usuarios registrados',
      chartTitle: 'Nuevos registros',
      sub: 'Comunidad registrada en FrameGym',
      foot: `+${metrics.newUsersInPeriod} en el periodo`,
      icon: FiUsers,
      value: metrics.totalUsers,
      series: metrics.series.total,
      chartTotal: metrics.periodCounts.total,
      growth: metrics.growth.total,
      format: kpiInt,
    },
    {
      key: 'members',
      title: 'Miembros con plan',
      chartTitle: 'Registros con plan activo',
      sub: 'Suscripciones vigentes activas',
      icon: FiUserCheck,
      value: metrics.activeMembers,
      series: metrics.series.members,
      chartTotal: metrics.periodCounts.members,
      growth: metrics.growth.members,
      format: kpiInt,
      link: { label: 'Ver membresías', onClick: () => router.push('/admin/membresias') },
    },
    {
      key: 'inactive',
      title: 'Cuentas desactivadas',
      chartTitle: 'Cuentas desactivadas',
      sub: 'Usuarios con acceso pausado',
      foot: 'Según fecha de registro',
      icon: FiUserMinus,
      value: metrics.inactiveUsersCount,
      series: metrics.series.inactive,
      chartTotal: metrics.periodCounts.inactive,
      badge: 'Inactivos',
      format: kpiInt,
    },
    {
      key: 'deleted',
      title: 'Usuarios dados de baja',
      chartTitle: 'Bajas',
      sub: 'Eliminados de FrameGym',
      icon: FiUserX,
      value: metrics.deletedUsersCount,
      series: metrics.series.deleted,
      chartTotal: metrics.periodCounts.deleted,
      growth: metrics.growth.deleted,
      format: kpiInt,
    },
  ];

  // =========================================================================
  // FILTRADO AVANZADO EN TIEMPO REAL
  // =========================================================================
  const filteredUsers = useMemo(() => {
    const term = searchTerm.toLowerCase().replace(/\./g, '').replace(/-/g, '').trim();

    return users.filter((u) => {
      // Doble seguro: nunca mostrar a un admin
      if (u.role === 'admin') return false;

      if (term) {
        const nameClean = (u.nombreCompleto || u.nombre || '').toLowerCase();
        const rutClean = (u.rut || '').replace(/\./g, '').replace(/-/g, '').toLowerCase();
        const emailClean = (u.email || '').toLowerCase();
        if (
          !nameClean.includes(term) &&
          !rutClean.includes(term) &&
          !emailClean.includes(term)
        ) {
          return false;
        }
      }

      if (branchFilter !== 'ALL') {
        if (branchFilter === 'UNASSIGNED') {
          if (u.sucursalId) return false;
        } else if (u.sucursalId !== branchFilter) {
          return false;
        }
      }

      if (membershipFilter !== 'ALL') {
        if (membershipFilter === 'ACTIVE' && !u.hasActivePlan) return false;
        if (membershipFilter === 'NONE' && u.hasActivePlan) return false;
        if (
          membershipFilter !== 'ACTIVE' &&
          membershipFilter !== 'NONE' &&
          u.planName.toUpperCase() !== membershipFilter.toUpperCase()
        ) {
          return false;
        }
      }

      if (roleFilter !== 'ALL' && u.role !== roleFilter) {
        return false;
      }

      if (statusFilter !== 'ALL') {
        if (statusFilter === 'ACTIVE' && u.inactivo === 'on') return false;
        if (statusFilter === 'INACTIVE' && u.inactivo !== 'on') return false;
      }

      return true;
    });
  }, [users, searchTerm, branchFilter, membershipFilter, roleFilter, statusFilter]);

  const getTenureText = (date: Date | null) => {
    if (!date) return 'Sin registro';
    const diffDays = Math.max(
      0,
      Math.floor((Date.now() - date.getTime()) / (1000 * 60 * 60 * 24)),
    );
    if (diffDays >= 365) {
      const y = Math.floor(diffDays / 365);
      const m = Math.floor((diffDays % 365) / 30);
      return `${y} año(s)${m > 0 ? ` y ${m} mes(es)` : ''}`;
    }
    if (diffDays >= 30) {
      return `${Math.floor(diffDays / 30)} mes(es) (${diffDays} días)`;
    }
    return `${diffDays} días`;
  };

  // Otorgar rol desde el Spinner
  const handleRoleChange = async (newRole: 'admin' | 'usuario' | 'socio' | 'staff') => {
    if (!selectedUser) return;
    setSavingRole(true);
    try {
      await updateDoc(doc(db, 'users', selectedUser.id), {
        role: newRole,
      });

      if (newRole === 'admin') {
        // Si lo promovió a admin, deja de aparecer en la lista de usuarios comunes
        setUsers((prev) => prev.filter((u) => u.id !== selectedUser.id));
        setSelectedUser(null);
        showToast('El usuario ahora es Administrador y fue movido al rol Admin.', 'success');
      } else {
        const updated: UserData = { ...selectedUser, role: newRole };
        setSelectedUser(updated);
        setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
        showToast(`Rol otorgado: ${newRole.toUpperCase()}`, 'success');
      }
    } catch (error) {
      console.error(error);
      showToast('Error al actualizar el rol en Firestore', 'error');
    } finally {
      setSavingRole(false);
    }
  };

  // =========================================================================
  // EJECUTAR ACCIÓN: DESACTIVAR (`inactivo: on`) O DAR DE BAJA (AUTH + FIRESTORE)
  // =========================================================================
  const executePendingAction = async () => {
    if (!pendingAction) return;
    const { type, user } = pendingAction;

    try {
      if (type === 'TOGGLE_STATUS') {
        const nextInactivo: 'on' | 'off' = user.inactivo === 'on' ? 'off' : 'on';
        const nextDeshabilitado = nextInactivo === 'on' ? 'On' : 'Off';

        // 1. Actualizar Firestore
        await updateDoc(doc(db, 'users', user.id), {
          inactivo: nextInactivo,
          deshabilitado: nextDeshabilitado,
        });

        // 2. Sincronizar bloqueo en Firebase Authentication vía Backend
        await apiFetch(`${API_BASE}/tienda/user/${user.id}/toggle-status`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ inactivo: nextInactivo }),
        }).catch(() =>
          apiFetch(`${API_BASE}/user-admin/toggle-status`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ uid: user.id, currentState: user.inactivo }),
          }).catch(() => null),
        );

        const updatedUser: UserData = {
          ...user,
          inactivo: nextInactivo,
          deshabilitado: nextDeshabilitado,
        };

        if (selectedUser?.id === user.id) setSelectedUser(updatedUser);
        setUsers((prev) => prev.map((u) => (u.id === user.id ? updatedUser : u)));

        showToast(
          nextInactivo === 'on'
            ? 'Cuenta desactivada'
            : 'Cuenta reactivada',
          'success',
        );
      } else if (type === 'DELETE_USER') {
        // 1. Eliminar en Backend (Firebase Authentication + Firestore) usando la ruta activa `/tienda/user/:uid` y `/user-admin/:uid`
        const queryEmail = encodeURIComponent(user.email || '');
        const [resTienda, resUserAdmin] = await Promise.all([
          apiFetch(`${API_BASE}/tienda/user/${user.id}?email=${queryEmail}`, {
            method: 'DELETE',
          }).catch(() => null),
          apiFetch(`${API_BASE}/user-admin/${user.id}`, {
            method: 'DELETE',
          }).catch(() => null),
        ]);

        // 2. Asegurar eliminación en Firestore y registrar en `users_bajas` (solo si user-admin no lo registró ya)
        await deleteDoc(doc(db, 'users', user.id)).catch(() => null);

        if (!resUserAdmin || !resUserAdmin.ok) {
          await addDoc(collection(db, 'users_bajas'), {
            uid: user.id,
            nombre: user.nombreCompleto || user.nombre,
            email: user.email,
            rut: user.rut,
            role: user.role,
            deletedAt: serverTimestamp(),
          }).catch(() => null);
        }

        setUsers((prev) => prev.filter((u) => u.id !== user.id));
        setDeletedCount((prev) => prev + 1);
        setDeletedDates((prev) => [...prev, new Date()]);
        if (selectedUser?.id === user.id) setSelectedUser(null);

        if ((resTienda && resTienda.ok) || (resUserAdmin && resUserAdmin.ok)) {
          showToast(
            'Usuario eliminado de Firestore y de Firebase Authentication.',
            'success',
          );
        } else {
          showToast(
            'Eliminado de Firestore. (Reinicia tu backend NestJS para que también borre de Auth).',
            'error',
          );
        }
      }
    } catch (err) {
      console.error(err);
      showToast('Ocurrió un error al ejecutar la acción.', 'error');
    } finally {
      setPendingAction(null);
    }
  };

  const startEditing = () => {
    if (!selectedUser) return;
    setEditForm({
      nombre: selectedUser.nombre || '',
      apellido: selectedUser.apellido || '',
      rut: selectedUser.rut || '',
      email: selectedUser.email || '',
      objetivo: selectedUser.objetivo || '',
      sucursalId: selectedUser.sucursalId || '',
      fechaNacimiento:
        selectedUser.fechaNacimiento !== 'No registrada'
          ? selectedUser.fechaNacimiento
          : '',
      estatura: selectedUser.medidas?.estatura || '',
      peso: selectedUser.medidas?.peso || '',
    });
    setIsEditing(true);
  };

  const saveEdit = async () => {
    if (!selectedUser) return;
    try {
      const branchObj = sucursales.find((s) => s.id === editForm.sucursalId);
      const sucursalNombre = branchObj
        ? branchObj.nombre
        : editForm.sucursalId
        ? `Sucursal #${editForm.sucursalId}`
        : 'Sin sucursal asignada';

      const newMedidas = {
        estatura: Number(editForm.estatura || 0),
        peso: Number(editForm.peso || 0),
      };

      const updatedPersonalizacion = {
        ...(selectedUser.rawPersonalizacion || {}),
        objetivo: editForm.objetivo,
        fechaNacimiento: editForm.fechaNacimiento,
        sucursal: editForm.sucursalId,
        medidas: newMedidas,
      };

      await updateDoc(doc(db, 'users', selectedUser.id), {
        nombre: editForm.nombre,
        apellido: editForm.apellido,
        rut: editForm.rut,
        email: editForm.email,
        objetivo: editForm.objetivo,
        sucursalId: editForm.sucursalId,
        personalizacion: updatedPersonalizacion,
      });

      const updatedUser: UserData = {
        ...selectedUser,
        nombre: editForm.nombre,
        apellido: editForm.apellido,
        nombreCompleto: `${editForm.nombre} ${editForm.apellido}`.trim(),
        rut: editForm.rut,
        email: editForm.email,
        objetivo: editForm.objetivo,
        sucursalId: editForm.sucursalId,
        sucursalNombre,
        sucursalComuna: branchObj?.comuna || selectedUser.sucursalComuna,
        fechaNacimiento: editForm.fechaNacimiento || 'No registrada',
        medidas: newMedidas,
        rawPersonalizacion: updatedPersonalizacion,
      };

      setSelectedUser(updatedUser);
      setUsers((prev) => prev.map((u) => (u.id === updatedUser.id ? updatedUser : u)));
      setIsEditing(false);
      showToast('Expediente actualizado en Firestore', 'success');
    } catch (error) {
      console.error(error);
      showToast('Error al guardar cambios en Firestore', 'error');
    }
  };

  const getRoleBadgeClass = (role: string) => {
    switch (role) {
      case 'admin':
        return styles.roleAdmin;
      case 'staff':
        return styles.roleStaff;
      case 'socio':
        return styles.roleSocio;
      default:
        return styles.roleUsuario;
    }
  };

  const calculateBMI = (estaturaCm?: number, pesoKg?: number) => {
    if (!estaturaCm || !pesoKg || estaturaCm <= 0 || pesoKg <= 0) return null;
    const heightM = estaturaCm / 100;
    return (pesoKg / (heightM * heightM)).toFixed(1);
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
              <span className={styles.greetingSub}>Módulo de Comunidad y Accesos</span>
              <h1 className={styles.greetingTitle}>Gestión Avanzada de Usuarios</h1>
            </div>
          </div>

          <div className={styles.headerControls}>
            <button
              type="button"
              onClick={loadAllData}
              className={styles.refreshBtn}
              title="Recargar datos de Firestore"
            >
              <FiRefreshCw size={15} /> Actualizar
            </button>
            <div className={styles.periodSelectWrap}>
              <FancySelect
                size="sm"
                align="right"
                menuMinWidth={200}
                ariaLabel="Periodo"
                icon={<FiCalendar size={14} />}
                value={period}
                onChange={setPeriod}
                options={Object.entries(PERIOD_LABELS).map(([value, label]) => ({ value, label, text: label }))}
              />
            </div>
          </div>
        </header>

        <main className={`${styles.dashboardContent} fg-page-enter`}>
          {/* 1. KPIs INTERACTIVOS + 2. GRÁFICO (igual que el dashboard) */}
          <KpiGrid defs={userKpis} pin={pin} loading={loading && users.length === 0} />

          <KpiChartPanel
            defs={userKpis}
            pin={pin}
            period={period}
            icon={FiActivity}
            loading={loading && users.length === 0}
            emptyText="No hay registros en este periodo."
          />

          {/* 3. BARRA DE BÚSQUEDA Y FILTROS ROBUSTOS */}
          <section className={styles.filterPanel}>
            <div className={styles.searchBarRow}>
              <div className={styles.inputWrapper}>
                <FiSearch color="var(--fg-gold-text)" size={17} />
                <input
                  type="text"
                  placeholder="Buscar por nombre, apellido, RUT o correo electrónico..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className={styles.searchInput}
                />
                {searchTerm && (
                  <button
                    type="button"
                    onClick={() => setSearchTerm('')}
                    className={styles.clearBtn}
                  >
                    ✕
                  </button>
                )}
              </div>

              <div className={styles.resultsCounter}>
                Mostrando <strong>{filteredUsers.length}</strong> de <strong>{users.length}</strong>{' '}
                usuarios
              </div>
            </div>

            <div className={styles.filtersGrid}>
              <div className={styles.filterItem}>
                <label>
                  <FiMapPin size={12} /> Sucursal
                </label>
                <FancySelect
                  size="sm"
                  value={branchFilter}
                  onChange={(v) => setBranchFilter(v)}
                  options={[
                    { value: 'ALL', label: 'Todas las sucursales', text: 'Todas las sucursales' },
                    ...sucursales.map((s) => ({ value: String(s.id), label: <>{s.nombre} {s.comuna ? `(${s.comuna})` : ''}</> })),
                    { value: 'UNASSIGNED', label: 'Sin sucursal asignada', text: 'Sin sucursal asignada' },
                  ]}
                />
              </div>

              <div className={styles.filterItem}>
                <label>
                  <FiCreditCard size={12} /> Membresía
                </label>
                <FancySelect
                  size="sm"
                  value={membershipFilter}
                  onChange={(v) => setMembershipFilter(v)}
                  options={[
                    { value: 'ALL', label: 'Todas (Con y Sin Plan)', text: 'Todas (Con y Sin Plan)' },
                    { value: 'ACTIVE', label: '✅ Con Membresía Activa', text: '✅ Con Membresía Activa' },
                    { value: 'NONE', label: '❌ Sin Membresía Activa', text: '❌ Sin Membresía Activa' },
                    ...membresias.map((m) => ({ value: String(m.name), label: <>Plan: {m.name}</> })),
                  ]}
                />
              </div>

              <div className={styles.filterItem}>
                <label>
                  <FiShield size={12} /> Rol / Perfil
                </label>
                <FancySelect
                  size="sm"
                  value={roleFilter}
                  onChange={(v) => setRoleFilter(v)}
                  options={[
                    { value: 'ALL', label: 'Todos (Socios, Staff, Usuarios)', text: 'Todos (Socios, Staff, Usuarios)' },
                    { value: 'socio', label: 'Socio', text: 'Socio' },
                    { value: 'staff', label: 'Staff', text: 'Staff' },
                    { value: 'usuario', label: 'Usuario', text: 'Usuario' },
                  ]}
                />
              </div>

              <div className={styles.filterItem}>
                <label>
                  <FiPower size={12} /> Estado de Cuenta
                </label>
                <FancySelect
                  size="sm"
                  value={statusFilter}
                  onChange={(v) => setStatusFilter(v)}
                  options={[
                    { value: 'ALL', label: 'Todos los estados', text: 'Todos los estados' },
                    { value: 'ACTIVE', label: 'Cuentas Activas', text: 'Cuentas Activas' },
                    { value: 'INACTIVE', label: 'Inactivas', text: 'Inactivas' },
                  ]}
                />
              </div>
            </div>
          </section>

          {/* 4. LISTA DE USUARIOS */}
          <div className={styles.listContainer}>
            {loading ? (
              <SkeletonRows rows={7} />
            ) : filteredUsers.length === 0 ? (
              <p className={styles.noResults}>
                No se encontraron usuarios con los filtros seleccionados.
              </p>
            ) : (
              filteredUsers.map((user) => (
                <div key={user.id} className={styles.userRow}>
                  <div className={styles.userData}>
                    <div className={styles.avatar}>
                      {user.profilePic ? (
                        <img src={user.profilePic} alt={user.nombre} />
                      ) : (
                        <div className={styles.avatarPlaceholder}>
                          {user.nombre?.charAt(0)?.toUpperCase() || 'U'}
                        </div>
                      )}
                    </div>

                    <div className={styles.userInfo}>
                      <div className={styles.nameHeaderRow}>
                        <span className={styles.name}>{user.nombreCompleto || user.nombre}</span>
                        <span className={`${styles.roleBadge} ${getRoleBadgeClass(user.role)}`}>
                          {user.role.toUpperCase()}
                        </span>
                        {user.inactivo === 'on' && (
                          <span className={styles.badgeDisabled}></span>
                        )}
                      </div>

                      <div className={styles.metaRow}>
                        <span className={styles.rut}>RUT: {user.rut}</span>
                        <span>•</span>
                        <span className={styles.email}>{user.email}</span>
                      </div>

                      <div className={styles.pillsRow}>
                        <span
                          className={
                            user.hasActivePlan ? styles.planBadgeActive : styles.planBadgeNone
                          }
                        >
                          <FiCreditCard size={11} /> {user.planName}
                        </span>
                        <span className={styles.branchBadge}>
                          <FiMapPin size={11} /> {user.sucursalNombre}
                        </span>
                        <span className={styles.tenureBadge}>
                          <FiCalendar size={11} /> Registro: {user.fechaRegistroStr}
                        </span>
                      </div>
                    </div>
                  </div>

                  <button
                    className={styles.viewButton}
                    onClick={() => {
                      setSelectedUser(user);
                      setIsEditing(false);
                    }}
                  >
                    VER EXPEDIENTE
                  </button>
                </div>
              ))
            )}
          </div>
        </main>
      </div>

      {/* =================================================================
          5. MODAL DE EXPEDIENTE COMPLETO DEL USUARIO
         ================================================================= */}
      {selectedUser && (
        <div className={styles.modalOverlay} onClick={() => setSelectedUser(null)}>
          <div className={styles.modalContentWide} onClick={(e) => e.stopPropagation()}>
            <div className={styles.modalHeader}>
              <div className={styles.modalHeaderTitle}>
                <FiUsers color="var(--fg-gold-text)" size={18} />
                <span>Expediente Integral del Usuario</span>
              </div>
              <button onClick={() => setSelectedUser(null)} className={styles.closeModalBtn}>
                ✕
              </button>
            </div>

            <div className={styles.modalBodyGrid}>
              {/* COLUMNA IZQUIERDA */}
              <div className={styles.modalLeftCol}>
                <div className={styles.modalAvatarContainer}>
                  {selectedUser.profilePic ? (
                    <img src={selectedUser.profilePic} className={styles.bigAvatar} alt="Avatar" />
                  ) : (
                    <div className={styles.bigAvatarPlaceholder}>
                      {selectedUser.nombre?.charAt(0)?.toUpperCase() || 'U'}
                    </div>
                  )}
                </div>

                <h2 className={styles.modalName}>
                  {selectedUser.nombreCompleto || selectedUser.nombre}
                </h2>
                <span className={styles.modalRutTag}>RUT: {selectedUser.rut || 'S/R'}</span>
                <span className={styles.modalEmailText}>{selectedUser.email}</span>

                <div className={styles.statusChipRow}>
                  <span
                    className={
                      selectedUser.inactivo === 'on'
                        ? styles.statusChipInactive
                        : styles.statusChipActive
                    }
                  >
                    ●{' '}
                    {selectedUser.inactivo === 'on'
                      ? 'Cuenta Inactiva'
                      : 'Cuenta Activa'}
                  </span>
                </div>

                {/* SPINNER PARA OTORGAR ROL */}
                <div className={styles.roleControlBox}>
                  <label>
                    <FiShield size={13} /> Otorgar Rol en Plataforma
                  </label>
                  <FancySelect
                    size="sm"
                    value={selectedUser.role}
                    onChange={(v) => handleRoleChange(
                        v as 'admin' | 'usuario' | 'socio' | 'staff',
                      )}
                    disabled={savingRole}
                    options={[
                      { value: 'usuario', label: 'Usuario (Estándar)', text: 'Usuario (Estándar)' },
                      { value: 'socio', label: 'Socio (Miembro Gimnasio)', text: 'Socio (Miembro Gimnasio)' },
                      { value: 'staff', label: 'Staff (Entrenador)', text: 'Staff (Entrenador)' },
                      { value: 'admin', label: 'Administrador (Control Total)', text: 'Administrador (Control Total)' },
                    ]}
                  />
                </div>

                {/* BOTONES DE ACCIÓN */}
                <div className={styles.modalActions}>
                  <button className={styles.editButton} onClick={startEditing}>
                    <FiEdit3 size={15} /> Editar Expediente
                  </button>

                  <button
                    className={
                      selectedUser.inactivo === 'on' ? styles.activateBtn : styles.disableBtn
                    }
                    onClick={() =>
                      setPendingAction({ type: 'TOGGLE_STATUS', user: selectedUser })
                    }
                  >
                    <FiPower size={15} />
                    {selectedUser.inactivo === 'on'
                      ? 'Reactivar Cuenta'
                      : 'Desactivar Cuenta'}
                  </button>

                  <button
                    className={styles.deleteBtn}
                    onClick={() =>
                      setPendingAction({ type: 'DELETE_USER', user: selectedUser })
                    }
                  >
                    <FiTrash2 size={15} /> Dar de Baja 
                  </button>
                </div>
              </div>

              {/* COLUMNA DERECHA */}
              <div className={styles.modalRightCol}>
                {isEditing ? (
                  <div className={styles.editFormContainer}>
                    <h3 className={styles.editFormTitle}>Editar Información del Usuario</h3>

                    <div className={styles.editGrid2}>
                      <div className={styles.editField}>
                        <label>Nombre</label>
                        <input
                          className={styles.editInput}
                          value={editForm.nombre}
                          onChange={(e) => setEditForm({ ...editForm, nombre: e.target.value })}
                        />
                      </div>
                      <div className={styles.editField}>
                        <label>Apellido</label>
                        <input
                          className={styles.editInput}
                          value={editForm.apellido}
                          onChange={(e) => setEditForm({ ...editForm, apellido: e.target.value })}
                        />
                      </div>
                      <div className={styles.editField}>
                        <label>RUT</label>
                        <input
                          className={styles.editInput}
                          value={editForm.rut}
                          onChange={(e) => setEditForm({ ...editForm, rut: e.target.value })}
                        />
                      </div>
                      <div className={styles.editField}>
                        <label>Correo Electrónico</label>
                        <input
                          className={styles.editInput}
                          value={editForm.email}
                          onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                        />
                      </div>
                      <div className={styles.editField}>
                        <label>Sucursal Asignada</label>
                        <FancySelect
                          size="md"
                          value={editForm.sucursalId}
                          onChange={(v) => setEditForm({ ...editForm, sucursalId: v })}
                          options={[
                            { value: '', label: 'Sin sucursal', text: 'Sin sucursal' },
                            ...sucursales.map((s) => ({ value: String(s.id), label: <>{s.nombre} {s.comuna ? `(${s.comuna})` : ''}</> })),
                          ]}
                        />
                      </div>
                      <div className={styles.editField}>
                        <label>Fecha de Nacimiento</label>
                        <input
                          type="date"
                          className={styles.editInput}
                          value={editForm.fechaNacimiento}
                          onChange={(e) =>
                            setEditForm({ ...editForm, fechaNacimiento: e.target.value })
                          }
                        />
                      </div>
                      <div className={styles.editField}>
                        <label>Estatura (cm)</label>
                        <input
                          type="number"
                          className={styles.editInput}
                          value={editForm.estatura}
                          onChange={(e) =>
                            setEditForm({
                              ...editForm,
                              estatura: e.target.value ? Number(e.target.value) : '',
                            })
                          }
                        />
                      </div>
                      <div className={styles.editField}>
                        <label>Peso (kg)</label>
                        <input
                          type="number"
                          className={styles.editInput}
                          value={editForm.peso}
                          onChange={(e) =>
                            setEditForm({
                              ...editForm,
                              peso: e.target.value ? Number(e.target.value) : '',
                            })
                          }
                        />
                      </div>
                    </div>

                    <div className={styles.editField}>
                      <label>Objetivo Deportivo</label>
                      <input
                        className={styles.editInput}
                        value={editForm.objetivo}
                        onChange={(e) => setEditForm({ ...editForm, objetivo: e.target.value })}
                      />
                    </div>

                    <div className={styles.editActions}>
                      <button className={styles.saveBtn} onClick={saveEdit}>
                        <FiSave /> Guardar Cambios
                      </button>
                      <button className={styles.cancelBtn} onClick={() => setIsEditing(false)}>
                        <FiX /> Cancelar
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    {/* BLOQUE 1: SUCURSAL Y MEMBRESÍA */}
                    <div className={styles.detailCardSection}>
                      <h4 className={styles.detailSectionTitle}>
                        <FiCreditCard color="var(--fg-gold-text)" /> Sucursal y Membresía Activa
                      </h4>
                      <div className={styles.detailGrid2}>
                        <div className={styles.detailBox}>
                          <span>Sucursal (personalizacion.sucursal)</span>
                          <strong>{selectedUser.sucursalNombre}</strong>
                          <small>
                            {selectedUser.sucursalComuna
                              ? `Comuna: ${selectedUser.sucursalComuna}`
                              : `ID Sede: ${selectedUser.sucursalId || 'N/A'}`}
                          </small>
                        </div>
                        <div className={styles.detailBox}>
                          <span>Plan / Membresía</span>
                          <strong
                            style={{
                              color: selectedUser.hasActivePlan ? 'var(--fgt-text-34d399)' : 'var(--fgt-text-f87171)',
                            }}
                          >
                            {selectedUser.planName}
                          </strong>
                          <small>Vence: {selectedUser.vencimiento}</small>
                        </div>
                      </div>
                    </div>

                    {/* BLOQUE 2: ESTADÍSTICAS FÍSICAS */}
                    <div className={styles.detailCardSection}>
                      <h4 className={styles.detailSectionTitle}>
                        <FiActivity color="var(--fg-gold-text)" /> Estadísticas Físicas y Objetivo
                      </h4>
                      <div className={styles.detailGrid3}>
                        <div className={styles.detailBox}>
                          <span>Estatura</span>
                          <strong>
                            {selectedUser.medidas?.estatura
                              ? `${selectedUser.medidas.estatura} cm`
                              : 'No registrada'}
                          </strong>
                        </div>
                        <div className={styles.detailBox}>
                          <span>Peso Corporal</span>
                          <strong>
                            {selectedUser.medidas?.peso
                              ? `${selectedUser.medidas.peso} kg`
                              : 'No registrado'}
                          </strong>
                        </div>
                        <div className={styles.detailBox}>
                          <span>IMC Calculado</span>
                          <strong style={{ color: 'var(--fg-gold-text)' }}>
                            {calculateBMI(
                              selectedUser.medidas?.estatura,
                              selectedUser.medidas?.peso,
                            ) || 'S/D'}
                          </strong>
                        </div>
                      </div>
                      <div className={styles.detailBox} style={{ marginTop: '10px' }}>
                        <span>Objetivo (personalizacion.objetivo)</span>
                        <strong>{selectedUser.objetivo}</strong>
                      </div>
                    </div>

                    {/* BLOQUE 3: ANTIGÜEDAD Y FECHA DE NACIMIENTO */}
                    <div className={styles.detailCardSection}>
                      <h4 className={styles.detailSectionTitle}>
                        <FiCalendar color="var(--fg-gold-text)" /> Antigüedad y Fecha de Nacimiento
                      </h4>
                      <div className={styles.detailGrid2}>
                        <div className={styles.detailBox}>
                          <span>Fecha de Registro (fechaRegistro)</span>
                          <strong>{selectedUser.fechaRegistroStr}</strong>
                          <small style={{ color: 'var(--fg-gold-text)' }}>
                            Antigüedad: {getTenureText(selectedUser.fechaRegistroDate)}
                          </small>
                        </div>
                        <div className={styles.detailBox}>
                          <span>Fecha de Nacimiento</span>
                          <strong>{selectedUser.fechaNacimiento}</strong>
                          <small>UID: {selectedUser.id.slice(0, 14)}...</small>
                        </div>
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>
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

      {pendingAction && (
        <div className={styles.confirmOverlay}>
          <div className={styles.confirmCard}>
            <h3 style={{ marginTop: 0, color: 'var(--fg-text)' }}>
              {pendingAction.type === 'DELETE_USER'
                ? '⚠️ Dar de Baja Usuario'
                : 'Confirmar Estado de Cuenta'}
            </h3>
            <p style={{ color: 'var(--fg-text-muted)', marginBottom: '1.5rem', lineHeight: '1.5' }}>
              {pendingAction.type === 'DELETE_USER'
                ? `¿Estás seguro de DAR DE BAJA permanentemente a ${pendingAction.user.nombreCompleto}? Se eliminará de Firestore y de Firebase Authentication.`
                : pendingAction.user.inactivo === 'on'
                ? `¿Deseas reactivar la cuenta de ${pendingAction.user.nombreCompleto} ?`
                : `¿Deseas desactivar la cuenta de ${pendingAction.user.nombreCompleto}? Se guardará el campo "inactivo: on".`}
            </p>
            <div style={{ display: 'flex', gap: '10px', justifyContent: 'center' }}>
              <button
                onClick={() => setPendingAction(null)}
                className={styles.confirmCancelBtn}
              >
                Cancelar
              </button>
              <button
                onClick={executePendingAction}
                className={
                  pendingAction.type === 'DELETE_USER'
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