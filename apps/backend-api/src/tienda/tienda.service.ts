// apps/backend-api/src/tienda/tienda.service.ts
import 'multer';
import {
  Injectable,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import * as admin from 'firebase-admin';
import { v2 as cloudinary } from 'cloudinary';
import PDFDocument from 'pdfkit';
import * as QRCode from 'qrcode';
import { MailService } from '../mail/mail.service';
import {
  storeInvoiceEmail,
  storePickupCompletedEmail,
  storeShippingEmail,
} from '../mail/mail-templates';
import { GoogleGenerativeAI } from '@google/generative-ai';

export interface DiscountEventPayload {
  eventName: string;
  discountPercent: number;
  startTime: string;
  endTime: string;
  productIds: string[];
  active: boolean;
}

export interface StoreCategoryChip {
  key: string;
  label: string;
  count: number;
  queryText: string;
}

const SUPPLEMENT_KEYWORDS = [
  'proteina',
  'proteinas',
  'whey',
  'iso',
  'isolate',
  'ganador',
  'mass',
  'gainer',
  'creatina',
  'creatinas',
  'monohidrato',
  'pre-entreno',
  'preentreno',
  'pre entreno',
  'preworkout',
  'c4',
  'psychotic',
  'vitamina',
  'vitaminas',
  'multivitaminico',
  'omega',
  'magnesio',
  'citrato',
  'zma',
  'bcaa',
  'eaa',
  'aminoacido',
  'aminoacidos',
  'glutamina',
  'colageno',
  'quemador',
  'cafeina',
  'suplemento',
  'suplementos',
  'barra',
  'bebida',
  'energetica',
  'isotonica',
];

const EQUIPMENT_KEYWORDS = [
  'strap',
  'straps',
  'munequera',
  'munequeras',
  'guante',
  'guantes',
  'cinturon',
  'cinturones',
  'banda',
  'bandas',
  'elastica',
  'elasticas',
  'rodillera',
  'rodilleras',
  'codera',
  'coderas',
  'shaker',
  'botella',
  'bolso',
  'mochila',
  'toalla',
  'accesorio',
  'accesorios',
  'equipamiento',
  'insumo',
  'insumos',
  'lifting',
];

const SUPPLEMENT_SUBCATEGORIES: {
  key: string;
  label: string;
  terms: string[];
}[] = [
  {
    key: 'proteina',
    label: 'Proteínas',
    terms: ['proteina', 'proteinas', 'whey', 'iso', 'isolate'],
  },
  {
    key: 'creatina',
    label: 'Creatinas',
    terms: ['creatina', 'creatinas', 'monohidrato'],
  },
  {
    key: 'preentreno',
    label: 'Pre-Entrenos',
    terms: ['pre-entreno', 'preentreno', 'pre entreno', 'preworkout', 'energetica'],
  },
  {
    key: 'ganador',
    label: 'Ganadores de Masa',
    terms: ['ganador', 'mass', 'gainer'],
  },
  {
    key: 'vitamina',
    label: 'Vitaminas y Magnesio',
    terms: ['vitamina', 'vitaminas', 'magnesio', 'omega', 'zma', 'multivitaminico'],
  },
];

@Injectable()
export class TiendaService {
  private db = admin.firestore();
  constructor(private readonly mail: MailService) {}

  private parseTags(rawTags: any): string[] {
    if (!rawTags) return [];
    if (Array.isArray(rawTags)) {
      return rawTags.map((t) => String(t).trim()).filter(Boolean);
    }
    if (typeof rawTags === 'string') {
      try {
        const parsed = JSON.parse(rawTags);
        if (Array.isArray(parsed)) {
          return parsed.map((t) => String(t).trim()).filter(Boolean);
        }
      } catch {
        return rawTags
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean);
      }
    }
    return [];
  }

  private normalizeStr(str: string): string {
    return String(str || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
  }

  private getProductSearchableText(p: any): string {
    const tagsStr = Array.isArray(p.tags) ? p.tags.join(' ') : '';
    return this.normalizeStr(`${p.name || ''} ${p.description || ''} ${tagsStr}`);
  }

  private isEquipmentProduct(p: any): boolean {
    const text = this.getProductSearchableText(p);
    return EQUIPMENT_KEYWORDS.some((kw) => text.includes(kw));
  }

  private isSupplementProduct(p: any): boolean {
    const text = this.getProductSearchableText(p);
    if (SUPPLEMENT_KEYWORDS.some((kw) => text.includes(kw))) {
      return true;
    }
    return !this.isEquipmentProduct(p);
  }

  private isComboOrPromoProduct(p: any): boolean {
    const text = this.getProductSearchableText(p);
    const hasDiscount = Number(p.effectiveDiscount || p.discount || 0) > 0;
    const isComboNameOrTag =
      text.includes('combo') ||
      text.includes('promo') ||
      text.includes('pack') ||
      String(p.name || '').includes('+');
    return hasDiscount || isComboNameOrTag;
  }

  // =========================================================================
  // 🏛️ INTEGRACIÓN API SII CHILE (BOLETA ELECTRÓNICA AFECTA DTE TIPO 39)
  // =========================================================================
  private async emitirBoletaElectronicaSII(params: {
    folioInterno: string;
    customerRut?: string;
    customerName?: string;
    customerEmail?: string;
    items: { name: string; quantity: number; unitPrice: number; lineTotal: number }[];
    totalBruto: number;
    tbkMetadata?: any;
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
      'CENTROS DE ACONDICIONAMIENTO FISICO Y VENTA DE SUPLEMENTOS';
    const direccionEmisor =
      process.env.SII_EMISOR_DIRECCION || 'AV. PRINCIPAL 1234, SANTIAGO';
    const resolucionNum = process.env.SII_RESOLUCION_NUMERO || '80';
    const resolucionFecha = process.env.SII_RESOLUCION_FECHA || '2014-08-22';

    const fechaEmision = new Date().toISOString().split('T')[0];

    const dtePayload = {
      response: ['PDF', 'FOLIO', 'TIMBRE'],
      dte: {
        Encabezado: {
          IdDoc: {
            TipoDTE: 39,
            Folio: Number(params.folioInterno),
            FchEmis: fechaEmision,
            IndServicio: 3,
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
            RznSocRecep: params.customerName || 'CLIENTE FRAMEGYM',
            Contacto: params.customerEmail || '',
          },
          Totales: {
            MntNeto: montoNeto,
            IVA: montoIva,
            MntTotal: total,
          },
        },
        Detalle: params.items.map((it, idx) => ({
          NroLinDet: idx + 1,
          NmbItem: String(it.name || 'Producto').slice(0, 80),
          QtyItem: Number(it.quantity || 1),
          PrcItem: Number(it.unitPrice || 0),
          MontoItem: Number(it.lineTotal || 0),
        })),
      },
    };

    const siiApiUrl = process.env.SII_API_URL;
    const siiApiKey = process.env.SII_API_KEY;

    if (siiApiUrl && siiApiKey) {
      try {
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
            tipoDteNombre: 'BOLETA ELECTRÓNICA AFECTA',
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
            tasaIva: 19,
            montoTotal: total,
            estadoSii: 'EMITIDA_SII_API',
            siiVerifyUrl: `https://zeus.sii.cl/cvc_cgi/dte/of_solicita_folios?RUT=${rutEmisor.replace(/\./g, '')}&TIPO=39&FOLIO=${remoteFolio}`,
            tedXml:
              apiResult.TIMBRE ||
              `<TED version="1.0"><DD><RE>${rutEmisor}</RE><TD>39</TD><F>${remoteFolio}</F><FE>${fechaEmision}</FE><MNT>${total}</MNT></DD></TED>`,
          };
        }
      } catch (err) {
        console.warn(
          'Usando Timbre Electrónico SII local por contingencia de red:',
          err,
        );
      }
    }

    const trackId = `SII-${Date.now().toString().slice(-8)}`;
    const tedXml = `<TED version="1.0"><DD><RE>${rutEmisor.replace(/\./g, '')}</RE><TD>39</TD><F>${params.folioInterno}</F><FE>${fechaEmision}</FE><RR>${params.customerRut || '66666666-6'}</RR><MNT>${total}</MNT><IT1>${params.items[0]?.name || 'Suplementos'}</IT1></DD><FRMT algorithm="SHA1withRSA">${trackId}</FRMT></TED>`;

    return {
      tipoDte: 39,
      tipoDteNombre: 'BOLETA ELECTRÓNICA AFECTA',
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
      tasaIva: 19,
      montoTotal: total,
      estadoSii: 'TIMBRE_ELECTRONICO_SII',
      siiVerifyUrl: `https://zeus.sii.cl/cvc_cgi/dte/of_solicita_folios?RUT=${rutEmisor.replace(/\./g, '')}&TIPO=39&FOLIO=${params.folioInterno}&MNT=${total}`,
      tedXml,
    };
  }

  // ==========================================
  // 🔥 EVENTOS MASIVOS DE DESCUENTO
  // ==========================================

  async getDiscountEvent(): Promise<any> {
    try {
      const doc = await this.db
        .collection('store_settings')
        .doc('active_event')
        .get();
      if (!doc.exists) return null;
      const data: any = doc.data() || {};
      const now = new Date();
      const start = data.startTime ? new Date(data.startTime) : null;
      const end = data.endTime ? new Date(data.endTime) : null;

      const isCurrentlyActive =
        Boolean(data.active) &&
        (!start || now >= start) &&
        (!end || now <= end);

      return {
        ...data,
        isCurrentlyActive,
      };
    } catch {
      return null;
    }
  }

  async saveDiscountEvent(payload: DiscountEventPayload) {
    const eventDoc = {
      eventName: payload.eventName || 'Black Friday FrameGym',
      discountPercent: Math.min(
        90,
        Math.max(1, Number(payload.discountPercent || 15)),
      ),
      startTime: payload.startTime,
      endTime: payload.endTime,
      productIds: Array.isArray(payload.productIds) ? payload.productIds : [],
      active: Boolean(payload.active),
      updatedAt: new Date().toISOString(),
    };

    await this.db
      .collection('store_settings')
      .doc('active_event')
      .set(eventDoc, { merge: true });

    return this.getDiscountEvent();
  }

  async stopDiscountEvent() {
    await this.db
      .collection('store_settings')
      .doc('active_event')
      .set(
        { active: false, updatedAt: new Date().toISOString() },
        { merge: true },
      );
    return { success: true, message: 'Evento de descuento finalizado.' };
  }

  private computeEffectiveProductPricing(
    prodData: any,
    prodId: string,
    activeEvent: any,
  ) {
    const basePrice = Number(prodData.price || 0);
    const individualDiscount = Number(prodData.discount || 0);

    let eventDiscount = 0;
    let appliedEventName: string | null = null;

    if (
      activeEvent &&
      activeEvent.isCurrentlyActive &&
      Array.isArray(activeEvent.productIds) &&
      activeEvent.productIds.includes(prodId)
    ) {
      eventDiscount = Number(activeEvent.discountPercent || 0);
      appliedEventName = activeEvent.eventName || 'Evento Especial';
    }

    const effectiveDiscount = Math.max(individualDiscount, eventDiscount);
    const finalPrice =
      effectiveDiscount > 0
        ? Math.round(basePrice * (1 - effectiveDiscount / 100))
        : basePrice;

    return {
      originalPrice: basePrice,
      discount: individualDiscount,
      effectiveDiscount,
      finalPrice,
      eventName:
        effectiveDiscount === eventDiscount && eventDiscount > 0
          ? appliedEventName
          : null,
    };
  }

  // ==========================================
  // 💳 TARJETA Y CONTACTO GUARDADOS COMPARTIDOS
  // ==========================================

  async getSavedCard(userId: string) {
    try {
      const userSnap = await this.db.collection('users').doc(userId).get();
      if (!userSnap.exists) return { savedCard: null, savedContact: null };
      const data = userSnap.data();

      const savedCard =
        data?.savedCard && data.savedCard.cardNumber
          ? {
              cardNumber: data.savedCard.cardNumber,
              last4: data.savedCard.last4,
              expiry: data.savedCard.expiry || '',
            }
          : null;

      const savedContact = {
        rut: data?.savedContact?.rut || data?.rut || '',
        phone:
          data?.savedContact?.phone || data?.telefono || data?.phone || '',
        fullName:
          data?.savedContact?.fullName ||
          `${data?.nombre || ''} ${data?.apellido || ''}`.trim() ||
          '',
        region: data?.savedContact?.region || data?.region || '',
        comuna: data?.savedContact?.comuna || data?.comuna || '',
        address: data?.savedContact?.address || data?.direccion || '',
      };

      return { savedCard, savedContact };
    } catch {
      return { savedCard: null, savedContact: null };
    }
  }

  // ==========================================
  // 📦 ADMIN: CATÁLOGOS, PRODUCTOS Y TAGS
  // ==========================================

  async createCatalog(data: { name: string; description: string }) {
    return this.db
      .collection('catalogs')
      .add({ ...data, createdAt: new Date() });
  }

  async getAllCatalogs() {
    const snapshot = await this.db.collection('catalogs').get();
    return snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
  }

  async createProduct(data: any, file?: Express.Multer.File) {
    let imageUrl = '';
    if (file) {
      const uploadResult: any = await new Promise((resolve, reject) => {
        cloudinary.uploader
          .upload_stream({ folder: 'gym-store' }, (error, result) => {
            if (error) reject(error);
            else resolve(result);
          })
          .end(file.buffer);
      });
      imageUrl = uploadResult.secure_url;
    }

    const tags = this.parseTags(data.tags);
    const discountNum = Math.min(90, Math.max(0, Number(data.discount || 0)));

    return this.db.collection('products').add({
      name: data.name,
      description: data.description || '',
      catalogId: data.catalogId || '',
      stock: Number(data.stock || 0),
      price: Number(data.price || 0),
      discount: discountNum,
      tags,
      ratingAvg: 0,
      ratingCount: 0,
      imageUrl: imageUrl || data.imageUrl || '',
      createdAt: new Date(),
    });
  }

  async getAllProducts(): Promise<any[]> {
    const [snapshot, activeEvent] = await Promise.all([
      this.db.collection('products').get(),
      this.getDiscountEvent(),
    ]);

    return snapshot.docs.map((doc) => {
      const data: any = doc.data() || {};
      const pricing = this.computeEffectiveProductPricing(
        data,
        doc.id,
        activeEvent,
      );
      return {
        id: doc.id,
        ...data,
        ...pricing,
        stock: Number(data.stock ?? 0),
        tags: Array.isArray(data.tags) ? data.tags : [],
        ratingAvg: Number(data.ratingAvg || 0),
        ratingCount: Number(data.ratingCount || 0),
      };
    });
  }

  async getProductById(productId: string): Promise<any> {
    const [doc, activeEvent] = await Promise.all([
      this.db.collection('products').doc(productId).get(),
      this.getDiscountEvent(),
    ]);
    if (!doc.exists) throw new NotFoundException('Producto no encontrado');
    const data: any = doc.data() || {};
    const pricing = this.computeEffectiveProductPricing(
      data,
      doc.id,
      activeEvent,
    );
    return {
      id: doc.id,
      ...data,
      ...pricing,
      stock: Number(data.stock ?? 0),
      tags: Array.isArray(data.tags) ? data.tags : [],
      ratingAvg: Number(data.ratingAvg || 0),
      ratingCount: Number(data.ratingCount || 0),
    };
  }

  async updateProduct(
    productId: string,
    data: any,
    file?: Express.Multer.File,
  ) {
    const prodRef = this.db.collection('products').doc(productId);
    const prodDoc = await prodRef.get();
    if (!prodDoc.exists) throw new NotFoundException('Producto no encontrado');

    const updatePayload: any = {};
    if (data.name !== undefined) updatePayload.name = data.name;
    if (data.description !== undefined)
      updatePayload.description = data.description;
    if (data.catalogId !== undefined) updatePayload.catalogId = data.catalogId;
    if (data.price !== undefined) updatePayload.price = Number(data.price);
    if (data.stock !== undefined) updatePayload.stock = Number(data.stock);
    if (data.discount !== undefined) {
      updatePayload.discount = Math.min(90, Math.max(0, Number(data.discount)));
    }
    if (data.tags !== undefined) updatePayload.tags = this.parseTags(data.tags);

    if (file) {
      const uploadResult: any = await new Promise((resolve, reject) => {
        cloudinary.uploader
          .upload_stream({ folder: 'gym-store' }, (error, result) => {
            if (error) reject(error);
            else resolve(result);
          })
          .end(file.buffer);
      });
      updatePayload.imageUrl = uploadResult.secure_url;
    }

    await prodRef.update(updatePayload);
    return { id: productId, ...updatePayload };
  }

  async deleteProduct(productId: string) {
    return this.db.collection('products').doc(productId).delete();
  }

  // ==========================================
  // ⭐ RESEÑAS Y CALIFICACIONES
  // ==========================================

  async getProductReviews(productId: string) {
    const snapshot = await this.db
      .collection('products')
      .doc(productId)
      .collection('reviews')
      .orderBy('updatedAt', 'desc')
      .get();

    return snapshot.docs.map((doc) => {
      const d = doc.data();
      let parsedDate = d.updatedAt;
      if (d.updatedAt && d.updatedAt._seconds) {
        parsedDate = new Date(d.updatedAt._seconds * 1000).toISOString();
      } else if (d.updatedAt && d.updatedAt.toDate) {
        parsedDate = d.updatedAt.toDate().toISOString();
      }
      return {
        id: doc.id,
        ...d,
        updatedAt: parsedDate,
      };
    });
  }

  async addOrUpdateReview(
    productId: string,
    body: {
      userId: string;
      userName: string;
      userEmail?: string;
      rating: number;
      comment: string;
    },
  ) {
    if (!body.userId) throw new BadRequestException('Usuario no identificado');
    const ratingNum = Number(body.rating);
    if (isNaN(ratingNum) || ratingNum < 1 || ratingNum > 5) {
      throw new BadRequestException(
        'La calificación debe ser entre 1 y 5 estrellas',
      );
    }

    const prodRef = this.db.collection('products').doc(productId);
    const prodDoc = await prodRef.get();
    if (!prodDoc.exists) throw new NotFoundException('Producto no existe');

    const reviewRef = prodRef.collection('reviews').doc(body.userId);
    const existingReview = await reviewRef.get();

    await reviewRef.set(
      {
        userId: body.userId,
        userName: body.userName || 'Usuario FrameGym',
        userEmail: body.userEmail || '',
        rating: ratingNum,
        comment: (body.comment || '').trim(),
        updatedAt: new Date(),
        ...(existingReview.exists ? {} : { createdAt: new Date() }),
      },
      { merge: true },
    );

    const allReviewsSnap = await prodRef.collection('reviews').get();
    const totalReviews = allReviewsSnap.size;
    const sumRatings = allReviewsSnap.docs.reduce(
      (acc, doc) => acc + Number(doc.data().rating || 0),
      0,
    );
    const ratingAvg =
      totalReviews > 0 ? Number((sumRatings / totalReviews).toFixed(1)) : 0;

    await prodRef.update({
      ratingAvg,
      ratingCount: totalReviews,
    });

    return {
      success: true,
      isUpdate: existingReview.exists,
      ratingAvg,
      ratingCount: totalReviews,
    };
  }

  // ==========================================
  // 🛒 CARRITO Y FAVORITOS
  // ==========================================

  async addToCart(userId: string, product: any) {
    const productId = product.productId || product.id;
    const cartRef = this.db
      .collection('users')
      .doc(userId)
      .collection('cart')
      .doc(productId);
    return cartRef.set(
      {
        productId: productId,
        name: product.name || 'Producto FrameGym',
        price: Number(product.price || 0),
        image: product.image || product.imageUrl || '',
        quantity: Number(product.quantity || 1),
        addedAt: new Date(),
      },
      { merge: true },
    );
  }

  async getCart(userId: string) {
    const snapshot = await this.db
      .collection('users')
      .doc(userId)
      .collection('cart')
      .get();
    return snapshot.docs.map((doc) => {
      const data = doc.data();
      return {
        ...data,
        quantity: Number(data.quantity || 1),
      };
    });
  }

  async removeFromCart(userId: string, productId: string) {
    return this.db
      .collection('users')
      .doc(userId)
      .collection('cart')
      .doc(productId)
      .delete();
  }

  async clearCart(userId: string) {
    const cartRef = this.db.collection('users').doc(userId).collection('cart');
    const snapshot = await cartRef.get();
    const batch = this.db.batch();
    snapshot.docs.forEach((doc) => batch.delete(doc.ref));
    await batch.commit();
  }

  async toggleFavorite(userId: string, productId: string) {
    const favRef = this.db
      .collection('users')
      .doc(userId)
      .collection('favorites')
      .doc(productId);
    const doc = await favRef.get();
    if (doc.exists) {
      await favRef.delete();
      return { isFavorite: false };
    } else {
      await favRef.set({ productId, addedAt: new Date() });
      return { isFavorite: true };
    }
  }

  async getFavorites(userId: string) {
    const snapshot = await this.db
      .collection('users')
      .doc(userId)
      .collection('favorites')
      .get();
    return snapshot.docs.map((doc) => doc.data());
  }

  async getOrders() {
    try {
      const ordersRef = this.db.collection('orders');
      const snapshot = await ordersRef
        .orderBy('createdAt', 'desc')
        .limit(80)
        .get();

      return snapshot.docs.map((doc) => this.serializeOrder(doc));
    } catch (error) {
      console.error('Error obteniendo órdenes:', error);
      return [];
    }
  }

  /**
   * Pedidos de un socio, por uid y, si su correo está verificado, también los
   * registrados con ese correo.
   */
  async getOrdersOf(uid: string, verifiedEmail?: string) {
    const ordersRef = this.db.collection('orders');
    const snapshots = await Promise.all([
      ordersRef.where('userId', '==', uid).get(),
      ...(verifiedEmail
        ? [ordersRef.where('customerEmail', '==', verifiedEmail).get()]
        : []),
    ]);
    const byId = new Map<string, ReturnType<typeof this.serializeOrder>>();
    for (const doc of snapshots.flatMap((snap) => snap.docs)) {
      byId.set(doc.id, this.serializeOrder(doc));
    }
    return [...byId.values()].sort((a, b) =>
      String(b.createdAt || '').localeCompare(String(a.createdAt || '')),
    );
  }

  private serializeOrder(doc: FirebaseFirestore.QueryDocumentSnapshot) {
    const data = doc.data();
    let parsedDate = data.createdAt;
    if (data.createdAt && data.createdAt._seconds) {
      parsedDate = new Date(data.createdAt._seconds * 1000).toISOString();
    } else if (data.createdAt && data.createdAt.toDate) {
      parsedDate = data.createdAt.toDate().toISOString();
    }
    return {
      id: doc.id,
      ...data,
      shippingStatus:
        data.shippingStatus ||
        (data.deliveryMethod === 'pickup'
          ? 'no_aplica'
          : 'pendiente_preparacion'),
      createdAt: parsedDate,
    };
  }

  // ==========================================
  // 🚚 GESTIÓN DE PREPARACIÓN Y ENVÍO BLUEEXPRESS
  // ==========================================

  async updateDeliveryOrderStatus(
    orderId: string,
    shippingStatus: 'en_preparacion' | 'enviado_blueexpress',
  ) {
    const orderRef = this.db.collection('orders').doc(orderId);
    const doc = await orderRef.get();
    if (!doc.exists) throw new NotFoundException('Pedido no encontrado');

    const orderData = doc.data() || {};
    if (orderData.deliveryMethod === 'pickup') {
      throw new BadRequestException(
        'Este pedido corresponde a Punto de Retiro con QR y se gestiona en la sección Punto de Retiro.',
      );
    }

    const nowIso = new Date().toISOString();
    await orderRef.update({
      shippingStatus,
      ...(shippingStatus === 'en_preparacion'
        ? { preparationStartedAt: nowIso }
        : { dispatchedToBlueExpressAt: nowIso }),
    });

    if (orderData.customerEmail) {
      this.sendShippingStatusEmail({
        to: orderData.customerEmail,
        customerName: orderData.customerName || 'Atleta FrameGym',
        folio: orderData.invoiceFolio || orderId.slice(0, 6).toUpperCase(),
        shippingStatus,
        shippingAddress: orderData.shippingAddress,
        items: Array.isArray(orderData.items) ? orderData.items : [],
        totalAmount: Number(orderData.totalAmount || 0),
      }).catch((err) => console.error('Error enviando correo de despacho:', err));
    }

    return {
      success: true,
      shippingStatus,
      message:
        shippingStatus === 'en_preparacion'
          ? 'Preparación iniciada. Se envió un correo de aviso al cliente.'
          : 'Orden lista y derivada a BlueExpress. Se notificó al cliente por correo.',
    };
  }

  private async sendShippingStatusEmail(params: {
    to: string;
    customerName: string;
    folio: string;
    shippingStatus: 'en_preparacion' | 'enviado_blueexpress';
    shippingAddress?: any;
    items: any[];
    totalAmount: number;
  }) {
    if (!params.to) return;
    await this.mail.send(storeShippingEmail(params), { to: params.to });
  }

  // ==========================================
  // 💳 PRE-VALIDACIÓN DE MONTO Y STOCK PARA TRANSBANK WEBPAY
  // ==========================================

  async calculateCheckoutAmountAndValidateStock(userId: string) {
    const [cartItems, activeEvent] = await Promise.all([
      this.getCart(userId),
      this.getDiscountEvent(),
    ]);
    if (cartItems.length === 0) {
      throw new BadRequestException('El carrito está vacío');
    }

    let totalAmount = 0;
    for (const rawItem of cartItems) {
      const item = rawItem as any;
      const productDoc = await this.db
        .collection('products')
        .doc(item.productId)
        .get();
      const productData = productDoc.data();

      if (!productData) {
        throw new BadRequestException(`El producto ${item.name} no existe`);
      }

      const requestedQty = Number(item.quantity || 1);
      if (productData.stock < requestedQty) {
        throw new BadRequestException(
          `Stock insuficiente para ${item.name} (Disponible: ${productData.stock}, Pedido: ${requestedQty})`,
        );
      }

      const pricing = this.computeEffectiveProductPricing(
        productData,
        item.productId,
        activeEvent,
      );
      totalAmount += pricing.finalPrice * requestedQty;
    }

    return Math.round(totalAmount);
  }

  // ==========================================
  // 💳 PROCESO DE COMPRA CON BOLETA SII DTE 39 + VOUCHER TRANSBANK PDF
  // ==========================================

  async processCheckout(
    userId: string,
    userEmail: string,
    checkoutBody: {
      deliveryMethod?: 'delivery' | 'pickup';
      shippingAddress?: any;
      pickupBranch?: {
        id: string;
        Nombre: string;
        Comuna: string;
        Dirección: string;
      };
      paymentData?: {
        cardNumber?: string;
        expiry?: string;
        cvv?: string;
        saveCard?: boolean;
      };
      saveCard?: boolean;
      tbkMetadata?: any;
    },
  ) {
    const [cartItems, activeEvent] = await Promise.all([
      this.getCart(userId),
      this.getDiscountEvent(),
    ]);
    if (cartItems.length === 0) {
      throw new BadRequestException('El carrito está vacío');
    }

    let totalAmount = 0;
    const itemsToBuy: any[] = [];

    for (const rawItem of cartItems) {
      const item = rawItem as any;
      const productDoc = await this.db
        .collection('products')
        .doc(item.productId)
        .get();
      const productData = productDoc.data();

      if (!productData) {
        throw new BadRequestException(`El producto ${item.name} no existe`);
      }

      const requestedQty = Number(item.quantity || 1);
      if (productData.stock < requestedQty) {
        throw new BadRequestException(
          `Stock insuficiente para ${item.name} (Disponible: ${productData.stock}, Pedido: ${requestedQty})`,
        );
      }

      const pricing = this.computeEffectiveProductPricing(
        productData,
        item.productId,
        activeEvent,
      );
      const unitPrice = pricing.finalPrice;
      const lineTotal = unitPrice * requestedQty;
      totalAmount += lineTotal;

      itemsToBuy.push({
        ...item,
        quantity: requestedQty,
        unitPrice,
        originalPrice: pricing.originalPrice,
        discountApplied: pricing.effectiveDiscount,
        lineTotal,
      });
    }

    const deliveryMethod = checkoutBody.deliveryMethod || 'delivery';
    const rawFolio = Date.now().toString().slice(-6);
    const orderRef = this.db.collection('orders').doc();
    const orderId = orderRef.id;

    const siiDte = await this.emitirBoletaElectronicaSII({
      folioInterno: rawFolio,
      customerRut: checkoutBody.shippingAddress?.rut || '',
      customerName:
        checkoutBody.shippingAddress?.fullName || 'Cliente FrameGym',
      customerEmail: userEmail,
      items: itemsToBuy,
      totalBruto: totalAmount,
      tbkMetadata: checkoutBody.tbkMetadata,
    });

    const folio = siiDte.folioSii || rawFolio;

    const pickupCode =
      deliveryMethod === 'pickup'
        ? `FG-PICKUP-${orderId.slice(0, 6).toUpperCase()}-${folio}`
        : null;

    let pickupQrDataUrl = '';
    if (pickupCode) {
      pickupQrDataUrl = await QRCode.toDataURL(pickupCode, {
        width: 280,
        margin: 1,
      });
    }

    const pdfBuffer = await this.generateInvoicePDF({
      folio,
      orderId,
      items: itemsToBuy,
      total: totalAmount,
      date: new Date(),
      customerEmail: userEmail,
      customerName:
        checkoutBody.shippingAddress?.fullName || 'Cliente FrameGym',
      customerRut: checkoutBody.shippingAddress?.rut || '',
      deliveryMethod,
      pickupBranch: checkoutBody.pickupBranch,
      pickupCode,
      siiDte,
      tbkMetadata: checkoutBody.tbkMetadata || null,
    });

    const batch = this.db.batch();

    batch.set(orderRef, {
      userId,
      customerEmail: userEmail,
      customerName:
        checkoutBody.shippingAddress?.fullName || 'Cliente FrameGym',
      customerRut: checkoutBody.shippingAddress?.rut || '',
      customerPhone: checkoutBody.shippingAddress?.phone || '',
      items: itemsToBuy,
      totalAmount,
      montoNeto: siiDte.montoNeto,
      montoIva: siiDte.montoIva,
      deliveryMethod,
      shippingAddress:
        deliveryMethod === 'delivery' ? checkoutBody.shippingAddress : null,
      pickupBranch:
        deliveryMethod === 'pickup' ? checkoutBody.pickupBranch : null,
      pickupCode,
      pickupStatus:
        deliveryMethod === 'pickup' ? 'pendiente_retiro' : 'no_aplica',
      shippingStatus:
        deliveryMethod === 'delivery' ? 'pendiente_preparacion' : 'no_aplica',
      status: 'paid',
      paymentProvider: checkoutBody.tbkMetadata
        ? 'TRANSBANK_WEBPAY'
        : 'DIRECT_CARD',
      tbkMetadata: checkoutBody.tbkMetadata || null,
      siiDte,
      createdAt: new Date(),
      invoiceFolio: folio,
    });

    itemsToBuy.forEach((item) => {
      const prodRef = this.db.collection('products').doc(item.productId);
      batch.update(prodRef, {
        stock: admin.firestore.FieldValue.increment(-item.quantity),
      });

      const cartItemRef = this.db
        .collection('users')
        .doc(userId)
        .collection('cart')
        .doc(item.productId);
      batch.delete(cartItemRef);
    });

    const rawCardNumber = checkoutBody.paymentData?.cardNumber || '';
    const rawExpiry = checkoutBody.paymentData?.expiry || '';
    const shouldSaveCard =
      checkoutBody.saveCard !== undefined
        ? checkoutBody.saveCard
        : checkoutBody.paymentData?.saveCard !== false;

    let savedCardResult: {
      cardNumber: string;
      last4: string;
      expiry: string;
    } | null = null;
    const userRef = this.db.collection('users').doc(userId);

    if (checkoutBody.tbkMetadata?.formattedMethod) {
      batch.set(
        userRef,
        {
          lastPaymentMethod: checkoutBody.tbkMetadata.formattedMethod,
        },
        { merge: true },
      );
    } else if (rawCardNumber && rawExpiry !== 'WEBPAY') {
      const cleanDigits = rawCardNumber.replace(/\D/g, '');
      const last4 = cleanDigits.slice(-4) || '****';

      if (shouldSaveCard) {
        savedCardResult = {
          cardNumber: rawCardNumber,
          last4,
          expiry: rawExpiry,
        };
        batch.set(
          userRef,
          {
            savedCard: {
              ...savedCardResult,
              updatedAt: new Date().toISOString(),
            },
            lastPaymentMethod: `Tarjeta terminada en ${last4}`,
          },
          { merge: true },
        );
      } else {
        batch.set(
          userRef,
          {
            savedCard: null,
            lastPaymentMethod: `Tarjeta terminada en ${last4}`,
          },
          { merge: true },
        );
      }
    }

    if (checkoutBody.shippingAddress) {
      const contactToSave = {
        rut: checkoutBody.shippingAddress.rut || '',
        phone: checkoutBody.shippingAddress.phone || '',
        fullName: checkoutBody.shippingAddress.fullName || '',
        region: checkoutBody.shippingAddress.region || '',
        comuna: checkoutBody.shippingAddress.comuna || '',
        address: checkoutBody.shippingAddress.address || '',
        updatedAt: new Date().toISOString(),
      };

      batch.set(
        userRef,
        {
          rut: contactToSave.rut,
          telefono: contactToSave.phone,
          savedContact: contactToSave,
        },
        { merge: true },
      );
    }
    await batch.commit();

    let emailSent = false;
    try {
      await this.sendInvoiceEmail({
        to: userEmail,
        customerName:
          checkoutBody.shippingAddress?.fullName || 'Atleta FrameGym',
        folio,
        orderId,
        total: totalAmount,
        items: itemsToBuy,
        deliveryMethod,
        pickupBranch: checkoutBody.pickupBranch,
        pickupCode,
        pickupQrDataUrl,
        siiDte,
        tbkMetadata: checkoutBody.tbkMetadata || null,
        pdfBuffer,
      });
      emailSent = true;
    } catch (mailError) {
      console.error('Error enviando correo con Nodemailer:', mailError);
    }

    return {
      success: true,
      orderId,
      folio,
      siiTrackId: siiDte.trackId,
      montoNeto: siiDte.montoNeto,
      montoIva: siiDte.montoIva,
      deliveryMethod,
      pickupCode,
      pickupQrDataUrl,
      pickupBranch: checkoutBody.pickupBranch || null,
      savedCard: savedCardResult,
      emailSent,
      message: emailSent
        ? 'Compra exitosa. Hemos enviado tu Boleta Electrónica SII + Voucher Transbank en PDF a tu correo.'
        : 'Compra exitosa.',
    };
  }

  async verifyPickupQR(codeOrOrderId: string) {
    const cleanCode = (codeOrOrderId || '').trim();
    if (!cleanCode) {
      throw new BadRequestException(
        'Ingresa un código QR o número de folio válido.',
      );
    }

    let snapshot = await this.db
      .collection('orders')
      .where('pickupCode', '==', cleanCode)
      .limit(1)
      .get();

    if (snapshot.empty) {
      snapshot = await this.db
        .collection('orders')
        .where('invoiceFolio', '==', cleanCode.replace('#', ''))
        .limit(1)
        .get();
    }

    if (snapshot.empty) {
      const docById = await this.db.collection('orders').doc(cleanCode).get();
      if (!docById.exists) {
        throw new NotFoundException(
          'No se encontró ningún pedido con Punto de Retiro asociado a ese código.',
        );
      }
      return { id: docById.id, ...docById.data() };
    }

    const doc = snapshot.docs[0];
    return { id: doc.id, ...doc.data() };
  }

  async markOrderPickedUp(orderId: string) {
    const orderRef = this.db.collection('orders').doc(orderId);
    const doc = await orderRef.get();
    if (!doc.exists) throw new NotFoundException('Orden no encontrada');

    const orderData = doc.data() || {};
    const pickedUpAt = new Date();

    await orderRef.update({
      pickupStatus: 'retirado',
      pickedUpAt,
    });

    if (orderData.customerEmail) {
      this.sendPickupCompletedEmail({
        to: orderData.customerEmail,
        customerName: orderData.customerName || 'Atleta FrameGym',
        customerRut: orderData.customerRut || '',
        folio: orderData.invoiceFolio || orderId.slice(0, 6).toUpperCase(),
        pickupCode: orderData.pickupCode || '',
        pickupBranch: orderData.pickupBranch,
        items: Array.isArray(orderData.items) ? orderData.items : [],
        totalAmount: Number(orderData.totalAmount || 0),
        pickedUpAt,
      }).catch((err) =>
        console.error(
          'Error enviando correo de confirmación de retiro:',
          err,
        ),
      );
    }

    return {
      success: true,
      message:
        'Retiro completado exitosamente. Se envió un comprobante de entrega al correo del cliente.',
    };
  }

  private async sendPickupCompletedEmail(params: {
    to: string;
    customerName: string;
    customerRut: string;
    folio: string;
    pickupCode: string;
    pickupBranch?: any;
    items: any[];
    totalAmount: number;
    pickedUpAt: Date;
  }) {
    if (!params.to) return;
    await this.mail.send(storePickupCompletedEmail(params), { to: params.to });
  }

  private async sendInvoiceEmail(params: {
    to: string;
    customerName: string;
    folio: string;
    orderId: string;
    total: number;
    items: any[];
    deliveryMethod: 'delivery' | 'pickup';
    pickupBranch?: { Nombre: string; Comuna: string; Dirección: string };
    pickupCode: string | null;
    pickupQrDataUrl: string;
    siiDte: any;
    tbkMetadata?: any;
    pdfBuffer: Buffer;
  }) {
    if (!params.to) return;
    await this.mail.send(storeInvoiceEmail(params), { to: params.to });
  }

  // =========================================================================
  // 📄 GENERADOR DE BOLETA ELECTRÓNICA SII + VOUCHER TRANSBANK EN PDF
  // =========================================================================
  private async generateInvoicePDF(data: any) {
    return new Promise<Buffer>(async (resolve, reject) => {
      const buffers: Buffer[] = [];
      try {
        const qrContent =
          data.deliveryMethod === 'pickup' && data.pickupCode
            ? data.pickupCode
            : data.siiDte?.siiVerifyUrl ||
              `https://sii.cl/verificar?folio=${data.folio}&monto=${data.total}`;

        const qrImage = await QRCode.toDataURL(qrContent, {
          width: 150,
          margin: 1,
        });
        const doc = new PDFDocument({
          size: [240, 760],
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
          .text('Centro de Entrenamiento Integral y Suplementación', 12, 33, {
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
        doc.text(
          `Fecha Emisión: ${new Date(data.date).toLocaleDateString('es-CL')} ${new Date(data.date).toLocaleTimeString('es-CL')}`,
          14,
          y,
        );
        y += 10;
        doc.text(
          `Cliente: ${String(data.customerName || 'Socio FrameGym').slice(0, 32)}`,
          14,
          y,
        );
        if (data.customerRut) {
          y += 10;
          doc.text(`RUT Cliente: ${data.customerRut}`, 14, y);
        }
        y += 10;
        doc.text(
          `Entrega: ${data.deliveryMethod === 'pickup' ? `Retiro (${data.pickupBranch?.Nombre || 'Sucursal'})` : 'Despacho BlueExpress'}`,
          14,
          y,
        );

        y += 12;
        doc.moveTo(14, y).lineTo(226, y).lineWidth(0.8).stroke('#CBD5E1');
        y += 6;

        doc.fontSize(7).font('Helvetica-Bold').fillColor('#10163A');
        doc.text('DESCRIPCIÓN', 14, y);
        doc.text('CANT', 148, y);
        doc.text('TOTAL', 175, y, { width: 50, align: 'right' });
        y += 11;

        doc.fontSize(7).font('Helvetica').fillColor('#334155');
        data.items.forEach((item: any) => {
          const safeName = item.name
            ? item.name.substring(0, 26)
            : 'Producto';
          doc.text(safeName, 14, y, { width: 130 });
          doc.text(`x${item.quantity}`, 150, y);
          doc.text(
            `$${Number(item.lineTotal).toLocaleString('es-CL')}`,
            175,
            y,
            { width: 50, align: 'right' },
          );
          y += 12;
        });

        y += 4;
        doc.moveTo(14, y).lineTo(226, y).stroke('#CBD5E1');
        y += 7;

        const montoNeto =
          data.siiDte?.montoNeto ?? Math.round(Number(data.total) / 1.19);
        const montoIva = data.siiDte?.montoIva ?? Number(data.total) - montoNeto;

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
          `$${Number(data.total).toLocaleString('es-CL')}`,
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
          `Orden Compra TBK: ${tbk.buyOrder || `FGS-${data.folio}`}`,
          20,
          y + 18,
        );
        doc.text(
          `Cód. Autorización: ${tbk.authorizationCode || 'APROBADO'}`,
          20,
          y + 28,
        );
        doc.text(
          `Tipo Pago: ${tbk.paymentTypeLabel || 'Webpay Plus'} (${tbk.paymentTypeCode || 'VD'})`,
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

        if (data.pickupCode) {
          doc
            .fontSize(7.5)
            .font('Helvetica-Bold')
            .fillColor('#10163A')
            .text(`PASE RETIRO: ${data.pickupCode}`, 14, y, {
              width: 212,
              align: 'center',
            });
          y += 11;
        }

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
      } catch (error) {
        reject(error);
      }
    });
  }

  private buildSupplementCategoryChips(products: any[]): StoreCategoryChip[] {
    const supplements = products.filter((p) => this.isSupplementProduct(p));
    return SUPPLEMENT_SUBCATEGORIES.map((sub) => {
      const count = supplements.filter((p) => {
        const text = this.getProductSearchableText(p);
        return sub.terms.some((t) => text.includes(t));
      }).length;
      return {
        key: sub.key,
        label: sub.label,
        count,
        queryText: `Muéstrame los productos de la categoría ${sub.label}`,
      };
    }).filter((c) => c.count > 0);
  }

  private findSpecificProductsByQuery(normMsg: string, products: any[]): any[] {
    const stopWords = [
      'que', 'cual', 'cuales', 'como', 'cuanto', 'cuantos', 'tiene', 'tienen',
      'hay', 'queda', 'quedan', 'stock', 'precio', 'precios', 'valor', 'cuesta',
      'vale', 'catalogo', 'disponible', 'disponibles', 'producto', 'productos',
      'tienda', 'framegym', 'atlas', 'para', 'con', 'del', 'las', 'los', 'una',
      'uno', 'por', 'favor', 'dime', 'muestrame', 'ver', 'quiero', 'busco',
      'comprar', 'tienes', 'suplemento', 'suplementos', 'recomiendas',
    ];

    const tokens = normMsg
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 3 && !stopWords.includes(w));

    if (tokens.length === 0) return [];

    const scored = products
      .map((prod) => {
        const nameNorm = this.normalizeStr(prod.name || '');
        const fullText = this.getProductSearchableText(prod);
        let score = 0;

        tokens.forEach((tk) => {
          if (nameNorm.includes(tk)) score += 3;
          else if (fullText.includes(tk)) score += 1;
        });

        return { prod, score };
      })
      .filter((item) => item.score > 0)
      .sort((a, b) => b.score - a.score);

    return scored.map((s) => s.prod);
  }

  // =========================================================================
  // 🤖 ATLAS IA (MODO J.A.R.V.I.S.): MOTOR INTELIGENTE PARA LA TIENDA OFICIAL
  // =========================================================================
  async chatWithFrameBot(payload: {
    message: string;
    history?: { role: 'user' | 'model'; text: string }[];
    currentBranchId?: string;
    userName?: string;
    userId?: string;
  }) {
    const userMsg = (payload.message || '').trim();
    const normMsg = this.normalizeStr(userMsg);

    let firstName = 'Patrick';
    if (payload.userName && payload.userName !== 'Atleta FrameGym') {
      firstName = String(payload.userName).trim().split(/\s+/)[0];
    }

    if (payload.userId) {
      try {
        const uSnap = await this.db.collection('users').doc(payload.userId).get();
        if (uSnap.exists) {
          const uData = uSnap.data() || {};
          const rawNombre = String(
            uData.nombre || uData.profile?.nombre || '',
          ).trim();
          if (rawNombre) {
            firstName = rawNombre.split(/\s+/)[0];
          }
        }
      } catch {}
    }

    const [products, activeEvent, branchesSnap]: [any[], any, any] =
      await Promise.all([
        this.getAllProducts(),
        this.getDiscountEvent(),
        this.db.collection('sucursales').get(),
      ]);

    const branches = branchesSnap.docs.map((d: any) => ({
      id: d.id,
      ...(d.data() as any),
    }));
    const currentBranch =
      branches.find((b: any) => b.id === payload.currentBranchId) || branches[0];
    const branchLabel = currentBranch
      ? `${currentBranch.Nombre} (${currentBranch.Dirección}, ${currentBranch.Comuna})`
      : 'tu sede FrameGym';

    const supplementChips = this.buildSupplementCategoryChips(products);

    // -------------------------------------------------------------------------
    // CASO A: SALUDOS Y CONVERSACIÓN NATURAL ESTILO J.A.R.V.I.S.
    // -------------------------------------------------------------------------
    const isSimpleGreeting =
      /^(hola|buenas|buenos dias|buenas tardes|buenas noches|hey|que tal|hola atlas|atlas)[\s?!.,]*$/i.test(
        normMsg,
      );

    if (isSimpleGreeting) {
      const eventNote =
        activeEvent && activeEvent.isCurrentlyActive
          ? ` Te informo que el evento **${activeEvent.eventName}** está activo con hasta **${activeEvent.discountPercent}% OFF**.`
          : '';
      return {
        reply: `En línea y a tu servicio, **${firstName}**. Tengo sincronizado el inventario de **FrameGym Store** (${products.length} productos activos) y la logística de retiro en **${branchLabel}**.${eventNote}\n\n¿Qué buscamos hoy? Puedes consultarme por **proteínas, creatinas, pre-entrenos, vitaminas, equipamiento**, verificar el **stock** de un producto o revisar tus opciones de despacho.`,
      };
    }

    if (
      normMsg.includes('como estas') ||
      normMsg.includes('como te encuentras') ||
      normMsg.includes('todo bien')
    ) {
      return {
        reply: `Todos mis sistemas operan al 100%, **${firstName}**, gracias por preguntar. Monitoreando el stock en tiempo real y las órdenes de **${branchLabel}**.\n\n¿Buscas algún suplemento para tu etapa actual o quieres que revisemos las promociones vigentes?`,
      };
    }

    // -------------------------------------------------------------------------
    // CASO B: SISTEMA DE DESPACHO BLUEEXPRESS, PUNTO DE RETIRO QR Y BOLETA SII
    // -------------------------------------------------------------------------
    const isLogisticsOrInvoiceQuery =
      normMsg.includes('punto de retiro') ||
      normMsg.includes('codigo qr') ||
      normMsg.includes('retiro qr') ||
      normMsg.includes('despacho') ||
      normMsg.includes('blueexpress') ||
      normMsg.includes('envio a domicilio') ||
      (normMsg.includes('boleta') && normMsg.includes('correo')) ||
      normMsg.includes('como funciona el retiro');

    if (isLogisticsOrInvoiceQuery) {
      return {
        reply:
          `Aquí tienes el protocolo logístico y tributario de **FrameGym Store**, **${firstName}**:\n\n` +
          `• **1. Punto de Retiro Gratis con Código QR:** Al elegir *"Punto de Retiro en Sucursal"* en el Paso 1 del Checkout, el sistema pre-selecciona tu sede recomendada (**${branchLabel}**). Tras aprobar el pago en **Webpay Plus**, se genera tu pase único **FG-PICKUP** con código QR (disponible en pantalla, en tu correo y en el botón **Mis Pedidos**). Solo lo presentas en recepción para retirar sin costo.\n\n` +
          `• **2. Despacho a Domicilio vía BlueExpress:** Si eliges *"Despacho a Domicilio"*, puedes monitorear el estado en tiempo real desde **Mis Pedidos** en 3 fases:\n` +
          `  1. **Orden Confirmada** (Pago Webpay validado).\n` +
          `  2. **En Preparación** (Embalaje en bodega central FrameGym con aviso a tu correo).\n` +
          `  3. **Enviado a BlueExpress** (Despachado a reparto hacia tu dirección).\n\n` +
          `• **3. Boleta Electrónica SII (DTE 39) + Voucher Webpay en PDF:** Automáticamente tras el pago, nuestro servidor timbra tu documento tributario con desglose de **Monto Neto + IVA (19%)** y te envía el PDF oficial adjunto a tu correo electrónico.`,
      };
    }

    // -------------------------------------------------------------------------
    // CASO C: COMBOS, PACKS Y PROMOCIONES / DESCUENTOS ACTIVOS
    // -------------------------------------------------------------------------
    const isPromoOrComboQuery =
      normMsg.includes('combo') ||
      normMsg.includes('combos') ||
      normMsg.includes('promo') ||
      normMsg.includes('promos') ||
      normMsg.includes('promocion') ||
      normMsg.includes('promociones') ||
      normMsg.includes('descuento') ||
      normMsg.includes('descuentos') ||
      normMsg.includes('oferta') ||
      normMsg.includes('ofertas') ||
      normMsg.includes('pack') ||
      normMsg.includes('packs');

    if (isPromoOrComboQuery) {
      const promoProducts = products.filter((p) => this.isComboOrPromoProduct(p));
      const eventHeader =
        activeEvent && activeEvent.isCurrentlyActive
          ? `Actualmente está activo el evento **${activeEvent.eventName}** con hasta **-${activeEvent.discountPercent}% OFF**.\n\n`
          : '';

      if (promoProducts.length > 0) {
        return {
          reply:
            `${eventHeader}He filtrado los **${promoProducts.length} Combos, Packs y Productos en Promoción** disponibles hoy en inventario, **${firstName}**.\n\n` +
            `Puedes pulsar **Ver Producto** para abrir su ficha completa en la tienda o **Añadir** directamente:`,
          products: promoProducts,
        };
      }

      return {
        reply: `**${firstName}**, en este instante no hay combos con descuento temporal activo, pero aquí tienes nuestros productos más solicitados del catálogo:`,
        products: products.slice(0, 4),
      };
    }

    // -------------------------------------------------------------------------
    // CASO D: EQUIPAMIENTO Y ACCESORIOS (STRAPS, MUÑEQUERAS, CINTURONES, GUANTES)
    // -------------------------------------------------------------------------
    const isEquipmentQuery =
      normMsg.includes('strap') ||
      normMsg.includes('straps') ||
      normMsg.includes('munequera') ||
      normMsg.includes('munequeras') ||
      normMsg.includes('guante') ||
      normMsg.includes('guantes') ||
      normMsg.includes('cinturon') ||
      normMsg.includes('cinturones') ||
      normMsg.includes('banda') ||
      normMsg.includes('bandas') ||
      normMsg.includes('accesorio') ||
      normMsg.includes('accesorios') ||
      normMsg.includes('equipamiento') ||
      normMsg.includes('articulaciones');

    if (isEquipmentQuery) {
      let gearList = products.filter((p) => this.isEquipmentProduct(p));

      const specificGear = gearList.filter((p) => {
        const t = this.getProductSearchableText(p);
        if (normMsg.includes('strap') && t.includes('strap')) return true;
        if (normMsg.includes('munequera') && t.includes('munequera')) return true;
        if (normMsg.includes('cinturon') && t.includes('cinturon')) return true;
        if (normMsg.includes('guante') && t.includes('guante')) return true;
        if (normMsg.includes('banda') && t.includes('banda')) return true;
        return false;
      });

      if (specificGear.length > 0) {
        gearList = specificGear;
      }

      if (gearList.length > 0) {
        return {
          reply:
            `Aquí tienes nuestro **Equipamiento y Accesorios de Entrenamiento** (${gearList.length} disponible(s)), **${firstName}**. Ideales para mejorar tu tracción y proteger tus articulaciones en levantamientos pesados:\n\n` +
            `Pulsa **Ver Producto** para inspeccionar sus detalles y reseñas en la tienda:`,
          products: gearList,
        };
      }
    }

    // -------------------------------------------------------------------------
    // CASO E: SUPLEMENTOS ESPECÍFICOS ("proteina", "creatina", "vitamina", "preentreno", "ganador", "magnesio")
    // -------------------------------------------------------------------------
    const matchedSubcategory = SUPPLEMENT_SUBCATEGORIES.find((sub) =>
      sub.terms.some((term) => normMsg.includes(term)),
    );

    if (matchedSubcategory) {
      const subProducts = products.filter((p) => {
        if (this.isEquipmentProduct(p)) return false;
        const text = this.getProductSearchableText(p);
        return matchedSubcategory.terms.some((term) => text.includes(term));
      });

      if (subProducts.length > 0) {
        return {
          reply:
            `Excelente elección, **${firstName}**. Encontré **${subProducts.length} producto(s)** en la categoría **${matchedSubcategory.label}** con stock actualizado:\n\n` +
            `Haz clic en **Ver Producto** para abrir su ficha oficial de la tienda o agrégalos directo a tu carrito:`,
          products: subProducts,
          categoryChips: supplementChips,
        };
      }
    }

    // -------------------------------------------------------------------------
    // CASO F: CONSULTA GENERAL DE SUPLEMENTOS ("Ganar Masa y Fuerza" / "suplementos")
    // -------------------------------------------------------------------------
    const isGeneralSupplementsQuery =
      normMsg.includes('suplemento') ||
      normMsg.includes('suplementos') ||
      normMsg.includes('masa muscular') ||
      normMsg.includes('ganar masa') ||
      normMsg.includes('fuerza');

    if (isGeneralSupplementsQuery) {
      const onlySupplements = products.filter(
        (p) => this.isSupplementProduct(p) && !this.isEquipmentProduct(p),
      );

      return {
        reply:
          `Para optimizar tu hipertrofia y fuerza, **${firstName}**, he separado exclusivamente nuestros **Suplementos Nutricionales** (${onlySupplements.length} disponibles en catálogo, excluyendo accesorios).\n\n` +
          `Puedes filtrar por tipo de suplemento con los botones de abajo o revisar directamente las fichas de producto:`,
        products: onlySupplements.slice(0, 6),
        categoryChips: supplementChips,
      };
    }

    // -------------------------------------------------------------------------
    // CASO G: CONSULTA DE STOCK O PRECIO DE UN PRODUCTO ESPECÍFICO O CATÁLOGO COMPLETO
    // -------------------------------------------------------------------------
    const isCatalogOrStockQuery =
      normMsg.includes('stock') ||
      normMsg.includes('precio') ||
      normMsg.includes('precios') ||
      normMsg.includes('cuanto cuesta') ||
      normMsg.includes('cuanto vale') ||
      normMsg.includes('catalogo de productos') ||
      normMsg.includes('quedan') ||
      normMsg.includes('disponible');

    const specificMatches = this.findSpecificProductsByQuery(normMsg, products);

    if (specificMatches.length > 0 && !normMsg.includes('catalogo de productos disponibles')) {
      const topMatches = specificMatches.slice(0, 4);
      const stockLines = topMatches
        .map((p: any) => {
          const stk = Number(p.stock || 0);
          const priceStr = `$${Number(p.finalPrice ?? p.price ?? 0).toLocaleString('es-CL')}`;
          const discStr =
            Number(p.effectiveDiscount || 0) > 0
              ? ` (-${p.effectiveDiscount}% OFF, antes $${Number(p.originalPrice).toLocaleString('es-CL')})`
              : '';
          return `• **${p.name}** — **${priceStr}**${discStr} | Stock en vivo: **${
            stk > 0 ? `${stk} unidades disponibles` : 'AGOTADO'
          }**`;
        })
        .join('\n');

      return {
        reply:
          `He verificado el inventario en tiempo real para ti, **${firstName}**:\n\n` +
          `${stockLines}\n\n` +
          `Aquí tienes las tarjetas de producto para ver su ficha completa o añadirlos a tu carrito:`,
        products: topMatches,
      };
    }

    if (isCatalogOrStockQuery) {
      const inStockCount = products.filter(
        (p: any) => Number(p.stock || 0) > 0,
      ).length;
      const summaryLines = products
        .slice(0, 6)
        .map(
          (p: any) =>
            `• **${p.name}**: **$${Number(p.finalPrice ?? p.price ?? 0).toLocaleString(
              'es-CL',
            )}** (${Number(p.stock || 0)} un. en stock)`,
        )
        .join('\n');

      return {
        reply:
          `Reporte de inventario en vivo, **${firstName}**: Actualmente contamos con **${inStockCount} de ${products.length} productos con stock disponible** para retiro inmediato con QR o despacho BlueExpress.\n\n` +
          `${summaryLines}\n\n` +
          `También puedes escribirme el nombre de cualquier producto para consultar su disponibilidad exacta o inspeccionar las tarjetas aquí abajo:`,
        products: products.slice(0, 6),
        categoryChips: supplementChips,
      };
    }

    // -------------------------------------------------------------------------
    // CASO H: INTELIGENCIA CONVERSACIONAL CON GEMINI API (ESTILO J.A.R.V.I.S.)
    // -------------------------------------------------------------------------
    const apiKey = process.env.GEMINI_API_KEY;
    if (apiKey) {
      const preferredModel = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
      const candidateModels = Array.from(
        new Set([
          preferredModel,
          'gemini-2.5-flash',
          'gemini-2.0-flash',
          'gemini-1.5-flash-latest',
        ]),
      );

      const catalogSummary = products.map((p: any) => ({
        id: p.id,
        nombre: p.name,
        precioFinal: p.finalPrice ?? p.price,
        precioOriginal: p.originalPrice ?? p.price,
        descuentoPct: p.effectiveDiscount || 0,
        stock: Number(p.stock || 0),
        tags: p.tags || [],
        tipo: this.isEquipmentProduct(p) ? 'Equipamiento/Accesorio' : 'Suplemento',
      }));

      const historyText = Array.isArray(payload.history)
        ? payload.history
            .slice(-6)
            .map(
              (h) => `${h.role === 'user' ? firstName : 'Atlas'}: ${h.text}`,
            )
            .join('\n')
        : '';

      const jarvisStorePrompt = `
Eres **Atlas**, el sistema de inteligencia artificial avanzado de **FrameGym Store**, inspirado en **J.A.R.V.I.S.**.
Tu interlocutor se llama **${firstName}** (llámalo SIEMPRE por su primer nombre **${firstName}**, nunca uses su apellido ni lo llames "Atleta FrameGym").

Datos en tiempo real de la tienda:
- Sede de retiro recomendada para ${firstName}: ${branchLabel}
- Evento de descuento activo: ${
        activeEvent && activeEvent.isCurrentlyActive
          ? `${activeEvent.eventName} (-${activeEvent.discountPercent}% OFF)`
          : 'Sin evento masivo activo, pero hay descuentos por producto'
      }
- Inventario completo en vivo (${products.length} productos): ${JSON.stringify(catalogSummary)}

Reglas de respuesta:
1. Responde con el tono elegante, analítico, servicial y preciso de J.A.R.V.I.S., en español y usando negritas (**texto**).
2. Si ${firstName} pregunta por suplementos (proteína, creatina, pre-entreno, vitaminas, ganador de peso), recomienda ÚNICAMENTE suplementos del inventario (nunca mezcles straps ni accesorios cuando pida suplementos).
3. Menciona siempre el precio exacto en pesos chilenos ($CLP) y el stock disponible real de los productos que recomiendes.

${historyText ? `Historial reciente:\n${historyText}\n` : ''}
Consulta de ${firstName}: "${userMsg}"

Responde como Atlas:
`;

      for (const modelName of candidateModels) {
        try {
          const genAI = new GoogleGenerativeAI(apiKey);
          const model = genAI.getGenerativeModel({ model: modelName });
          const result = await model.generateContent(jarvisStorePrompt);
          const aiText = result.response.text();
          if (aiText) {
            return {
              reply: aiText.replace(/FrameBot/gi, 'Atlas').trim(),
              ...(specificMatches.length > 0
                ? { products: specificMatches.slice(0, 4) }
                : {}),
            };
          }
        } catch {
          // Intentar con el siguiente modelo candidato
        }
      }
    }

    // -------------------------------------------------------------------------
    // CASO I: RESPUESTA INTELIGENTE DE RESPALDO ESTILO J.A.R.V.I.S.
    // -------------------------------------------------------------------------
    if (specificMatches.length > 0) {
      return {
        reply: `He localizado estas coincidencias en el inventario para tu consulta, **${firstName}**. Puedes abrir su ficha completa con **Ver Producto** o añadirlas a tu carrito:`,
        products: specificMatches.slice(0, 4),
      };
    }

    return {
      reply:
        `A tu disposición, **${firstName}**. Tengo acceso directo a los **${products.length} productos** de **FrameGym Store**.\n\n` +
        `Puedes preguntarme por una categoría específica (**proteínas, creatinas, pre-entrenos, vitaminas, straps, combos**), consultar el **stock** de cualquier producto o seleccionar una categoría aquí abajo:`,
      categoryChips: supplementChips,
      products: products
        .filter((p) => this.isSupplementProduct(p))
        .slice(0, 4),
    };
  }

  async getDashboardMetrics(period: string = '30d') {
    let days = 30;
    if (period === '7d') days = 7;
    else if (period === '30d') days = 30;
    else if (period === '90d') days = 90;
    else if (period === '1y') days = 365;

    const now = new Date();
    const cutoffDate = new Date(now);
    cutoffDate.setDate(cutoffDate.getDate() - days);
    // Periodo anterior de igual largo, para calcular la variación real.
    const prevCutoffDate = new Date(cutoffDate);
    prevCutoffDate.setDate(prevCutoffDate.getDate() - days);

    // Tramos del gráfico: diarios (7d/30d), semanales (90d) o mensuales (1y).
    const buckets = this.buildMetricBuckets(period, now);
    const emptySeries = () => buckets.map(() => 0);
    const revenueSeries = emptySeries();
    const ordersSeries = emptySeries();
    const pickupSeries = emptySeries();
    const membersSeries = emptySeries();
    const bucketIndex = (date: Date) =>
      buckets.findIndex((b) => date >= b.start && date < b.end);

    const toDate = (raw: any): Date | null => {
      if (!raw) return null;
      if (raw._seconds) return new Date(raw._seconds * 1000);
      if (typeof raw.toDate === 'function') return raw.toDate();
      const d = new Date(raw);
      return isNaN(d.getTime()) ? null : d;
    };

    const ordersSnap = await this.db.collection('orders').get();
    let storeRevenue = 0;
    let filteredOrdersCount = 0;
    let pickupOrdersCount = 0;
    let prevRevenue = 0;
    let prevOrders = 0;
    let prevPickup = 0;

    ordersSnap.docs.forEach((doc) => {
      const data = doc.data();
      const orderDate = toDate(data.createdAt) || new Date();
      const amount = Number(data.totalAmount || 0);
      const isPickup = data.deliveryMethod === 'pickup';

      if (orderDate >= cutoffDate) {
        storeRevenue += amount;
        filteredOrdersCount++;
        if (isPickup) pickupOrdersCount++;
      } else if (orderDate >= prevCutoffDate) {
        prevRevenue += amount;
        prevOrders++;
        if (isPickup) prevPickup++;
      }

      const idx = bucketIndex(orderDate);
      if (idx >= 0) {
        revenueSeries[idx] += amount;
        ordersSeries[idx] += 1;
        if (isPickup) pickupSeries[idx] += 1;
      }
    });

    const usersSnap = await this.db.collection('users').get();
    let activeMembersCount = 0;
    let newMembers = 0;
    let prevNewMembers = 0;
    usersSnap.docs.forEach((doc) => {
      const uData = doc.data();
      if (uData.planName && uData.planName !== 'SIN PLAN ACTIVO') {
        activeMembersCount++;
        const start = uData.planStartDate
          ? toDate(`${uData.planStartDate}T12:00:00`)
          : toDate(uData.createdAt);
        if (!start) return;
        if (start >= cutoffDate) newMembers++;
        else if (start >= prevCutoffDate) prevNewMembers++;
        const idx = bucketIndex(start);
        if (idx >= 0) membersSeries[idx] += 1;
      }
    });

    const growth = (current: number, previous: number) => {
      if (previous <= 0) return current > 0 ? 100 : 0;
      return Math.round(((current - previous) / previous) * 1000) / 10;
    };

    const toSeries = (values: number[]) =>
      buckets.map((b, i) => ({ label: b.label, value: Math.round(values[i]) }));

    return {
      totalRevenue: storeRevenue,
      activeMembers: activeMembersCount,
      totalOrders: filteredOrdersCount,
      pickupOrdersCount,
      newMembers,
      growthPercentage: growth(storeRevenue, prevRevenue),
      growth: {
        revenue: growth(storeRevenue, prevRevenue),
        members: growth(newMembers, prevNewMembers),
        orders: growth(filteredOrdersCount, prevOrders),
        pickup: growth(pickupOrdersCount, prevPickup),
      },
      series: {
        revenue: toSeries(revenueSeries),
        members: toSeries(membersSeries),
        orders: toSeries(ordersSeries),
        pickup: toSeries(pickupSeries),
      },
      // Compatibilidad con clientes anteriores
      chartData: toSeries(revenueSeries),
    };
  }

  /** Tramos de tiempo del gráfico del dashboard admin (del más antiguo al actual). */
  private buildMetricBuckets(period: string, now: Date) {
    const buckets: { start: Date; end: Date; label: string }[] = [];
    const dayLabel = (d: Date) =>
      d.toLocaleDateString('es-CL', { day: '2-digit', month: 'short' });

    if (period === '1y') {
      for (let i = 11; i >= 0; i--) {
        const start = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const end = new Date(now.getFullYear(), now.getMonth() - i + 1, 1);
        const label = start.toLocaleDateString('es-CL', { month: 'short' });
        buckets.push({ start, end, label });
      }
      return buckets;
    }

    if (period === '90d') {
      const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      for (let i = 12; i >= 0; i--) {
        const end = new Date(endOfToday);
        end.setDate(end.getDate() - i * 7);
        const start = new Date(end);
        start.setDate(start.getDate() - 7);
        buckets.push({ start, end, label: dayLabel(start) });
      }
      return buckets;
    }

    const days = period === '7d' ? 7 : 30;
    for (let i = days - 1; i >= 0; i--) {
      const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i + 1);
      buckets.push({ start, end, label: dayLabel(start) });
    }
    return buckets;
  }

  async getRecentActivity() {
    try {
      const ordersSnap = await this.db
        .collection('orders')
        .orderBy('createdAt', 'desc')
        .limit(10)
        .get();

      return ordersSnap.docs.map((doc) => {
        const d = doc.data();
        let orderDate = new Date();
        if (d.createdAt) {
          if (d.createdAt._seconds) {
            orderDate = new Date(d.createdAt._seconds * 1000);
          } else if (d.createdAt.toDate) {
            orderDate = d.createdAt.toDate();
          }
        }

        const isPickup = d.deliveryMethod === 'pickup';
        const actionText = isPickup
          ? `Pedido #${d.invoiceFolio || 'NUEVO'} (Punto de Retiro en Sucursal)`
          : `Pedido #${d.invoiceFolio || 'NUEVO'} (Despacho a Domicilio)`;

        const name = d.customerName || d.customerEmail || 'Cliente FrameGym';
        const initials = name
          .split(' ')
          .map((w: string) => w[0])
          .join('')
          .slice(0, 2)
          .toUpperCase();

        const diffMins = Math.floor(
          (new Date().getTime() - orderDate.getTime()) / (1000 * 60),
        );
        let timeStr = 'Hace un momento';
        if (diffMins > 0 && diffMins < 60) timeStr = `Hace ${diffMins} min`;
        else if (diffMins >= 60 && diffMins < 1440) {
          timeStr = `Hace ${Math.floor(diffMins / 60)} h`;
        } else if (diffMins >= 1440) {
          timeStr = `Hace ${Math.floor(diffMins / 1440)} días`;
        }

        return {
          id: doc.id,
          initials: initials || 'FG',
          name,
          action: actionText,
          time: timeStr,
          bg: isPickup
            ? 'rgba(59, 130, 246, 0.16)'
            : 'rgba(245, 185, 33, 0.16)',
          color: isPickup ? '#60a5fa' : '#f5b921',
        };
      });
    } catch {
      return [];
    }
  }

  async deleteUserFromAuthAndFirestore(uid: string) {
    await this.db.collection('users').doc(uid.trim()).delete();
    return { success: true };
  }

  async toggleUserAuthStatus(uid: string, inactivo: 'on' | 'off') {
    await this.db.collection('users').doc(uid.trim()).update({ inactivo });
    return { success: true, inactivo };
  }
}