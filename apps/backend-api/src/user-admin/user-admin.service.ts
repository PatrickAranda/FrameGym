// apps/backend-api/src/user-admin/user-admin.service.ts

import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import * as admin from 'firebase-admin';

@Injectable()
export class UserAdminService {
  private db = admin.firestore();
  private auth = admin.auth();

  private parseFirestoreDate(raw: any): Date | null {
    if (!raw) return null;
    if (raw instanceof Date) return isNaN(raw.getTime()) ? null : raw;
    if (raw._seconds) return new Date(raw._seconds * 1000);
    if (typeof raw.toDate === 'function') return raw.toDate();
    if (typeof raw === 'string' || typeof raw === 'number') {
      const parsed = new Date(raw);
      if (!isNaN(parsed.getTime())) return parsed;
    }
    return null;
  }

  /**
   * Obtiene catálogos de Sucursales y Membresías para alimentar los filtros y el modal
   */
  async getFilterCatalogs() {
    try {
      const [sucSnap, memSnap] = await Promise.all([
        this.db.collection('sucursales').get(),
        this.db.collection('membresias').get(),
      ]);

      const sucursales = sucSnap.docs.map((doc) => {
        const d = doc.data();
        return {
          id: doc.id,
          nombre: d.Nombre || d.nombre || 'Sede FrameGym',
          comuna: d.Comuna || d.comuna || '',
          direccion: d.Dirección || d.direccion || '',
        };
      });

      const membresias = memSnap.docs.map((doc) => {
        const d = doc.data();
        return {
          id: doc.id,
          name: d.name || d.nombre || doc.id,
          price: Number(d.price || d.precio || 0),
        };
      });

      return { sucursales, membresias };
    } catch (error) {
      console.error('Error obteniendo catálogos de filtro:', error);
      return { sucursales: [], membresias: [] };
    }
  }

  /**
   * Obtiene la lista completa y enriquecida de usuarios cruzando Sucursales, Membresías y Auth
   */
  async getAllUsers() {
    try {
      const [snapshot, sucSnap, memSnap, authListResult] = await Promise.all([
        this.db.collection('users').get(),
        this.db.collection('sucursales').get(),
        this.db.collection('membresias').get(),
        this.auth.listUsers(1000).catch(() => ({ users: [] as admin.auth.UserRecord[] })),
      ]);

      if (snapshot.empty) return [];

      // Mapa de sucursales
      const branchesMap: Record<string, { id: string; nombre: string; comuna: string }> = {};
      sucSnap.docs.forEach((doc) => {
        const d = doc.data();
        branchesMap[doc.id] = {
          id: doc.id,
          nombre: d.Nombre || d.nombre || 'Sede FrameGym',
          comuna: d.Comuna || d.comuna || '',
        };
      });

      // Mapa de membresías
      const plansMap: Record<string, string> = {};
      memSnap.docs.forEach((doc) => {
        const d = doc.data();
        plansMap[doc.id] = d.name || d.nombre || doc.id;
      });

      // Mapa de fechas de creación desde Firebase Auth (respaldo si falta FechaRegistro)
      const authCreationMap: Record<string, string> = {};
      authListResult.users.forEach((u) => {
        if (u.metadata?.creationTime) {
          authCreationMap[u.uid] = new Date(u.metadata.creationTime).toISOString();
        }
      });

      const users: any[] = [];

      snapshot.forEach((doc) => {
        const data = doc.data();

        const nombre =
          data.nombre ||
          data.profile?.nombre ||
          data.personalizacion?.nombre ||
          'Sin Nombre';
        const apellido =
          data.apellido || data.profile?.apellido || data.personalizacion?.apellido || '';
        const email = data.email || data.profile?.email || '';
        const rut = data.rut || data.profile?.rut || data.personalizacion?.rut || 'S/R';
        const photoUrl = data.profile?.photoUrl || data.photoUrl || '';
        const objetivo =
          data.objetivo || data.personalizacion?.objetivo || 'Sin objetivo definido';

        const rawMedidas = data.medidas || data.personalizacion?.medidas || null;
        const medidas = rawMedidas
          ? {
              estatura: Number(rawMedidas.estatura || rawMedidas.altura || 0),
              peso: Number(rawMedidas.peso || 0),
            }
          : null;

        const fechaNacimiento =
          data.fechaNacimiento ||
          data.personalizacion?.fechaNacimiento ||
          data.profile?.fechaNacimiento ||
          null;

        // Fecha de antigüedad (FechaRegistro priorizada)
        const parsedFechaReg =
          this.parseFirestoreDate(data.FechaRegistro) ||
          this.parseFirestoreDate(data.fechaRegistro) ||
          this.parseFirestoreDate(data.createdAt);

        const fechaRegistroISO = parsedFechaReg
          ? parsedFechaReg.toISOString()
          : authCreationMap[doc.id] || null;

        // Sucursal asignada
        const rawBranchId =
          data.sucursalId ||
          data.sedeId ||
          data.personalizacion?.sucursalId ||
          data.branchId ||
          '';
        let sucursalNombre = data.sucursalNombre || data.sede || 'Sin sucursal asignada';
        let sucursalComuna = data.comuna || '';

        if (rawBranchId && branchesMap[rawBranchId]) {
          sucursalNombre = branchesMap[rawBranchId].nombre;
          sucursalComuna = branchesMap[rawBranchId].comuna;
        } else if (data.comuna) {
          const foundByComuna = Object.values(branchesMap).find(
            (b) => b.comuna.toLowerCase() === String(data.comuna).toLowerCase(),
          );
          if (foundByComuna) {
            sucursalNombre = foundByComuna.nombre;
            sucursalComuna = foundByComuna.comuna;
          }
        }

        // Membresía y vencimiento
        const rawPlanName =
          data.planName ||
          (data.planId && plansMap[data.planId]) ||
          data.membresia ||
          data.plan ||
          'SIN PLAN ACTIVO';

        const hasActivePlan =
          Boolean(rawPlanName) &&
          String(rawPlanName).toUpperCase().trim() !== 'SIN PLAN ACTIVO' &&
          String(rawPlanName).toUpperCase().trim() !== 'NINGUNO';

        const parsedVenc =
          this.parseFirestoreDate(data.vencimiento) ||
          this.parseFirestoreDate(data.planExpiresAt) ||
          this.parseFirestoreDate(data.fechaVencimiento);

        const vencimientoStr = parsedVenc
          ? parsedVenc.toLocaleDateString('es-CL')
          : typeof data.vencimiento === 'string' && data.vencimiento.trim() !== ''
          ? data.vencimiento
          : hasActivePlan
          ? 'Vigente (Mensual)'
          : 'Sin vencimiento';

        // Estado inactivo ("on" | "off")
        const isInactivo =
          String(data.inactivo || '').toLowerCase() === 'on' ||
          String(data.deshabilitado || '').toLowerCase() === 'on';

        // Rol normalizado (admin, socio, staff, usuario)
        const rawRole = String(data.role || 'usuario').toLowerCase().trim();
        const role =
          rawRole === 'user'
            ? 'usuario'
            : ['admin', 'administrador', 'socio', 'staff', 'usuario'].includes(rawRole)
            ? rawRole === 'administrador'
              ? 'admin'
              : rawRole
            : 'usuario';

        users.push({
          id: doc.id,
          nombre,
          apellido,
          nombreCompleto: `${nombre} ${apellido}`.trim(),
          email,
          rut,
          profilePic: photoUrl,
          role,
          inactivo: isInactivo ? 'on' : 'off',
          deshabilitado: isInactivo ? 'On' : 'Off',
          sucursalId: rawBranchId,
          sucursalNombre,
          sucursalComuna,
          planName: hasActivePlan ? String(rawPlanName).toUpperCase() : 'SIN PLAN ACTIVO',
          hasActivePlan,
          vencimiento: vencimientoStr,
          objetivo,
          medidas,
          fechaNacimiento,
          FechaRegistro: fechaRegistroISO,
        });
      });

      return users;
    } catch (error) {
      console.error('Error fetching users:', error);
      throw new HttpException(
        'Error al obtener usuarios del servidor',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  /**
   * Métricas y Gráfico de Ingreso de Usuarios por periodo (7d, 30d, 90d, 1y)
   */
  async getUserMetrics(period: string = '30d') {
    let days = 30;
    if (period === '7d') days = 7;
    else if (period === '30d') days = 30;
    else if (period === '90d') days = 90;
    else if (period === '1y') days = 365;

    const now = new Date();
    const cutoffDate = new Date();
    cutoffDate.setDate(now.getDate() - days);

    const [usersList, bajasSnap] = await Promise.all([
      this.getAllUsers(),
      this.db.collection('users_bajas').get(),
    ]);

    const totalUsers = usersList.length;
    const activeMembers = usersList.filter((u) => u.hasActivePlan).length;
    const inactiveUsersCount = usersList.filter((u) => u.inactivo === 'on').length;
    const deletedUsersCount = bajasSnap.size;

    // Construir serie temporal para el gráfico SVG (6 puntos en el rango seleccionado)
    const step = Math.max(1, Math.floor(days / 5));
    const buckets: { label: string; start: Date; end: Date; count: number }[] = [];

    for (let i = 5; i >= 0; i--) {
      const endPoint = new Date(now);
      endPoint.setDate(now.getDate() - i * step);
      endPoint.setHours(23, 59, 59, 999);

      const startPoint = new Date(endPoint);
      startPoint.setDate(endPoint.getDate() - step + 1);
      startPoint.setHours(0, 0, 0, 0);

      const label = endPoint.toLocaleDateString('es-CL', {
        day: 'numeric',
        month: 'short',
      });

      buckets.push({ label, start: startPoint, end: endPoint, count: 0 });
    }

    let newUsersInPeriod = 0;

    usersList.forEach((u) => {
      const regDate = u.FechaRegistro ? new Date(u.FechaRegistro) : null;
      if (!regDate || isNaN(regDate.getTime())) return;

      if (regDate >= cutoffDate) {
        newUsersInPeriod++;
      }

      for (const b of buckets) {
        if (regDate >= b.start && regDate <= b.end) {
          b.count++;
          break;
        }
      }
    });

    const chartData = buckets.map((b) => ({
      label: b.label,
      value: b.count,
    }));

    return {
      totalUsers,
      newUsersInPeriod,
      activeMembers,
      inactiveUsersCount,
      deletedUsersCount,
      chartData,
    };
  }

  /**
   * Cambia el estado de la cuenta (inactivo: "on" / "off") en Firestore y bloquea/desbloquea en Firebase Auth
   */
  async toggleUserStatus(uid: string, currentState?: string) {
    try {
      const userRef = this.db.collection('users').doc(uid);
      const snap = await userRef.get();
      if (!snap.exists) {
        throw new HttpException('Usuario no encontrado', HttpStatus.NOT_FOUND);
      }

      const data = snap.data() || {};
      const currentlyInactive =
        currentState !== undefined
          ? String(currentState).toLowerCase() === 'on'
          : String(data.inactivo || data.deshabilitado || '').toLowerCase() === 'on';

      const nextInactivo = currentlyInactive ? 'off' : 'on';
      const nextDeshabilitado = currentlyInactive ? 'Off' : 'On';
      const isDisabled = nextInactivo === 'on';

      await userRef.update({
        inactivo: nextInactivo,
        deshabilitado: nextDeshabilitado,
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      });

      try {
        await this.auth.updateUser(uid, { disabled: isDisabled });
      } catch (authErr) {
        console.warn(`Aviso al actualizar estado en Firebase Auth para ${uid}:`, authErr);
      }

      return {
        message: `Cuenta ${isDisabled ? 'desactivada (inactivo: on)' : 'reactivada'} con éxito`,
        inactivo: nextInactivo,
        newState: nextDeshabilitado,
      };
    } catch (error) {
      console.error('Error toggling status:', error);
      throw new HttpException(
        'Error al cambiar estado del usuario',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  /**
   * Otorga rol al usuario (admin, usuario, socio, staff)
   */
  async updateUserRole(uid: string, role: 'admin' | 'usuario' | 'socio' | 'staff') {
    try {
      const validRoles = ['admin', 'usuario', 'socio', 'staff'];
      const cleanRole = validRoles.includes(role) ? role : 'usuario';

      await this.db.collection('users').doc(uid).update({
        role: cleanRole,
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      });

      return {
        success: true,
        role: cleanRole,
        message: `Rol actualizado a ${cleanRole.toUpperCase()}`,
      };
    } catch (error) {
      console.error('Error actualizando rol:', error);
      throw new HttpException('No se pudo actualizar el rol', HttpStatus.INTERNAL_SERVER_ERROR);
    }
  }

  /**
   * Actualiza datos generales, físicos, sucursal y fecha de registro del usuario
   */
  async updateUserDetails(uid: string, body: any) {
    try {
      const userRef = this.db.collection('users').doc(uid);
      const snap = await userRef.get();
      if (!snap.exists) {
        throw new HttpException('Usuario no encontrado', HttpStatus.NOT_FOUND);
      }

      const currentData = snap.data() || {};
      const payload: any = {
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      };

      if (body.nombre !== undefined) payload.nombre = body.nombre;
      if (body.rut !== undefined) payload.rut = body.rut;
      if (body.email !== undefined) payload.email = body.email;
      if (body.objetivo !== undefined) payload.objetivo = body.objetivo;
      if (body.role !== undefined) payload.role = body.role;
      if (body.sucursalId !== undefined) payload.sucursalId = body.sucursalId;
      if (body.sucursalNombre !== undefined) payload.sucursalNombre = body.sucursalNombre;
      if (body.fechaNacimiento !== undefined) payload.fechaNacimiento = body.fechaNacimiento;
      if (body.FechaRegistro !== undefined) payload.FechaRegistro = body.FechaRegistro;

      if (body.medidas) {
        payload.medidas = {
          estatura: Number(body.medidas.estatura || 0),
          peso: Number(body.medidas.peso || 0),
        };
        payload.personalizacion = {
          ...(currentData.personalizacion || {}),
          objetivo: body.objetivo ?? currentData.personalizacion?.objetivo ?? '',
          fechaNacimiento:
            body.fechaNacimiento ?? currentData.personalizacion?.fechaNacimiento ?? null,
          medidas: payload.medidas,
        };
      }

      await userRef.update(payload);
      return { success: true, message: 'Expediente del usuario actualizado' };
    } catch (error) {
      console.error('Error actualizando datos de usuario:', error);
      throw new HttpException('Error al guardar cambios', HttpStatus.INTERNAL_SERVER_ERROR);
    }
  }

  /**
   * Da de baja a un usuario: registra en `users_bajas` para la métrica y lo elimina de Firebase Auth y Firestore
   */
  async deleteUser(uid: string) {
    try {
      const userRef = this.db.collection('users').doc(uid);
      const snap = await userRef.get();
      const userData = snap.exists ? snap.data() : {};

      // 1. Registrar la baja para la métrica histórica del panel
      await this.db.collection('users_bajas').add({
        uid,
        nombre: userData?.nombre || 'Usuario',
        email: userData?.email || '',
        rut: userData?.rut || '',
        role: userData?.role || 'usuario',
        deletedAt: admin.firestore.FieldValue.serverTimestamp(),
      });

      // 2. Eliminar de Firebase Authentication (si existe en Auth)
      try {
        await this.auth.deleteUser(uid);
      } catch (authError: any) {
        if (authError?.code !== 'auth/user-not-found') {
          console.warn('Advertencia al borrar de Firebase Auth:', authError);
        }
      }

      // 3. Eliminar documento de Firestore
      await userRef.delete();

      return {
        success: true,
        message: 'Usuario dado de baja de Firestore y Firebase Authentication correctamente',
      };
    } catch (error) {
      console.error('Error deleting user:', error);
      throw new HttpException('Error al dar de baja al usuario', HttpStatus.INTERNAL_SERVER_ERROR);
    }
  }

  async getRecentActivity() {
    try {
      const ordersSnap = await this.db
        .collection('orders')
        .orderBy('createdAt', 'desc')
        .limit(10)
        .get();
      const ordersActivities = ordersSnap.docs.map((doc) => {
        const d = doc.data();
        const orderDate = this.parseFirestoreDate(d.createdAt) || new Date();
        const isPickup = d.deliveryMethod === 'pickup';
        const actionText = isPickup
          ? `Pedido #${d.invoiceFolio || 'NUEVO'} (Punto de Retiro en Sucursal)`
          : `Pedido #${d.invoiceFolio || 'NUEVO'} (Despacho a Domicilio)`;

        return {
          id: doc.id,
          name: d.customerName || d.customerEmail || 'Cliente FrameGym',
          action: actionText,
          type: 'order',
          date: orderDate,
        };
      });

      return ordersActivities.slice(0, 6);
    } catch (error) {
      return [];
    }
  }
}