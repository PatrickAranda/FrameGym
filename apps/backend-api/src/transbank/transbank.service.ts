// apps/backend-api/src/transbank/transbank.service.ts
import {
  Injectable,
  BadRequestException,
  NotFoundException,
  InternalServerErrorException,
} from '@nestjs/common';
import * as admin from 'firebase-admin';
import {
  WebpayPlus,
  Options,
  IntegrationApiKeys,
  Environment,
  IntegrationCommerceCodes,
} from 'transbank-sdk';
import { TiendaService } from '../tienda/tienda.service';
import { MembershipService } from '../membership/membership.service';

@Injectable()
export class TransbankService {
  private db = admin.firestore();
  private tx: any;

  constructor(
    private readonly tiendaService: TiendaService,
    private readonly membershipService: MembershipService,
  ) {
    const isProd = process.env.TRANSBANK_ENV === 'PRODUCTION';
    const commerceCode =
      process.env.TRANSBANK_COMMERCE_CODE ||
      IntegrationCommerceCodes.WEBPAY_PLUS;
    const apiKey =
      process.env.TRANSBANK_API_KEY || IntegrationApiKeys.WEBPAY;

    this.tx = new WebpayPlus.Transaction(
      new Options(
        commerceCode,
        apiKey,
        isProd ? Environment.Production : Environment.Integration,
      ),
    );
  }

  private formatPaymentTypeLabel(code?: string): string {
    const map: { [key: string]: string } = {
      VD: 'Redcompra Débito (Venta Débito)',
      VN: 'Tarjeta de Crédito (Venta Normal)',
      VC: 'Tarjeta de Crédito (En Cuotas)',
      SI: 'Crédito 3 Cuotas Sin Interés',
      S2: 'Crédito 2 Cuotas Sin Interés',
      NC: 'Crédito N Cuotas Sin Interés',
      VP: 'Tarjeta Prepago',
    };
    return code && map[code] ? map[code] : 'Webpay Plus';
  }

  // =========================================================================
  // 1. INICIAR TRANSACCIÓN WEBPAY PLUS PARA MEMBRESÍAS
  // =========================================================================
  async createMembershipTransaction(body: {
    uid: string;
    planId: string;
    planName: string;
    price: number;
    returnUrl: string;
  }) {
    if (!body.uid || !body.planId || !body.returnUrl) {
      throw new BadRequestException(
        'Faltan parámetros requeridos para iniciar Webpay Plus en Membresías.',
      );
    }

    let amount = Math.round(Number(body.price || 0));
    let officialPlanName = body.planName || 'Plan FrameGym';

    const planDoc = await this.db
      .collection('membresias')
      .doc(body.planId)
      .get();
    if (planDoc.exists) {
      const pData = planDoc.data() || {};
      if (pData.price !== undefined) amount = Math.round(Number(pData.price));
      if (pData.name) officialPlanName = String(pData.name);
    }

    if (amount <= 0) {
      throw new BadRequestException(
        'El monto del plan debe ser mayor a $0 para procesar en Transbank.',
      );
    }

    const userSnap = await this.db.collection('users').doc(body.uid).get();
    const userData = userSnap.data() || {};
    const tienePlanActivo =
      userData.planName &&
      userData.planName !== 'SIN PLAN ACTIVO' &&
      userData.vencimiento &&
      userData.vencimiento !== '---';

    if (tienePlanActivo && userData.planName !== officialPlanName) {
      const precioAnterior = Number(userData.planPrice || 0);
      if (amount < precioAnterior && userData.planStartDate) {
        const startDate = new Date(`${userData.planStartDate}T00:00:00`);
        const today = new Date();
        const diasTranscurridos = Math.floor(
          (today.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24),
        );
        if (diasTranscurridos < 365) {
          const diasFaltantes = 365 - Math.max(0, diasTranscurridos);
          throw new BadRequestException(
            `Restricción de fidelidad: Solo puedes bajar de plan tras cumplir 1 año de permanencia. Te faltan ${diasFaltantes} día(s).`,
          );
        }
      }
    }

    const buyOrder = `FGM-${Date.now().toString().slice(-10)}-${Math.floor(
      100 + Math.random() * 900,
    )}`;
    const sessionId = `MEM-${body.uid.slice(0, 20)}-${Date.now()
      .toString()
      .slice(-6)}`;

    try {
      const createRes = await this.tx.create(
        buyOrder,
        sessionId,
        amount,
        body.returnUrl,
      );

      await this.db
        .collection('transbank_transactions')
        .doc(createRes.token)
        .set({
          token: createRes.token,
          buyOrder,
          sessionId,
          type: 'membership',
          uid: body.uid,
          planId: body.planId,
          planName: officialPlanName,
          amount,
          status: 'INITIALIZED',
          createdAt: new Date().toISOString(),
        });

      return {
        token: createRes.token,
        url: createRes.url,
        buyOrder,
        amount,
      };
    } catch (error: any) {
      console.error('Error creando transacción Webpay Membresía:', error);
      throw new InternalServerErrorException(
        error?.message || 'No se pudo conectar con Transbank Webpay Plus.',
      );
    }
  }

  // =========================================================================
  // 2. INICIAR TRANSACCIÓN WEBPAY PLUS PARA LA TIENDA
  // =========================================================================
  async createStoreTransaction(body: {
    userId: string;
    email: string;
    deliveryMethod: 'pickup' | 'delivery';
    shippingAddress: any;
    pickupBranch?: any;
    returnUrl: string;
  }) {
    if (!body.userId || !body.returnUrl) {
      throw new BadRequestException(
        'Faltan datos del usuario o URL de retorno para iniciar Webpay Plus.',
      );
    }

    const totalAmount =
      await this.tiendaService.calculateCheckoutAmountAndValidateStock(
        body.userId,
      );

    if (totalAmount <= 0) {
      throw new BadRequestException(
        'El carrito está vacío o el monto a pagar no es válido.',
      );
    }

    const buyOrder = `FGS-${Date.now().toString().slice(-10)}-${Math.floor(
      100 + Math.random() * 900,
    )}`;
    const sessionId = `STR-${body.userId.slice(0, 20)}-${Date.now()
      .toString()
      .slice(-6)}`;

    try {
      const createRes = await this.tx.create(
        buyOrder,
        sessionId,
        totalAmount,
        body.returnUrl,
      );

      await this.db
        .collection('transbank_transactions')
        .doc(createRes.token)
        .set({
          token: createRes.token,
          buyOrder,
          sessionId,
          type: 'store',
          userId: body.userId,
          email: body.email || '',
          deliveryMethod: body.deliveryMethod || 'pickup',
          shippingAddress: body.shippingAddress || null,
          pickupBranch: body.pickupBranch || null,
          amount: totalAmount,
          status: 'INITIALIZED',
          createdAt: new Date().toISOString(),
        });

      return {
        token: createRes.token,
        url: createRes.url,
        buyOrder,
        amount: totalAmount,
      };
    } catch (error: any) {
      console.error('Error creando transacción Webpay Tienda:', error);
      throw new InternalServerErrorException(
        error?.message || 'No se pudo iniciar la transacción en Webpay Plus.',
      );
    }
  }

  // =========================================================================
  // 3. CONFIRMAR TRANSACCIÓN (COMMIT) Y EMITIR BOLETA SII + VOUCHER PDF
  // =========================================================================
  async commitTransaction(tokenWs: string) {
    if (!tokenWs || !tokenWs.trim()) {
      throw new BadRequestException('Token de Transbank (token_ws) inválido.');
    }

    const txRef = this.db
      .collection('transbank_transactions')
      .doc(tokenWs.trim());
    const txSnap = await txRef.get();

    if (!txSnap.exists) {
      throw new NotFoundException(
        'No se encontró la sesión de pago asociada a este token_ws.',
      );
    }

    const txData = txSnap.data() || {};

    if (txData.status === 'AUTHORIZED' && txData.completedResult) {
      return txData.completedResult;
    }

    let commitRes: any;
    try {
      commitRes = await this.tx.commit(tokenWs.trim());
    } catch (error: any) {
      await txRef.update({
        status: 'ERROR',
        errorMessage: error?.message || 'Error en commit de Transbank',
        updatedAt: new Date().toISOString(),
      });
      throw new BadRequestException(
        'La transacción fue anulada o expiró en el portal de Webpay Plus.',
      );
    }

    const isAuthorized =
      commitRes &&
      commitRes.response_code === 0 &&
      commitRes.status === 'AUTHORIZED';

    if (!isAuthorized) {
      await txRef.update({
        status: commitRes?.status || 'REJECTED',
        responseCode: commitRes?.response_code ?? -1,
        tbkResponse: commitRes || null,
        updatedAt: new Date().toISOString(),
      });

      return {
        success: false,
        status: commitRes?.status || 'REJECTED',
        responseCode: commitRes?.response_code ?? -1,
        type: txData.type,
        message:
          'El pago fue rechazado por el banco emisor o no pudo ser autorizado en Webpay.',
      };
    }

    const last4 = String(commitRes.card_detail?.card_number || '****').slice(
      -4,
    );
    const paymentTypeLabel = this.formatPaymentTypeLabel(
      commitRes.payment_type_code,
    );
    const installments = Number(commitRes.installments_number || 0);
    const installmentsText =
      installments > 0 ? ` (${installments} cuotas)` : '';
    const formattedMethod = `${paymentTypeLabel}${installmentsText} •••• ${last4} (Aut. ${commitRes.authorization_code})`;

    const tbkMetadata = {
      buyOrder: commitRes.buy_order,
      authorizationCode: commitRes.authorization_code,
      paymentTypeCode: commitRes.payment_type_code || 'VD',
      paymentTypeLabel,
      installmentsNumber: installments,
      cardLast4: last4,
      transactionDate:
        commitRes.transaction_date || new Date().toISOString(),
      accountingDate: commitRes.accounting_date || '',
      vci: commitRes.vci || 'TSY',
      formattedMethod,
    };

    if (txData.type === 'membership') {
      const subResult: any = await this.membershipService.subscribeUser({
        uid: txData.uid,
        planId: txData.planId,
        planName: txData.planName,
        price: txData.amount,
        cardNumber: `•••• •••• •••• ${last4}`,
        expiry: 'WEBPAY',
        saveCard: false,
        customPaymentMethodLabel: formattedMethod,
        tbkMetadata,
      });

      const finalResponse = {
        success: true,
        type: 'membership',
        status: 'AUTHORIZED',
        buyOrder: commitRes.buy_order,
        authorizationCode: commitRes.authorization_code,
        cardLast4: last4,
        paymentType: paymentTypeLabel,
        installments,
        amount: commitRes.amount,
        planName: txData.planName,
        folio: subResult.folio || '',
        siiTrackId: subResult.siiTrackId || '',
        montoNeto: subResult.montoNeto || 0,
        montoIva: subResult.montoIva || 0,
        message: subResult.message,
      };

      await txRef.update({
        status: 'AUTHORIZED',
        tbkResponse: commitRes,
        completedResult: finalResponse,
        updatedAt: new Date().toISOString(),
      });

      return finalResponse;
    }

    const checkoutResult: any = await this.tiendaService.processCheckout(
      txData.userId,
      txData.email,
      {
        deliveryMethod: txData.deliveryMethod,
        shippingAddress: txData.shippingAddress,
        pickupBranch: txData.pickupBranch,
        saveCard: false,
        paymentData: {
          cardNumber: `•••• •••• •••• ${last4}`,
          expiry: 'WEBPAY',
          saveCard: false,
        },
        tbkMetadata,
      },
    );

    const finalStoreResponse = {
      ...checkoutResult,
      success: true,
      type: 'store',
      status: 'AUTHORIZED',
      buyOrder: commitRes.buy_order,
      authorizationCode: commitRes.authorization_code,
      cardLast4: last4,
      paymentType: paymentTypeLabel,
      installments,
      amount: commitRes.amount,
      email: txData.email,
    };

    await txRef.update({
      status: 'AUTHORIZED',
      tbkResponse: commitRes,
      completedResult: finalStoreResponse,
      updatedAt: new Date().toISOString(),
    });

    return finalStoreResponse;
  }

  async getTransactionStatus(tokenWs: string) {
    if (!tokenWs) throw new BadRequestException('Token requerido');
    return await this.tx.status(tokenWs);
  }
}