// apps/backend-api/src/membership/membership.service.ts
import 'multer';
import {
  Injectable,
  InternalServerErrorException,
  BadRequestException,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import * as admin from 'firebase-admin';
import { Firestore, getFirestore } from 'firebase-admin/firestore';
import { v2 as cloudinary } from 'cloudinary';
import PDFDocument from 'pdfkit';
import * as QRCode from 'qrcode';
import { MailService } from '../mail/mail.service';
import {
  membershipCancelledEmail,
  membershipExpiringEmail,
  membershipPurchaseEmail,
  membershipTicketUpdateEmail,
} from '../mail/mail-templates';
import { GoogleGenerativeAI } from '@google/generative-ai';
import {
  PlanDto,
  MembershipResponseDto,
  SubscribeDto,
  PaymentHistoryItemDto,
  UpcomingChargeDto,
  SavedCardDto,
} from './dto/membership.dto';
import {
  isFirestoreQuotaError,
  markFirestoreQuotaExceeded,
} from '../common/firestore-quota';

@Injectable()
export class MembershipService implements OnModuleInit {
  private db: Firestore;

  constructor(private readonly mail: MailService) {
    this.db = getFirestore();
  }

  private expirationTimer?: NodeJS.Timeout;

  onModuleInit() {
    // La revisión de vencimientos corre como máximo una vez al día. Antes leía
    // la colección `users` completa en cada arranque (cada recarga del modo
    // watch) y cada 12 h, lo que gastaba buena parte de la cuota diaria.
    if (process.env.DISABLE_EXPIRATION_JOB === 'true') return;

    // Primer intento 1 min después de arrancar para no competir con el arranque.
    setTimeout(() => void this.runDailyExpirationCheck(), 60 * 1000).unref();
    this.expirationTimer = setInterval(
      () => void this.runDailyExpirationCheck(),
      6 * 60 * 60 * 1000,
    );
    this.expirationTimer.unref();
  }

  private lastExpirationCheckDay: string | null = null;
  private expirationCheckBackoffUntil = 0;

  private async runDailyExpirationCheck() {
    const today = new Date().toISOString().split('T')[0];
    if (this.lastExpirationCheckDay === today) return;
    if (Date.now() < this.expirationCheckBackoffUntil) return;

    try {
      // Marca persistente: si otro arranque ya revisó hoy, no repetimos (1 lectura).
      const markerRef = this.db.collection('system').doc('jobs');
      const marker = await markerRef.get();
      if (marker.exists && marker.data()?.lastExpirationCheck === today) {
        this.lastExpirationCheckDay = today;
        return;
      }

      await this.checkAndNotifyExpiringMemberships();

      await markerRef.set({ lastExpirationCheck: today }, { merge: true });
      this.lastExpirationCheckDay = today;
    } catch (error) {
      if (isFirestoreQuotaError(error)) {
        markFirestoreQuotaExceeded('revisión automática de vencimientos');
        // Reintentamos en unas horas, sin llenar la consola de stack traces.
        this.expirationCheckBackoffUntil = Date.now() + 3 * 60 * 60 * 1000;
        return;
      }
      console.error(
        'Error en revisión automática de vencimientos:',
        (error as Error)?.message || error,
      );
    }
  }

  // =========================================================================
  // 🏛️ EMISIÓN BOLETA ELECTRÓNICA SII (DTE TIPO 39) PARA MEMBRESÍAS
  // =========================================================================
  private async emitirBoletaMembresiaSII(params: {
    folioInterno: string;
    customerRut?: string;
    customerName?: string;
    customerEmail?: string;
    planName: string;
    totalBruto: number;
  }) {
    const total = Math.round(Number(params.totalBruto || 0));
    const montoNeto = Math.round(total / 1.19);
    const montoIva = total - montoNeto;

    const rutEmisor = process.env.SII_EMISOR_RUT || '76.123.456-K';
    const razonSocialEmisor =
      process.env.SII_EMISOR_RAZON_SOCIAL ||
      'FRAMEGYM CENTRO DE ENTRENAMIENTO INTEGRAL SPA';
    const giroEmisor =
      process.env.SII_EMISOR_GIRO ||
      'CENTROS DE ACONDICIONAMIENTO FISICO Y DEPORTIVO';
    const direccionEmisor =
      process.env.SII_EMISOR_DIRECCION || 'AV. PRINCIPAL 1234, SANTIAGO';
    const resolucionNum = process.env.SII_RESOLUCION_NUMERO || '80';
    const resolucionFecha = process.env.SII_RESOLUCION_FECHA || '2014-08-22';
    const fechaEmision = new Date().toISOString().split('T')[0];

    const siiApiUrl = process.env.SII_API_URL;
    const siiApiKey = process.env.SII_API_KEY;

    if (siiApiUrl && siiApiKey) {
      try {
        const dtePayload = {
          response: ['PDF', 'FOLIO', 'TIMBRE'],
          dte: {
            Encabezado: {
              IdDoc: {
                TipoDTE: 39,
                Folio: Number(params.folioInterno),
                FchEmis: fechaEmision,
                IndServicio: 2,
                MedioPago: 'TBK',
              },
              Emisor: {
                RUTEmisor: rutEmisor.replace(/\./g, ''),
                RznSocEmisor: razonSocialEmisor,
                GiroEmisor: giroEmisor,
                DirOrigen: direccionEmisor,
                CmnaOrigen: 'Santiago',
              },
              Receptor: {
                RUTRecep:
                  params.customerRut && params.customerRut.includes('-')
                    ? params.customerRut.replace(/\./g, '')
                    : '66666666-6',
                RznSocRecep: params.customerName || 'SOCIO FRAMEGYM',
                Contacto: params.customerEmail || '',
              },
              Totales: {
                MntNeto: montoNeto,
                IVA: montoIva,
                MntTotal: total,
              },
            },
            Detalle: [
              {
                NroLinDet: 1,
                NmbItem: `Suscripción Membresía ${params.planName}`.slice(
                  0,
                  80,
                ),
                QtyItem: 1,
                PrcItem: total,
                MontoItem: total,
              },
            ],
          },
        };

        const response = await fetch(siiApiUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            apikey: siiApiKey,
            Authorization: `Bearer ${siiApiKey}`,
          },
          body: JSON.stringify(dtePayload),
        });

        if (response.ok) {
          const apiResult: any = await response.json();
          const remoteFolio = String(
            apiResult.FOLIO || apiResult.folio || params.folioInterno,
          );
          const remoteTrackId = String(
            apiResult.TRACKID ||
              apiResult.trackId ||
              `SII-${Date.now().toString().slice(-8)}`,
          );
          return {
            tipoDte: 39,
            folioSii: remoteFolio,
            trackId: remoteTrackId,
            rutEmisor,
            razonSocialEmisor,
            giroEmisor,
            direccionEmisor,
            resolucionNum,
            resolucionFecha,
            fechaEmision,
            montoNeto,
            montoIva,
            montoTotal: total,
            siiVerifyUrl: `https://zeus.sii.cl/cvc_cgi/dte/of_solicita_folios?RUT=${rutEmisor.replace(/\./g, '')}&TIPO=39&FOLIO=${remoteFolio}&MNT=${total}`,
          };
        }
      } catch {}
    }

    const trackId = `SII-${Date.now().toString().slice(-8)}`;
    return {
      tipoDte: 39,
      folioSii: params.folioInterno,
      trackId,
      rutEmisor,
      razonSocialEmisor,
      giroEmisor,
      direccionEmisor,
      resolucionNum,
      resolucionFecha,
      fechaEmision,
      montoNeto,
      montoIva,
      montoTotal: total,
      siiVerifyUrl: `https://zeus.sii.cl/cvc_cgi/dte/of_solicita_folios?RUT=${rutEmisor.replace(/\./g, '')}&TIPO=39&FOLIO=${params.folioInterno}&MNT=${total}`,
    };
  }

  // =========================================================================
  // 📄 GENERADOR DE BOLETA ELECTRÓNICA SII + VOUCHER WEBPAY PARA MEMBRESÍAS
  // =========================================================================
  private async generateMembershipInvoicePDF(data: {
    folio: string;
    customerName: string;
    customerRut?: string;
    customerEmail: string;
    planName: string;
    price: number;
    paymentDate: string;
    expirationDate: string;
    paymentMethod: string;
    siiDte: any;
    tbkMetadata?: any;
  }) {
    return new Promise<Buffer>(async (resolve, reject) => {
      const buffers: Buffer[] = [];
      try {
        const qrContent =
          data.siiDte?.siiVerifyUrl ||
          `https://sii.cl/verificar?folio=${data.folio}&monto=${data.price}&fecha=${data.paymentDate}`;

        const qrImage = await QRCode.toDataURL(qrContent, {
          width: 150,
          margin: 1,
        });
        const doc = new PDFDocument({
          size: [240, 740],
          margin: 0,
          bufferPages: true,
        });

        doc.on('data', buffers.push.bind(buffers));
        doc.on('end', () => resolve(Buffer.concat(buffers)));
        doc.on('error', (err) => reject(err));

        doc.rect(0, 0, 240, 68).fill('#10163A');
        doc
          .fontSize(15)
          .font('Helvetica-Bold')
          .fillColor('#FFC82C')
          .text('FRAMEGYM CHILE', 12, 14, { width: 216, align: 'center' });
        doc
          .fontSize(7.5)
          .font('Helvetica')
          .fillColor('#FFFFFF')
          .text('Suscripciones y Membresías Deportivas', 12, 33, {
            width: 216,
            align: 'center',
          });
        doc
          .fontSize(6.8)
          .fillColor('#CBD5E1')
          .text(
            data.siiDte?.direccionEmisor || 'Av. Principal 1234, Santiago',
            12,
            46,
            { width: 216, align: 'center' },
          );

        let y = 76;
        doc.rect(18, y, 204, 52).lineWidth(1.5).stroke('#DC2626');
        doc
          .fontSize(8.5)
          .font('Helvetica-Bold')
          .fillColor('#DC2626')
          .text(
            `R.U.T.: ${data.siiDte?.rutEmisor || '76.123.456-K'}`,
            20,
            y + 6,
            { width: 200, align: 'center' },
          );
        doc
          .fontSize(8.5)
          .text('BOLETA ELECTRÓNICA', 20, y + 18, {
            width: 200,
            align: 'center',
          });
        doc
          .fontSize(9.5)
          .text(`FOLIO Nº ${data.folio}`, 20, y + 30, {
            width: 200,
            align: 'center',
          });
        doc
          .fontSize(6.5)
          .text('S.I.I. - SANTIAGO CENTRO', 20, y + 41, {
            width: 200,
            align: 'center',
          });

        y += 60;

        doc.fontSize(7).font('Helvetica').fillColor('#1E293B');
        doc.text(`Fecha Emisión: ${data.paymentDate}`, 14, y);
        y += 10;
        doc.text(
          `Socio Titular: ${String(data.customerName || 'Socio FrameGym').slice(0, 30)}`,
          14,
          y,
        );
        if (data.customerRut) {
          y += 10;
          doc.text(`RUT Socio: ${data.customerRut}`, 14, y);
        }
        y += 10;
        doc.text(`Vigencia Hasta: ${data.expirationDate}`, 14, y);

        y += 12;
        doc.moveTo(14, y).lineTo(226, y).lineWidth(0.8).stroke('#CBD5E1');
        y += 6;

        doc.fontSize(7).font('Helvetica-Bold').fillColor('#10163A');
        doc.text('SERVICIO / MEMBRESÍA', 14, y);
        doc.text('TOTAL', 175, y, { width: 50, align: 'right' });
        y += 12;

        doc.fontSize(7.5).font('Helvetica').fillColor('#334155');
        doc.text(`Plan ${data.planName}`, 14, y, { width: 155 });
        doc.text(`$${Number(data.price).toLocaleString('es-CL')}`, 175, y, {
          width: 50,
          align: 'right',
        });
        y += 16;

        doc.moveTo(14, y).lineTo(226, y).stroke('#CBD5E1');
        y += 7;

        const montoNeto =
          data.siiDte?.montoNeto ?? Math.round(Number(data.price) / 1.19);
        const montoIva =
          data.siiDte?.montoIva ?? Number(data.price) - montoNeto;

        doc.fontSize(7).font('Helvetica').fillColor('#475569');
        doc.text('MONTO NETO:', 14, y);
        doc.text(`$${montoNeto.toLocaleString('es-CL')}`, 145, y, {
          width: 80,
          align: 'right',
        });
        y += 10;
        doc.text('I.V.A. (19%):', 14, y);
        doc.text(`$${montoIva.toLocaleString('es-CL')}`, 145, y, {
          width: 80,
          align: 'right',
        });
        y += 12;

        doc.rect(14, y, 212, 22).fill('#10163A');
        doc.fillColor('#FFC82C').font('Helvetica-Bold').fontSize(9.5);
        doc.text('TOTAL PAGADO', 20, y + 6);
        doc.text(
          `$${Number(data.price).toLocaleString('es-CL')}`,
          120,
          y + 6,
          { width: 100, align: 'right' },
        );
        y += 28;

        doc.rect(14, y, 212, 68).fill('#F8FAFC');
        doc.rect(14, y, 212, 68).lineWidth(0.7).stroke('#94A3B8');
        doc
          .fontSize(7.5)
          .font('Helvetica-Bold')
          .fillColor('#10163A')
          .text('COMPROBANTE VOUCHER TRANSBANK WEBPAY', 18, y + 6, {
            width: 204,
            align: 'center',
          });

        const tbk = data.tbkMetadata || {};
        doc.fontSize(6.8).font('Helvetica').fillColor('#334155');
        doc.text(
          `Orden Compra TBK: ${tbk.buyOrder || `FGM-${data.folio}`}`,
          20,
          y + 18,
        );
        doc.text(
          `Cód. Autorización: ${tbk.authorizationCode || 'APROBADO'}`,
          20,
          y + 28,
        );
        doc.text(
          `Tipo Pago: ${tbk.paymentTypeLabel || data.paymentMethod}`,
          20,
          y + 38,
        );
        doc.text(
          `Tarjeta: •••• ${tbk.cardLast4 || '6623'} | Cuotas: ${tbk.installmentsNumber || 0}`,
          20,
          y + 48,
        );
        doc.text(
          `Track ID SII: ${data.siiDte?.trackId || 'SII-DTE39'}`,
          20,
          y + 57,
        );

        y += 76;

        doc.image(qrImage, (240 - 86) / 2, y, { width: 86, height: 86 });
        y += 90;

        doc
          .fontSize(6.5)
          .font('Helvetica-Bold')
          .fillColor('#334155')
          .text('TIMBRE ELECTRÓNICO S.I.I.', 14, y, {
            width: 212,
            align: 'center',
          });
        y += 9;
        doc
          .fontSize(6)
          .font('Helvetica')
          .fillColor('#64748B')
          .text(
            `Res. Ex. SII Nº ${data.siiDte?.resolucionNum || '80'} de ${data.siiDte?.resolucionFecha || '2014-08-22'} - Verifique documento en www.sii.cl`,
            14,
            y,
            { width: 212, align: 'center' },
          );

        doc.end();
      } catch (err) {
        reject(err);
      }
    });
  }

  // =================================================================
  //  1. OBTENER DATOS DE MEMBRESÍA + AVISO AUTOMÁTICO A LOS 5 DÍAS
  // =================================================================
  async getMembershipData(uid: string) {
    try {
      const plansSnap = await this.db.collection('membresias').get();
      const plans: PlanDto[] = [];

      plansSnap.forEach((doc) => {
        const d = doc.data();
        if (d.name && d.price !== undefined) {
          plans.push({
            id: doc.id,
            name: String(d.name),
            price: Number(d.price),
            features: d.features || [],
            recommended: d.recommended || false,
            order: Number(d.order) || 99,
          });
        }
      });
      plans.sort((a, b) => (a.order || 99) - (b.order || 99));

      const userRef = this.db.collection('users').doc(uid);
      const userSnap = await userRef.get();

      let sucursalNombre = 'Sucursal No Asignada';
      let sucursalDireccion = '---';
      let fechaVencimiento = '---';
      let planActual = 'SIN PLAN ACTIVO';
      let precioPlanActual = 0;
      let metodoPagoActual = 'Webpay Plus';
      let fechaInicioPlan = '';
      let tarjetaGuardada: SavedCardDto | null = null;

      if (userSnap.exists) {
        const userData = userSnap.data();

        const branchId =
          userData?.personalizacion?.sucursal ||
          userData?.personalizacion?.medidas?.sucursal ||
          userData?.sucursal ||
          userData?.sucursalId;

        if (branchId) {
          const branchSnap = await this.db
            .collection('sucursales')
            .doc(String(branchId).trim())
            .get();
          if (branchSnap.exists) {
            const bData = branchSnap.data();
            sucursalNombre =
              bData?.Nombre || bData?.nombre || 'Nombre desconocido';
            sucursalDireccion = bData?.Dirección || bData?.direccion || '---';
          }
        }

        if (userData?.vencimiento) fechaVencimiento = userData.vencimiento;
        if (userData?.planName) planActual = userData.planName;
        if (userData?.lastPaymentMethod)
          metodoPagoActual = userData.lastPaymentMethod;
        if (userData?.planStartDate) fechaInicioPlan = userData.planStartDate;
        if (userData?.savedCard && userData.savedCard.cardNumber) {
          tarjetaGuardada = {
            cardNumber: userData.savedCard.cardNumber,
            last4: userData.savedCard.last4,
            expiry: userData.savedCard.expiry || '',
          };
        }

        if (
          userData?.planPrice !== undefined &&
          Number(userData.planPrice) > 0
        ) {
          precioPlanActual = Number(userData.planPrice);
        } else if (userData?.planId || userData?.planName) {
          const matched = plans.find(
            (p) =>
              p.id === userData?.planId ||
              p.name.toLowerCase() ===
                String(userData?.planName).toLowerCase(),
          );
          if (matched) precioPlanActual = matched.price;
        }

        if (
          userData?.email &&
          planActual !== 'SIN PLAN ACTIVO' &&
          fechaVencimiento !== '---' &&
          userData?.lastExpirationNoticeSent !== fechaVencimiento
        ) {
          const hoy = new Date();
          const fechaVenc = new Date(`${fechaVencimiento}T23:59:59`);
          if (!isNaN(fechaVenc.getTime())) {
            const diffDias = Math.ceil(
              (fechaVenc.getTime() - hoy.getTime()) / (1000 * 60 * 60 * 24),
            );
            if (diffDias <= 5 && diffDias >= 0) {
              this.enviarCorreoVencimiento({
                email: userData.email,
                nombre: userData.nombre || 'Socio FrameGym',
                planName: planActual,
                price: precioPlanActual,
                expirationDate: fechaVencimiento,
                diasRestantes: diffDias,
              })
                .then(() =>
                  userRef.update({
                    lastExpirationNoticeSent: fechaVencimiento,
                  }),
                )
                .catch((err) =>
                  console.error('Error en aviso automático de 5 días:', err),
                );
            }
          }
        }
      }

      const historySnap = await userRef
        .collection('paymentHistory')
        .orderBy('paymentDate', 'desc')
        .get();
      const paymentHistory: PaymentHistoryItemDto[] = [];

      historySnap.forEach((doc) => {
        const h = doc.data();
        paymentHistory.push({
          id: doc.id,
          planId: h.planId || '',
          planName: h.planName || 'Membresía',
          price: Number(h.price) || 0,
          paymentDate: h.paymentDate || '---',
          expirationDate: h.expirationDate || '---',
          paymentMethod: h.paymentMethod || 'Webpay Plus',
          status: h.status || 'PAGADO',
        });
      });

      const esPlanActualAnual = planActual.toLowerCase().includes('anual');
      const diasCicloActual = esPlanActualAnual ? 365 : 30;

      if (
        paymentHistory.length === 0 &&
        planActual !== 'SIN PLAN ACTIVO' &&
        fechaVencimiento !== '---'
      ) {
        const vencDate = new Date(`${fechaVencimiento}T12:00:00`);
        const startEstimado = new Date(vencDate);
        if (!isNaN(vencDate.getTime())) {
          startEstimado.setDate(vencDate.getDate() - diasCicloActual);
        }

        const estimatedStartStr = !isNaN(startEstimado.getTime())
          ? startEstimado.toISOString().split('T')[0]
          : new Date().toISOString().split('T')[0];

        if (!fechaInicioPlan) fechaInicioPlan = estimatedStartStr;

        paymentHistory.push({
          id: 'registro_actual',
          planId: 'actual',
          planName: planActual,
          price: precioPlanActual,
          paymentDate: estimatedStartStr,
          expirationDate: fechaVencimiento,
          paymentMethod: metodoPagoActual,
          status: 'PAGADO',
        });
      } else if (!fechaInicioPlan && paymentHistory.length > 0) {
        fechaInicioPlan =
          paymentHistory[paymentHistory.length - 1].paymentDate;
      }

      const upcomingCharges: UpcomingChargeDto[] = [];
      if (planActual !== 'SIN PLAN ACTIVO' && fechaVencimiento !== '---') {
        const baseExpDate = new Date(`${fechaVencimiento}T12:00:00`);
        if (!isNaN(baseExpDate.getTime())) {
          for (let i = 0; i < 4; i++) {
            const chargeDate = new Date(baseExpDate);
            const nextExpiration = new Date(baseExpDate);

            if (esPlanActualAnual) {
              chargeDate.setFullYear(baseExpDate.getFullYear() + i);
              nextExpiration.setFullYear(baseExpDate.getFullYear() + i + 1);
            } else {
              chargeDate.setDate(baseExpDate.getDate() + i * 30);
              nextExpiration.setDate(chargeDate.getDate() + 30);
            }

            upcomingCharges.push({
              cycleNumber: i + 1,
              chargeDate: chargeDate.toISOString().split('T')[0],
              expirationDate: nextExpiration.toISOString().split('T')[0],
              planName: planActual,
              price: precioPlanActual,
              paymentMethod: metodoPagoActual,
            });
          }
        }
      }

      const response: MembershipResponseDto = {
        userBranch: {
          sucursal: sucursalNombre,
          direccion: sucursalDireccion,
          nextPaymentDate: fechaVencimiento,
          currentPlanName: planActual,
          currentPlanPrice: precioPlanActual,
          lastPaymentMethod: metodoPagoActual,
          planStartDate: fechaInicioPlan,
          savedCard: tarjetaGuardada,
        },
        availablePlans: plans,
        paymentHistory,
        upcomingCharges,
      };

      return response;
    } catch (error) {
      console.error('Error getting membership:', error);
      throw new InternalServerErrorException('Error al cargar datos');
    }
  }

  // =================================================================
  //  2. SUSCRIPCIÓN CON BOLETA SII DTE 39 + VOUCHER WEBPAY EN PDF
  // =================================================================
  async subscribeUser(
    data: SubscribeDto & {
      customPaymentMethodLabel?: string;
      tbkMetadata?: any;
    },
  ) {
    try {
      if (!data.uid || !data.planId) {
        throw new BadRequestException('Faltan datos');
      }

      let planPrice = Number(data.price) || 0;
      let officialPlanName = data.planName;

      const planDoc = await this.db
        .collection('membresias')
        .doc(data.planId)
        .get();
      if (planDoc.exists) {
        const pData = planDoc.data();
        if (pData?.price !== undefined) planPrice = Number(pData.price);
        if (pData?.name) officialPlanName = String(pData.name);
      }

      const userRef = this.db.collection('users').doc(data.uid);
      const userSnap = await userRef.get();
      const userData = userSnap.data() || {};

      const today = new Date();
      const paymentDateStr = today.toISOString().split('T')[0];

      let esUpgrade = false;
      let planAnteriorNombre = '';
      let precioAnterior = 0;
      let fechaInicioFidelidad = userData?.planStartDate || paymentDateStr;

      const tienePlanActivo =
        userData?.planName &&
        userData.planName !== 'SIN PLAN ACTIVO' &&
        userData?.vencimiento &&
        userData.vencimiento !== '---';

      if (tienePlanActivo && userData?.planName !== officialPlanName) {
        planAnteriorNombre = userData.planName;
        precioAnterior = Number(userData?.planPrice) || 0;

        if (precioAnterior === 0 && userData?.planId) {
          const currentPlanDoc = await this.db
            .collection('membresias')
            .doc(userData.planId)
            .get();
          if (currentPlanDoc.exists) {
            precioAnterior = Number(currentPlanDoc.data()?.price) || 0;
          }
        }

        if (planPrice < precioAnterior) {
          const startStr = userData?.planStartDate || paymentDateStr;
          const startDate = new Date(`${startStr}T00:00:00`);
          const diasTranscurridos = Math.floor(
            (today.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24),
          );

          if (diasTranscurridos < 365) {
            const diasFaltantes = 365 - Math.max(0, diasTranscurridos);
            throw new BadRequestException(
              `Restricción de fidelidad: Solo puedes cambiar a un plan de menor valor después de 1 año (365 días) de permanencia. Te faltan ${diasFaltantes} día(s).`,
            );
          }
          fechaInicioFidelidad = paymentDateStr;
        } else if (planPrice > precioAnterior) {
          esUpgrade = true;
          fechaInicioFidelidad = paymentDateStr;
        }
      } else if (!tienePlanActivo) {
        fechaInicioFidelidad = paymentDateStr;
      }

      const esAnual = officialPlanName.toLowerCase().includes('anual');
      const nextExpirationDate = new Date(today);
      if (esAnual) {
        nextExpirationDate.setFullYear(today.getFullYear() + 1);
      } else {
        nextExpirationDate.setDate(today.getDate() + 30);
      }
      const vencimientoStr = nextExpirationDate.toISOString().split('T')[0];

      const cleanDigits = data.cardNumber
        ? data.cardNumber.replace(/\D/g, '')
        : '';
      const last4 = cleanDigits ? cleanDigits.slice(-4) : '****';
      const paymentMethodStr =
        data.customPaymentMethodLabel || `Tarjeta terminada en ${last4}`;

      const rawFolio = Date.now().toString().slice(-6);
      const fullName =
        `${userData.nombre || ''} ${userData.apellido || ''}`.trim() ||
        'Socio FrameGym';
      const customerRut = userData.rut || userData.savedContact?.rut || '';

      const siiDte = await this.emitirBoletaMembresiaSII({
        folioInterno: rawFolio,
        customerRut,
        customerName: fullName,
        customerEmail: userData.email || '',
        planName: officialPlanName,
        totalBruto: planPrice,
      });

      const folio = siiDte.folioSii || rawFolio;

      const pdfBuffer = await this.generateMembershipInvoicePDF({
        folio,
        customerName: fullName,
        customerRut,
        customerEmail: userData.email || '',
        planName: officialPlanName,
        price: planPrice,
        paymentDate: paymentDateStr,
        expirationDate: vencimientoStr,
        paymentMethod: paymentMethodStr,
        siiDte,
        tbkMetadata: data.tbkMetadata || null,
      });

      const updatePayload: any = {
        planId: data.planId,
        planName: officialPlanName,
        planPrice: planPrice,
        planStartDate: fechaInicioFidelidad,
        vencimiento: vencimientoStr,
        lastPaymentMethod: paymentMethodStr,
        lastExpirationNoticeSent: null,
        updatedAt: new Date(),
      };

      if (
        data.saveCard !== false &&
        data.cardNumber &&
        data.expiry !== 'WEBPAY'
      ) {
        updatePayload.savedCard = {
          cardNumber: data.cardNumber,
          last4,
          expiry: data.expiry || '',
          updatedAt: new Date().toISOString(),
        };
      }

      await userRef.update(updatePayload);

      await userRef.collection('paymentHistory').add({
        planId: data.planId,
        planName: officialPlanName,
        price: planPrice,
        montoNeto: siiDte.montoNeto,
        montoIva: siiDte.montoIva,
        invoiceFolio: folio,
        siiTrackId: siiDte.trackId,
        paymentDate: paymentDateStr,
        expirationDate: vencimientoStr,
        paymentMethod: paymentMethodStr,
        status: 'PAGADO',
        paymentProvider: data.tbkMetadata ? 'TRANSBANK_WEBPAY' : 'DIRECT_CARD',
        tbkMetadata: data.tbkMetadata || null,
        createdAt: new Date().toISOString(),
      });

      if (userData?.email) {
        this.enviarCorreoAdquisicion({
          email: userData.email,
          nombre: fullName,
          planName: officialPlanName,
          price: planPrice,
          paymentDate: paymentDateStr,
          expirationDate: vencimientoStr,
          paymentMethod: paymentMethodStr,
          folio,
          siiDte,
          tbkMetadata: data.tbkMetadata || null,
          pdfBuffer,
          esUpgrade,
          planAnteriorNombre,
          precioAnterior,
        }).catch((err) =>
          console.error('Error enviando correo de membresía con PDF:', err),
        );
      }

      const mensajeRespuesta = esUpgrade
        ? `¡Mejora de plan exitosa a ${officialPlanName}! Boleta SII Nº ${folio} enviada a tu correo.`
        : `¡Suscripción activa! Boleta Electrónica SII Nº ${folio} enviada a tu correo.`;

      return {
        success: true,
        folio,
        siiTrackId: siiDte.trackId,
        montoNeto: siiDte.montoNeto,
        montoIva: siiDte.montoIva,
        message: mensajeRespuesta,
      };
    } catch (error) {
      if (error instanceof BadRequestException) throw error;
      console.error('Error processing payment:', error);
      throw new InternalServerErrorException('Error al procesar pago');
    }
  }

  // =================================================================
  //  3. CANCELACIÓN DE PLAN + REGISTRO DE FEEDBACK EN COLECCIÓN SOPORTE
  // =================================================================
  async removeUserPlan(
    uid: string,
    extra?: { motivoBaja?: string; feedback?: string; sedeActual?: string },
  ) {
    try {
      const userRef = this.db.collection('users').doc(uid);
      const userSnap = await userRef.get();
      const userData = userSnap.data() || {};

      const planCancelado = userData?.planName || 'Membresía FrameGym';
      const fechaCancelacion = new Date().toISOString().split('T')[0];
      const fullName =
        `${userData.nombre || ''} ${userData.apellido || ''}`.trim() ||
        'Socio FrameGym';

      await userRef.update({
        planId: null,
        planName: 'SIN PLAN ACTIVO',
        planPrice: 0,
        vencimiento: '---',
        lastExpirationNoticeSent: null,
        updatedAt: new Date(),
      });

      if (extra?.feedback || extra?.motivoBaja) {
        await this.db.collection('soporte').add({
          uid,
          userName: fullName,
          userEmail: userData?.email || '',
          titulo: `Feedback de Baja de Suscripción (${planCancelado})`,
          descripcion: `Motivo seleccionado: ${extra.motivoBaja || 'No especificado'}. Comentario del socio: ${extra.feedback || 'Sin comentario adicional'}`,
          tipo: 'Baja de Suscripción',
          categoriaModulo: 'MEMBRESIA',
          subtipo: 'BAJA_MEMBRESIA',
          motivoBaja: extra.motivoBaja || '',
          sedeActual: extra.sedeActual || 'FrameGym',
          planActual: planCancelado,
          estadoTicket: 'RESUELTO_ONLINE',
          respuesta:
            'Baja procesada automáticamente. Gracias por compartir tu feedback con FrameGym.',
          fechaCreacion: admin.firestore.FieldValue.serverTimestamp(),
          fechaRespuesta: admin.firestore.FieldValue.serverTimestamp(),
          createdAtIso: new Date().toISOString(),
        });
      }

      if (userData?.email && planCancelado !== 'SIN PLAN ACTIVO') {
        try {
          await this.enviarCorreoCancelacion({
            email: userData.email.trim(),
            nombre: fullName,
            planName: planCancelado,
            cancelDate: fechaCancelacion,
          });
        } catch (mailError) {
          console.error('Error enviando correo de cancelación:', mailError);
        }
      }

      return {
        success: true,
        message: 'Suscripción cancelada, feedback guardado y correo enviado.',
      };
    } catch (error) {
      console.error('Error al remover plan del usuario:', error);
      throw new InternalServerErrorException(
        'Error al remover plan del usuario',
      );
    }
  }

  // =========================================================================
  // 🤖 4. AGENTE ATLAS (MODO J.A.R.V.I.S.) EN MEMBRESÍAS + GESTIÓN DE TICKETS
  // =========================================================================

  async chatWithAtlasMembresia(body: {
    uid: string;
    userName?: string;
    userEmail?: string;
    message: string;
    history?: { role: 'user' | 'model'; text: string }[];
    currentPlanName?: string;
    currentBranchName?: string;
    daysRemaining?: number | null;
  }) {
    const rawMsg = (body.message || '').trim();
    const normMsg = rawMsg
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');

    // 1. Obtener SIEMPRE el primer nombre real ("Patrick")
    let firstName = 'Patrick';
    if (body.userName) {
      const cleaned = String(body.userName).trim();
      if (
        cleaned &&
        !cleaned.toLowerCase().includes('socio') &&
        !cleaned.toLowerCase().includes('atleta')
      ) {
        firstName = cleaned.split(/\s+/)[0];
      }
    }

    let plan = body.currentPlanName || 'SIN PLAN ACTIVO';
    let sede = body.currentBranchName || 'tu sede FrameGym';
    let vencimiento = '---';
    let diasFidelidad = 0;

    const [userSnap, plansSnap] = await Promise.all([
      body.uid ? this.db.collection('users').doc(body.uid).get() : null,
      this.db.collection('membresias').get(),
    ]);

    if (userSnap && userSnap.exists) {
      const uData = userSnap.data() || {};
      const rawNombre = String(
        uData.nombre || uData.profile?.nombre || '',
      ).trim();
      if (rawNombre) {
        firstName = rawNombre.split(/\s+/)[0];
      }
      if (uData.planName) plan = uData.planName;
      if (uData.vencimiento) vencimiento = uData.vencimiento;
      if (uData.planStartDate) {
        const start = new Date(`${uData.planStartDate}T00:00:00`);
        if (!isNaN(start.getTime())) {
          diasFidelidad = Math.max(
            0,
            Math.floor(
              (new Date().getTime() - start.getTime()) / (1000 * 60 * 60 * 24),
            ),
          );
        }
      }
    }

    const availablePlans = plansSnap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as any),
    }));

    const dias = body.daysRemaining;
    const expiryWarning =
      dias !== null && dias !== undefined && dias <= 5 && dias >= 0
        ? `\n\n**Aviso de telemetría:** Te quedan **${dias} día(s)** antes del vencimiento de tu **${plan}** (${vencimiento}).`
        : '';

    // 2. SALUDOS Y CONVERSACIÓN NATURAL ESTILO J.A.R.V.I.S.
    const isSimpleGreeting =
      /^(hola|buenas|buenos dias|buenas tardes|buenas noches|hey|que tal|hola atlas|atlas)[\s?!.,]*$/i.test(
        normMsg,
      );

    if (isSimpleGreeting) {
      return {
        reply:
          `En línea y a tu disposición, **${firstName}**. Tengo sincronizado el estado de tu membresía **${plan}** en **${sede}** (vencimiento: **${vencimiento}**, antigüedad acumulada: **${diasFidelidad} días**).` +
          expiryWarning +
          `\n\n¿En qué trámite deseas que trabajemos hoy? Puedo explicarte las políticas de **renovación, upgrade o baja**, guiar tu **cambio de sede** paso a paso o procesar un **congelamiento por lesión médica**.`,
      };
    }

    if (
      normMsg.includes('como estas') ||
      normMsg.includes('como te encuentras') ||
      normMsg.includes('todo bien')
    ) {
      return {
        reply:
          `Todos mis sistemas operan en parámetros óptimos, **${firstName}**, gracias por preguntar. Monitoreando tu suscripción **${plan}** en **${sede}** y tu bandeja de tickets en Soporte.` +
          expiryWarning +
          `\n\n¿Deseas revisar alguna opción de tu membresía o iniciar una solicitud guiada?`,
      };
    }

    // 3. EXPLICACIÓN DE OPCIONES: RENOVAR, CAMBIAR, ARREGLO Y CANCELAR
    if (
      normMsg.includes('renovar') ||
      normMsg.includes('cambiar') ||
      normMsg.includes('cancelar') ||
      normMsg.includes('baja') ||
      normMsg.includes('consecuencia') ||
      normMsg.includes('opciones') ||
      normMsg.includes('fidelidad')
    ) {
      const diasFaltantesFidelidad = Math.max(0, 365 - diasFidelidad);
      return {
        reply:
          `Aquí tienes el desglose operativo de las **4 opciones de Gestión de Membresía**, **${firstName}**:\n\n` +
          `• **1. Renovar mi Plan Actual:** Extiende tu **${plan}** por un nuevo periodo mediante **Transbank Webpay Plus**, emite tu **Boleta Electrónica SII (DTE 39)** con voucher en PDF y **conserva intactos tus ${diasFidelidad} días de fidelidad**.\n` +
          `• **2. Cambiar o Mejorar de Plan:** Puedes subir a un plan superior (*Upgrade*) en cualquier momento. Para bajar a un plan de menor valor (*Downgrade*), la política exige **365 días de fidelidad continua** (${
            diasFaltantesFidelidad > 0
              ? `actualmente te faltan **${diasFaltantesFidelidad} días**`
              : `requisito ya cumplido en tu cuenta`
          }).\n` +
          `• **3. Conversar un Arreglo en Sede:** Abre un ticket directo en **Soporte** para tu sede (**${sede}**) si necesitas acordar una solución económica o de horarios sin perder tu membresía.\n` +
          `• **4. Cancelar Suscripción (Baja):** Requiere completar el formulario de feedback, pasa tu cuenta a *SIN PLAN ACTIVO* de forma inmediata y reinicia el contador de fidelidad.` +
          expiryWarning,
        actionCard: 'renew_Shortcut',
      };
    }

    // 4. TRÁMITE DE CAMBIO DE SEDE (Activa el flujo conversacional paso a paso en el chat)
    if (
      normMsg.includes('sede') ||
      normMsg.includes('sucursal') ||
      normMsg.includes('traslado')
    ) {
      return {
        reply:
          `Por supuesto, **${firstName}**. Actualmente tu membresía está asignada a **${sede}**.\n\n` +
          `Iniciemos el trámite paso a paso aquí mismo en el chat para elegir tu nueva sucursal y confirmar el envío del ticket a **Soporte**.`,
        openPanel: 'branch',
      };
    }

    // 5. TRÁMITE DE CONGELAMIENTO POR LESIÓN MÉDICA (Activa el flujo conversacional paso a paso en el chat)
    if (
      normMsg.includes('congelar') ||
      normMsg.includes('lesion') ||
      normMsg.includes('medic') ||
      normMsg.includes('certificado') ||
      normMsg.includes('examen')
    ) {
      return {
        reply:
          `Entendido, **${firstName}**. Vamos a gestionar el **Congelamiento por Lesión Médica** para tu **${plan}** paso a paso.\n\n` +
          `Te iré solicitando el **número de folio**, los **días de reposo**, el **justificativo** y el **documento médico (Foto o PDF)** antes de confirmar el envío.`,
        openPanel: 'medical',
      };
    }

    // 6. INTELIGENCIA CONVERSACIONAL CON GEMINI API (ESTILO J.A.R.V.I.S.)
    const apiKey = process.env.GEMINI_API_KEY;
    if (apiKey) {
      const preferredModel =
        process.env.GEMINI_MODEL || 'gemini-flash-lite-latest';
      const candidateModels = Array.from(
        new Set([
          preferredModel,
          'gemini-flash-lite-latest',
          'gemini-3.8-flash',
          'gemini-flash-latest',
        ]),
      );

      const historyText = Array.isArray(body.history)
        ? body.history
            .slice(-6)
            .map(
              (h) => `${h.role === 'user' ? firstName : 'Atlas'}: ${h.text}`,
            )
            .join('\n')
        : '';

      const jarvisMembershipPrompt = `
Eres **Atlas**, el sistema de inteligencia artificial avanzado de **Membresías FrameGym**, inspirado en **J.A.R.V.I.S.**.
Tu interlocutor se llama **${firstName}** (llámalo SIEMPRE por su primer nombre **${firstName}**, nunca uses su apellido ni lo llames "Socio FrameGym").

Estado en tiempo real de la membresía de ${firstName}:
- Plan actual: ${plan}
- Sede actual: ${sede}
- Fecha de vencimiento: ${vencimiento} (${dias !== null && dias !== undefined ? `${dias} días restantes` : '---'})
- Días acumulados de fidelidad: ${diasFidelidad} días (se requieren 365 días para bajar a un plan de menor precio; subir de plan está habilitado siempre).
- Planes disponibles en FrameGym: ${JSON.stringify(
        availablePlans.map((p: any) => ({
          nombre: p.name,
          precio: p.price,
          beneficios: p.features,
        })),
      )}

Instrucciones:
1. Responde con el tono elegante, preciso y resolutivo de J.A.R.V.I.S., en español y usando negritas (**texto**).
2. Explica con claridad cualquier duda sobre precios de planes, boletas SII DTE 39, pagos con Transbank Webpay Plus, cambios de sede o congelamiento médico.

${historyText ? `Historial reciente:\n${historyText}\n` : ''}
Consulta de ${firstName}: "${rawMsg}"

Responde como Atlas:
`;

      for (const modelName of candidateModels) {
        try {
          const genAI = new GoogleGenerativeAI(apiKey);
          const model = genAI.getGenerativeModel({ model: modelName });
          const result = await model.generateContent(jarvisMembershipPrompt);
          const aiText = result.response.text();
          if (aiText) {
            return {
              reply: aiText.replace(/FrameBot/gi, 'Atlas').trim(),
              actionCard: 'none',
            };
          }
        } catch {
          // Intentar con el siguiente modelo candidato
        }
      }
    }

    // 7. RESPUESTA DE RESPALDO ESTILO J.A.R.V.I.S.
    return {
      reply:
        `A tu servicio, **${firstName}**. Estoy monitoreando tu suscripción **${plan}** en **${sede}** (vencimiento: **${vencimiento}**).\n\n` +
        `Puedes usar los botones inferiores para:\n` +
        `• **Tramitar Cambio de Sede:** Iniciar el traslado asistido paso a paso.\n` +
        `• **Congelar por Lesión Médica:** Registrar tu folio, días de reposo y subir tu certificado médico.\n` +
        `• **Mis Tickets:** Consultar en la parte superior las respuestas de administración exclusivamente sobre tu membresía.` +
        expiryWarning,
      actionCard: 'none',
    };
  }

  async createMembershipSupportTicket(body: {
    uid: string;
    userName?: string;
    userEmail?: string;
    subtipo: 'CAMBIO_SEDE' | 'ARREGLO_MEMBRESIA' | 'CONGELAMIENTO_MEDICO';
    titulo: string;
    descripcion: string;
    motivoBaja?: string;
    sedeActual?: string;
    sedeDestino?: string;
    sedeDestinoId?: string;
    planActual?: string;
  }) {
    if (!body.uid || !body.titulo || !body.descripcion) {
      throw new BadRequestException(
        'Faltan campos requeridos para generar el ticket en soporte.',
      );
    }

    let userEmail = body.userEmail || '';
    let userName = body.userName || 'Socio FrameGym';

    if (!userEmail) {
      const uSnap = await this.db.collection('users').doc(body.uid).get();
      if (uSnap.exists) {
        const uData = uSnap.data() || {};
        userEmail = uData.email || '';
        userName =
          `${uData.nombre || ''} ${uData.apellido || ''}`.trim() || userName;
      }
    }

    const tipoLabel =
      body.subtipo === 'CAMBIO_SEDE'
        ? 'Cambio de Sede'
        : body.subtipo === 'ARREGLO_MEMBRESIA'
        ? 'Arreglo Membresía'
        : 'Congelamiento Médico';

    const docRef = await this.db.collection('soporte').add({
      uid: body.uid,
      userName,
      userEmail,
      titulo: body.titulo.trim(),
      descripcion: body.descripcion.trim(),
      tipo: tipoLabel,
      categoriaModulo: 'MEMBRESIA',
      subtipo: body.subtipo,
      motivoBaja: body.motivoBaja || '',
      sedeActual: body.sedeActual || '',
      sedeDestino: body.sedeDestino || '',
      sedeDestinoId: body.sedeDestinoId || '',
      planActual: body.planActual || '',
      estadoTicket: 'PENDIENTE',
      respuesta: '',
      fechaCreacion: admin.firestore.FieldValue.serverTimestamp(),
      fechaRespuesta: null,
      createdAtIso: new Date().toISOString(),
    });

    return {
      success: true,
      ticketId: docRef.id,
      message: 'Ticket registrado correctamente en la colección soporte.',
    };
  }

  async createMedicalFreezeTicket(
    body: {
      uid: string;
      userName?: string;
      userEmail?: string;
      planActual?: string;
      sedeActual?: string;
      folioMedico: string;
      diasReposo: string | number;
      justificativo: string;
    },
    file?: Express.Multer.File,
  ) {
    if (!body.uid || !body.folioMedico || !body.justificativo) {
      throw new BadRequestException(
        'Debes indicar el folio médico, los días de reposo y el justificativo.',
      );
    }

    let archivoUrl = '';
    let archivoNombre = file?.originalname || 'certificado_medico';

    if (file) {
      try {
        const isPdf =
          file.mimetype?.includes('pdf') ||
          archivoNombre.toLowerCase().endsWith('.pdf');
        const uploadResult: any = await new Promise((resolve, reject) => {
          cloudinary.uploader
            .upload_stream(
              {
                folder: 'framegym-medical-tickets',
                resource_type: isPdf ? 'raw' : 'auto',
              },
              (error, result) => {
                if (error) reject(error);
                else resolve(result);
              },
            )
            .end(file.buffer);
        });
        archivoUrl = uploadResult.secure_url || '';
      } catch (cloudErr) {
        console.warn(
          'Fallback a DataURL para respaldo médico por configuración Cloudinary:',
          cloudErr,
        );
        if (file.buffer && file.buffer.length < 750 * 1024) {
          const mime = file.mimetype || 'application/octet-stream';
          archivoUrl = `data:${mime};base64,${file.buffer.toString('base64')}`;
        }
      }
    }

    let userEmail = body.userEmail || '';
    let userName = body.userName || 'Socio FrameGym';
    if (!userEmail) {
      const uSnap = await this.db.collection('users').doc(body.uid).get();
      if (uSnap.exists) {
        const uData = uSnap.data() || {};
        userEmail = uData.email || '';
        userName =
          `${uData.nombre || ''} ${uData.apellido || ''}`.trim() || userName;
      }
    }

    const diasNum = Math.max(1, Math.min(180, Number(body.diasReposo || 15)));

    const docRef = await this.db.collection('soporte').add({
      uid: body.uid,
      userName,
      userEmail,
      titulo: `Congelamiento Médico (Folio #${body.folioMedico.trim()} • ${diasNum} días)`,
      descripcion: `Folio Médico: ${body.folioMedico.trim()} | Días de reposo solicitados: ${diasNum} días | Justificativo: ${body.justificativo.trim()}`,
      tipo: 'Congelamiento Médico',
      categoriaModulo: 'MEMBRESIA',
      subtipo: 'CONGELAMIENTO_MEDICO',
      folioMedico: body.folioMedico.trim(),
      diasReposo: diasNum,
      justificativo: body.justificativo.trim(),
      archivoUrl,
      archivoNombre,
      sedeActual: body.sedeActual || '',
      planActual: body.planActual || '',
      estadoTicket: 'PENDIENTE',
      respuesta: '',
      fechaCreacion: admin.firestore.FieldValue.serverTimestamp(),
      fechaRespuesta: null,
      createdAtIso: new Date().toISOString(),
    });

    return {
      success: true,
      ticketId: docRef.id,
      archivoUrl,
      message:
        'Solicitud de congelamiento médico registrada en la colección soporte.',
    };
  }

  private formatSupportDoc(doc: FirebaseFirestore.QueryDocumentSnapshot) {
    const d = doc.data() || {};
    let createdStr = d.createdAtIso || '';
    if (d.fechaCreacion && typeof d.fechaCreacion.toDate === 'function') {
      createdStr = d.fechaCreacion.toDate().toISOString();
    } else if (d.fechaCreacion && d.fechaCreacion._seconds) {
      createdStr = new Date(d.fechaCreacion._seconds * 1000).toISOString();
    }

    let answeredStr = '';
    if (d.fechaRespuesta && typeof d.fechaRespuesta.toDate === 'function') {
      answeredStr = d.fechaRespuesta.toDate().toISOString();
    } else if (d.fechaRespuesta && d.fechaRespuesta._seconds) {
      answeredStr = new Date(d.fechaRespuesta._seconds * 1000).toISOString();
    }

    return {
      id: doc.id,
      uid: d.uid || '',
      userName: d.userName || d.userEmail?.split('@')[0] || 'Socio FrameGym',
      userEmail: d.userEmail || '',
      titulo: d.titulo || 'Solicitud de Membresía',
      descripcion: d.descripcion || '',
      tipo: d.tipo || 'Consulta',
      categoriaModulo: d.categoriaModulo || 'MEMBRESIA',
      subtipo: d.subtipo || 'CONSULTA',
      estadoTicket:
        d.estadoTicket || (d.respuesta ? 'RESUELTO_ONLINE' : 'PENDIENTE'),
      respuesta: d.respuesta || '',
      sedeActual: d.sedeActual || '',
      sedeDestino: d.sedeDestino || '',
      sedeDestinoId: d.sedeDestinoId || '',
      planActual: d.planActual || '',
      folioMedico: d.folioMedico || '',
      diasReposo: Number(d.diasReposo || 0),
      justificativo: d.justificativo || '',
      archivoUrl: d.archivoUrl || '',
      archivoNombre: d.archivoNombre || '',
      motivoBaja: d.motivoBaja || '',
      fechaCreacion: createdStr,
      fechaRespuesta: answeredStr,
    };
  }

  // FILTRO ESTRICTO: Devuelve únicamente tickets de trámites de Membresía
  async getUserMembershipTickets(uid: string) {
    try {
      const snap = await this.db
        .collection('soporte')
        .where('uid', '==', uid)
        .get();

      const items = snap.docs
        .map((doc) => this.formatSupportDoc(doc))
        .filter((t) => {
          const cat = String(t.categoriaModulo || '').toUpperCase();
          const sub = String(t.subtipo || '').toUpperCase();
          const tipo = String(t.tipo || '').toLowerCase();
          const titulo = String(t.titulo || '').toLowerCase();

          if (
            sub === 'CAMBIO_SEDE' ||
            sub === 'CONGELAMIENTO_MEDICO' ||
            sub === 'ARREGLO_MEMBRESIA' ||
            sub === 'BAJA_MEMBRESIA'
          ) {
            return true;
          }

          if (
            tipo.includes('sede') ||
            tipo.includes('médic') ||
            tipo.includes('medic') ||
            tipo.includes('congelamiento') ||
            tipo.includes('arreglo') ||
            tipo.includes('baja') ||
            tipo.includes('membres') ||
            titulo.includes('sede') ||
            titulo.includes('congelamiento') ||
            titulo.includes('folio #') ||
            titulo.includes('arreglo') ||
            titulo.includes('baja de suscripción')
          ) {
            return true;
          }

          if (cat === 'MEMBRESIA' && tipo !== 'consulta') {
            return true;
          }

          return false;
        });

      return items.sort((a, b) =>
        String(b.fechaCreacion || '').localeCompare(
          String(a.fechaCreacion || ''),
        ),
      );
    } catch (error) {
      console.error('Error obteniendo tickets del usuario:', error);
      return [];
    }
  }

  async getAllMembershipTicketsForAdmin() {
    try {
      const snap = await this.db.collection('soporte').get();
      const allDocs = snap.docs.map((doc) => this.formatSupportDoc(doc));

      const membershipTickets = allDocs.filter(
        (t) =>
          t.categoriaModulo === 'MEMBRESIA' ||
          t.subtipo === 'CAMBIO_SEDE' ||
          t.subtipo === 'CONGELAMIENTO_MEDICO' ||
          t.subtipo === 'ARREGLO_MEMBRESIA' ||
          t.subtipo === 'BAJA_MEMBRESIA' ||
          t.tipo.toLowerCase().includes('sede') ||
          t.tipo.toLowerCase().includes('médic') ||
          t.tipo.toLowerCase().includes('arreglo') ||
          t.tipo.toLowerCase().includes('baja'),
      );

      const listToReturn =
        membershipTickets.length > 0 ? membershipTickets : allDocs;

      return listToReturn.sort((a, b) =>
        String(b.fechaCreacion || '').localeCompare(
          String(a.fechaCreacion || ''),
        ),
      );
    } catch (error) {
      console.error('Error cargando tickets en Admin Membresías:', error);
      return [];
    }
  }

  async respondAndProcessMembershipTicket(
    ticketId: string,
    body: {
      estadoTicket: 'EN_TRAMITE' | 'CITADO_SEDE' | 'RESUELTO_ONLINE';
      respuesta: string;
      applySystemChanges?: boolean;
    },
  ) {
    const ticketRef = this.db.collection('soporte').doc(ticketId);
    const ticketSnap = await ticketRef.get();
    if (!ticketSnap.exists) {
      throw new NotFoundException('El ticket no existe en la colección soporte');
    }

    const tData = ticketSnap.data() || {};
    const cleanRespuesta =
      (body.respuesta || '').trim() ||
      (body.estadoTicket === 'EN_TRAMITE'
        ? 'Tu solicitud se encuentra en trámite por el equipo de Membresías FrameGym.'
        : body.estadoTicket === 'CITADO_SEDE'
        ? 'Por favor acércate a la recepción de tu sede con tu cédula para concretar esta solicitud presencialmente.'
        : 'Tu solicitud ha sido aprobada y concretada vía online exitosamente.');

    await ticketRef.update({
      estadoTicket: body.estadoTicket,
      respuesta: cleanRespuesta,
      fechaRespuesta: admin.firestore.FieldValue.serverTimestamp(),
    });

    let actionAppliedMessage = '';
    if (
      body.estadoTicket === 'RESUELTO_ONLINE' &&
      body.applySystemChanges !== false &&
      tData.uid
    ) {
      const userRef = this.db.collection('users').doc(tData.uid);
      const userSnap = await userRef.get();

      if (userSnap.exists) {
        const uData = userSnap.data() || {};

        if (
          tData.subtipo === 'CONGELAMIENTO_MEDICO' &&
          Number(tData.diasReposo) > 0 &&
          uData.vencimiento &&
          uData.vencimiento !== '---'
        ) {
          const currentExp = new Date(`${uData.vencimiento}T12:00:00`);
          if (!isNaN(currentExp.getTime())) {
            currentExp.setDate(
              currentExp.getDate() + Number(tData.diasReposo),
            );
            const newExpStr = currentExp.toISOString().split('T')[0];
            await userRef.update({
              vencimiento: newExpStr,
              estadoMembresia: 'CONGELADA_MEDICA',
              diasCongelados: Number(tData.diasReposo),
              updatedAt: new Date(),
            });
            actionAppliedMessage = `Se extendió la fecha de vencimiento del socio por ${tData.diasReposo} días (Nueva fecha: ${newExpStr}).`;
          }
        }

        if (tData.subtipo === 'CAMBIO_SEDE' && tData.sedeDestinoId) {
          await userRef.update({
            sucursal: tData.sedeDestinoId,
            sucursalId: tData.sedeDestinoId,
            'personalizacion.sucursal': tData.sedeDestinoId,
            updatedAt: new Date(),
          });
          actionAppliedMessage = `Se actualizó la sede del socio a ${tData.sedeDestino || tData.sedeDestinoId}.`;
        }
      }
    }

    if (tData.userEmail) {
      this.enviarCorreoActualizacionTicket({
        to: tData.userEmail,
        userName: tData.userName || 'Socio FrameGym',
        titulo: tData.titulo || 'Solicitud de Membresía',
        estadoTicket: body.estadoTicket,
        respuesta: cleanRespuesta,
        actionAppliedMessage,
      }).catch((err) =>
        console.error('Error enviando correo de respuesta de ticket:', err),
      );
    }

    return {
      success: true,
      estadoTicket: body.estadoTicket,
      actionAppliedMessage,
      message: 'Ticket actualizado y respuesta enviada al socio.',
    };
  }

  private async enviarCorreoActualizacionTicket(params: {
    to: string;
    userName: string;
    titulo: string;
    estadoTicket: 'EN_TRAMITE' | 'CITADO_SEDE' | 'RESUELTO_ONLINE';
    respuesta: string;
    actionAppliedMessage?: string;
  }) {
    if (!params.to) return;
    await this.mail.send(membershipTicketUpdateEmail(params), {
      to: params.to,
    });
  }

  // =================================================================
  //  5. MÉTODOS ADMINISTRATIVOS DE PLANES Y USUARIOS
  // =================================================================
  async getUsersWithPlans() {
    try {
      const snapshot = await this.db.collection('users').get();
      const users: any[] = [];
      snapshot.forEach((doc) => {
        const d = doc.data();
        if (d.planName && d.planName !== 'SIN PLAN ACTIVO') {
          users.push({
            uid: doc.id,
            nombre: d.nombre || 'Sin Nombre',
            apellido: d.apellido || '',
            email: d.email || 'No Email',
            planName: d.planName,
            planPrice: d.planPrice || 0,
            vencimiento: d.vencimiento,
            photoUrl: d.photoUrl || '',
          });
        }
      });
      return users;
    } catch (error) {
      return [];
    }
  }

  async createPlan(plan: PlanDto) {
    try {
      const plansCollection = this.db.collection('membresias');
      const snapshot = await plansCollection.get();
      let maxNumber = 0;

      snapshot.forEach((doc) => {
        const docId = doc.id;
        const match = docId.match(/^membresia(\d+)$/);
        if (match) {
          const num = parseInt(match[1], 10);
          if (num > maxNumber) {
            maxNumber = num;
          }
        }
      });

      const nextId = `membresia${maxNumber + 1}`;

      await plansCollection.doc(nextId).set({
        name: plan.name,
        price: Number(plan.price),
        features: plan.features || [],
        recommended: plan.recommended || false,
        order: Number(plan.order) || maxNumber + 1,
      });

      return { success: true, id: nextId };
    } catch (error) {
      console.error('Error creando nuevo plan con ID secuencial:', error);
      throw new InternalServerErrorException('Error creando nuevo plan');
    }
  }

  async updatePlan(id: string, data: Partial<PlanDto>) {
    try {
      await this.db.collection('membresias').doc(id).update(data);
      return { success: true };
    } catch (error) {
      throw new InternalServerErrorException('No se pudo actualizar el plan');
    }
  }

  async deletePlan(id: string) {
    try {
      await this.db.collection('membresias').doc(id).delete();
      return { success: true };
    } catch (error) {
      throw new InternalServerErrorException('Error al eliminar el plan');
    }
  }

  async assignPlanToUser(uid: string, planId: string, planName: string) {
    try {
      let planPrice = 0;
      const planDoc = await this.db.collection('membresias').doc(planId).get();
      if (planDoc.exists) planPrice = Number(planDoc.data()?.price) || 0;

      const today = new Date();
      const paymentDateStr = today.toISOString().split('T')[0];
      const esAnual = planName.toLowerCase().includes('anual');
      const nextExpirationDate = new Date(today);
      if (esAnual) {
        nextExpirationDate.setFullYear(today.getFullYear() + 1);
      } else {
        nextExpirationDate.setDate(today.getDate() + 30);
      }
      const vencimientoStr = nextExpirationDate.toISOString().split('T')[0];

      const userRef = this.db.collection('users').doc(uid);

      await userRef.update({
        planId,
        planName,
        planPrice,
        planStartDate: paymentDateStr,
        vencimiento: vencimientoStr,
        lastPaymentMethod: 'Asignación Administrativa',
        lastExpirationNoticeSent: null,
        updatedAt: new Date(),
      });

      await userRef.collection('paymentHistory').add({
        planId,
        planName,
        price: planPrice,
        paymentDate: paymentDateStr,
        expirationDate: vencimientoStr,
        paymentMethod: 'Asignación Administrativa',
        status: 'RENOVACIÓN ADMIN',
        createdAt: new Date().toISOString(),
      });

      return { success: true };
    } catch (error) {
      throw new InternalServerErrorException('Error al asignar el plan');
    }
  }

  async renewUserPlanManual(uid: string) {
    try {
      const userRef = this.db.collection('users').doc(uid);
      const userSnap = await userRef.get();
      if (!userSnap.exists) {
        throw new NotFoundException('Usuario no encontrado');
      }

      const userData = userSnap.data();
      const planId = userData?.planId || 'renovacion';
      const planName = userData?.planName || 'Membresía FrameGym';
      const planPrice = Number(userData?.planPrice) || 0;

      const today = new Date();
      const paymentDateStr = today.toISOString().split('T')[0];
      const esAnual = planName.toLowerCase().includes('anual');
      const nextExpirationDate = new Date(today);
      if (esAnual) {
        nextExpirationDate.setFullYear(today.getFullYear() + 1);
      } else {
        nextExpirationDate.setDate(today.getDate() + 30);
      }
      const vencimientoStr = nextExpirationDate.toISOString().split('T')[0];

      await userRef.update({
        vencimiento: vencimientoStr,
        planPrice,
        lastExpirationNoticeSent: null,
        updatedAt: new Date(),
      });

      await userRef.collection('paymentHistory').add({
        planId,
        planName,
        price: planPrice,
        paymentDate: paymentDateStr,
        expirationDate: vencimientoStr,
        paymentMethod: userData?.lastPaymentMethod || 'Renovación Manual',
        status: 'RENOVACIÓN ADMIN',
        createdAt: new Date().toISOString(),
      });

      return { success: true };
    } catch (error) {
      throw new InternalServerErrorException('Error al renovar manualmente');
    }
  }

  async countUsersWithPlans() {
    try {
      const snapshot = await this.db.collection('users').get();
      let count = 0;
      snapshot.forEach((doc) => {
        const d = doc.data();
        if (d.planName && d.planName !== 'SIN PLAN ACTIVO') count++;
      });
      return { count };
    } catch (error) {
      return { count: 0 };
    }
  }

  // =================================================================
  //  6. ENVÍO AUTOMÁTICO DE CORREOS (AVISO A PARTIR DE LOS 5 DÍAS)
  // =================================================================
  async checkAndNotifyExpiringMemberships() {
    // Solo los socios que vencen entre hoy y dentro de 5 días (consulta por
    // rango sobre `vencimiento`, guardado como 'YYYY-MM-DD'). Antes se leía
    // la colección `users` completa.
    const hoy = new Date();
    const desde = new Date(hoy.getTime() - 24 * 60 * 60 * 1000)
      .toISOString()
      .split('T')[0];
    const hasta = new Date(hoy.getTime() + 6 * 24 * 60 * 60 * 1000)
      .toISOString()
      .split('T')[0];
    const snapshot = await this.db
      .collection('users')
      .where('vencimiento', '>=', desde)
      .where('vencimiento', '<=', hasta)
      .get();

    for (const doc of snapshot.docs) {
      const data = doc.data();
      if (
        data.email &&
        data.planName &&
        data.planName !== 'SIN PLAN ACTIVO' &&
        data.vencimiento &&
        data.vencimiento !== '---' &&
        data.lastExpirationNoticeSent !== data.vencimiento
      ) {
        const fechaVenc = new Date(`${data.vencimiento}T23:59:59`);
        if (!isNaN(fechaVenc.getTime())) {
          const diffDias = Math.ceil(
            (fechaVenc.getTime() - hoy.getTime()) / (1000 * 60 * 60 * 24),
          );

          if (diffDias <= 5 && diffDias >= 0) {
            await this.enviarCorreoVencimiento({
              email: data.email,
              nombre: data.nombre || 'Socio FrameGym',
              planName: data.planName,
              price: Number(data.planPrice) || 0,
              expirationDate: data.vencimiento,
              diasRestantes: diffDias,
            });

            await this.db.collection('users').doc(doc.id).update({
              lastExpirationNoticeSent: data.vencimiento,
            });
          }
        }
      }
    }
  }

  private async enviarCorreoAdquisicion(params: {
    email: string;
    nombre: string;
    planName: string;
    price: number;
    paymentDate: string;
    expirationDate: string;
    paymentMethod: string;
    folio: string;
    siiDte: any;
    tbkMetadata?: any;
    pdfBuffer: Buffer;
    esUpgrade?: boolean;
    planAnteriorNombre?: string;
    precioAnterior?: number;
  }) {
    await this.mail.send(membershipPurchaseEmail(params), {
      to: params.email,
    });
  }

  private async enviarCorreoVencimiento(params: {
    email: string;
    nombre: string;
    planName: string;
    price: number;
    expirationDate: string;
    diasRestantes: number;
  }) {
    await this.mail.send(membershipExpiringEmail(params), {
      to: params.email,
    });
  }

  private async enviarCorreoCancelacion(params: {
    email: string;
    nombre: string;
    planName: string;
    cancelDate: string;
  }) {
    await this.mail.send(membershipCancelledEmail(params), {
      to: params.email,
    });
  }
}
