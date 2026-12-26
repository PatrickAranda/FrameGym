/**
 * Plantillas de correo de FrameGym. Cada función recibe los datos ya
 * calculados por su servicio y devuelve el asunto, el remitente y el HTML,
 * listo para `MailService.send()`. No leen Firestore ni hacen I/O.
 */
import type { Attachment } from 'nodemailer/lib/mailer';
import {
  attachmentNote,
  button,
  callout,
  clp,
  codeBlock,
  details,
  esc,
  greeting,
  image,
  itemsTable,
  layout,
  note,
  p,
  qrPass,
  richText,
  steps,
  strong,
  toned,
} from './mail-layout';

export interface EmailContent {
  subject: string;
  /** Nombre visible del remitente: "FrameGym Membresías". */
  senderName: string;
  html: string;
  attachments?: Attachment[];
}

/** Enlace a una sección del frontend. Sin FRONTEND_URL no se dibuja el botón. */
export const appLink = (path: string) => {
  const base = (process.env.FRONTEND_URL || '').trim().replace(/\/+$/, '');
  return base ? `${base}${path}` : null;
};

const pdf = (filename: string, content: Buffer): Attachment => ({
  filename,
  content,
  contentType: 'application/pdf',
});

const safeName = (s: string) =>
  String(s || 'FrameGym')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .slice(0, 60);

// ===========================================================================
// MI CUENTA · SEGURIDAD
// ===========================================================================

export function securityCodeEmail(p_: {
  code: string;
  reason: string;
  ttlMinutes: number;
}): EmailContent {
  return {
    subject: 'Tu código de verificación FrameGym',
    senderName: 'FrameGym Seguridad',
    html: layout({
      department: 'Seguridad',
      eyebrow: 'Código de verificación',
      title: 'Confirma que eres tú',
      tone: 'brand',
      preheader: `Tu código vence en ${p_.ttlMinutes} minutos.`,
      body: `
        ${p(`Usa este código para ${strong(p_.reason)}. Vence en ${esc(p_.ttlMinutes)} minutos y solo se puede usar una vez.`)}
        ${codeBlock(p_.code)}
        ${note('Si no fuiste tú, ignora este correo y te recomendamos cambiar tu contraseña desde Mi Cuenta.')}`,
      reason:
        'FrameGym nunca te pedirá este código por teléfono, chat ni redes sociales.',
    }),
  };
}

export function emailVerifyLinkEmail(p_: {
  link: string;
  ttlHours: number;
}): EmailContent {
  return {
    subject: 'Confirma tu correo en FrameGym',
    senderName: 'FrameGym Seguridad',
    html: layout({
      department: 'Seguridad',
      eyebrow: 'Verificación de correo',
      title: 'Confirma que este correo es tuyo',
      tone: 'brand',
      preheader: `El enlace vence en ${p_.ttlHours} horas.`,
      body: `
        ${p(`Toca el botón para ${strong('verificar tu correo en FrameGym')}. El enlace vence en ${esc(p_.ttlHours)} horas y solo se puede usar una vez.`)}
        ${button('Verificar mi correo', p_.link)}
        ${note(`Si el botón no funciona, copia y pega este enlace en tu navegador:<br><span style="word-break:break-all">${esc(p_.link)}</span>`)}
        ${note('Si no creaste una cuenta en FrameGym, ignora este correo.')}`,
      reason:
        'FrameGym nunca te pedirá este enlace por teléfono, chat ni redes sociales.',
    }),
  };
}

export function securityNoticeEmail(p_: {
  title: string;
  message: string;
}): EmailContent {
  return {
    subject: `FrameGym · ${p_.title}`,
    senderName: 'FrameGym Seguridad',
    html: layout({
      department: 'Seguridad',
      eyebrow: 'Aviso de seguridad',
      title: p_.title,
      tone: 'info',
      body: `
        ${p(esc(p_.message))}
        ${details([{ label: 'Fecha', value: new Date().toLocaleString('es-CL', { timeZone: 'America/Santiago' }) }], 'info')}
        ${note('Si no reconoces esta actividad, cambia tu contraseña y contáctanos de inmediato en el Centro de Ayuda.')}
        ${button('Revisar Mi Cuenta', appLink('/mi-cuenta'), 'info')}`,
      reason:
        'Te avisamos de cada cambio importante en tu cuenta para protegerla.',
    }),
  };
}

export function welcomeVerifyEmail(p_: {
  nombre: string;
  link: string;
}): EmailContent {
  return {
    subject: 'Te damos la bienvenida a FrameGym · Confirma tu correo',
    senderName: 'FrameGym',
    html: layout({
      department: 'Cuenta',
      eyebrow: 'Cuenta creada',
      title: '¡Tu cuenta FrameGym está lista!',
      tone: 'brand',
      preheader: 'Confirma tu correo para activar todas las funciones.',
      body: `
        ${greeting(p_.nombre)}
        ${p('Gracias por unirte a FrameGym. Confirma tu correo para proteger tu cuenta y recibir tus boletas, rutinas y avisos de clases.')}
        ${button('Confirmar mi correo', p_.link)}
        ${steps(['Confirma tu correo con el botón', 'Elige tu membresía y tu sede', 'Pide tu primera rutina a Atlas'])}
        ${note(`Si el botón no funciona, copia este enlace en tu navegador:<br>${toned(p_.link)}`)}`,
      reason:
        'Recibes este correo porque creaste una cuenta en FrameGym. Si no fuiste tú, ignóralo.',
    }),
  };
}

export function passwordResetEmail(p_: { link: string }): EmailContent {
  return {
    subject: 'Restablece tu contraseña de FrameGym',
    senderName: 'FrameGym Seguridad',
    html: layout({
      department: 'Seguridad',
      eyebrow: 'Recuperar contraseña',
      title: 'Crea una nueva contraseña',
      tone: 'brand',
      preheader: 'El enlace vence en 1 hora y solo se puede usar una vez.',
      body: `
        ${p('Recibimos una solicitud para restablecer la contraseña de tu cuenta. Usa el botón para crear una nueva. El enlace vence en 1 hora.')}
        ${button('Restablecer contraseña', p_.link)}
        ${note(`Si el botón no funciona, copia este enlace en tu navegador:<br>${toned(p_.link)}`)}
        ${callout('¿No fuiste tú?', 'Ignora este correo: tu contraseña actual sigue funcionando y nadie puede cambiarla sin este enlace.', 'info')}`,
      reason:
        'FrameGym nunca te pedirá tu contraseña por correo, teléfono ni chat.',
    }),
  };
}

// ===========================================================================
// MEMBRESÍAS
// ===========================================================================

export function membershipPurchaseEmail(p_: {
  nombre: string;
  planName: string;
  price: number;
  paymentDate: string;
  expirationDate: string;
  paymentMethod: string;
  folio: string;
  siiDte?: any;
  tbkMetadata?: any;
  pdfBuffer: Buffer;
  esUpgrade?: boolean;
  planAnteriorNombre?: string;
}): EmailContent {
  const anual = p_.planName.toLowerCase().includes('anual');
  const filename = `Boleta_Membresia_FrameGym_${safeName(p_.folio)}.pdf`;
  const tbk = p_.tbkMetadata;
  return {
    subject: p_.esUpgrade
      ? `Mejoraste tu plan a ${p_.planName} · Boleta Nº ${p_.folio}`
      : `Tu membresía ${p_.planName} está activa · Boleta Nº ${p_.folio}`,
    senderName: 'FrameGym Membresías',
    html: layout({
      department: 'Membresías',
      eyebrow: p_.esUpgrade ? 'Mejora de plan' : 'Membresía activa',
      title: p_.esUpgrade
        ? `¡Ya eres ${p_.planName}!`
        : '¡Te damos la bienvenida a FrameGym!',
      tone: 'success',
      preheader: `Plan ${p_.planName} activo hasta ${p_.expirationDate}. Adjuntamos tu boleta.`,
      body: `
        ${greeting(p_.nombre)}
        ${p(
          p_.esUpgrade && p_.planAnteriorNombre
            ? `Tu plan pasó de ${strong(p_.planAnteriorNombre)} a ${strong(p_.planName)}. Los nuevos beneficios ya están disponibles en tu cuenta.`
            : `Tu suscripción al plan ${strong(p_.planName)} quedó activa. Ya puedes reservar clases, usar a Atlas y entrenar en tu sede.`,
        )}
        ${details(
          [
            { label: 'Plan', value: p_.planName, highlight: true },
            {
              label: anual ? 'Valor anual' : 'Valor mensual',
              value: `${clp(p_.price)} ${anual ? '/ año' : '/ mes'}`,
            },
            { label: 'Fecha de pago', value: p_.paymentDate },
            { label: 'Método de pago', value: p_.paymentMethod },
            {
              label: 'Próximo vencimiento',
              value: p_.expirationDate,
              highlight: true,
            },
          ],
          'success',
          'Resumen de tu membresía',
        )}
        ${
          tbk
            ? details(
                [
                  {
                    label: 'Folio boleta SII (DTE 39)',
                    value: `Nº ${p_.folio}`,
                  },
                  { label: 'Track ID SII', value: p_.siiDte?.trackId || '---' },
                  { label: 'Orden de compra', value: tbk.buyOrder },
                  {
                    label: 'Código de autorización',
                    value: tbk.authorizationCode,
                  },
                  {
                    label: 'Neto / IVA (19%)',
                    value: `${clp(p_.siiDte?.montoNeto)} / ${clp(p_.siiDte?.montoIva)}`,
                  },
                ],
                'info',
                'Comprobante Webpay Plus',
              )
            : ''
        }
        ${attachmentNote(filename, `Boleta electrónica SII Nº ${p_.folio}`)}
        ${button('Ver mi membresía', appLink('/membresia'), 'success')}`,
      reason:
        'Recibes este correo porque contrataste o cambiaste una membresía en FrameGym.',
    }),
    attachments: [pdf(filename, p_.pdfBuffer)],
  };
}

export function membershipExpiringEmail(p_: {
  nombre: string;
  planName: string;
  price: number;
  expirationDate: string;
  diasRestantes: number;
}): EmailContent {
  const dias =
    p_.diasRestantes === 0
      ? 'hoy'
      : `en ${p_.diasRestantes} día${p_.diasRestantes === 1 ? '' : 's'}`;
  return {
    subject: `Tu membresía ${p_.planName} vence ${dias}`,
    senderName: 'Atlas · FrameGym Membresías',
    html: layout({
      department: 'Membresías',
      eyebrow: 'Recordatorio de vencimiento',
      title: `Tu plan vence ${dias}`,
      tone: 'warning',
      preheader: `Renueva antes del ${p_.expirationDate} para no perder tus beneficios.`,
      body: `
        ${greeting(p_.nombre)}
        ${p(`Atlas te recuerda que tu membresía ${strong(p_.planName)} vence ${strong(dias)}. Renuévala para seguir entrenando sin interrupciones y conservar tus reservas.`)}
        ${details(
          [
            { label: 'Plan actual', value: p_.planName },
            {
              label: 'Monto de renovación',
              value: clp(p_.price),
              highlight: true,
            },
            {
              label: 'Fecha de vencimiento',
              value: p_.expirationDate,
              highlight: true,
            },
          ],
          'warning',
        )}
        ${button('Renovar membresía', appLink('/membresia'), 'warning')}
        ${note('Si ya renovaste, puedes ignorar este mensaje.')}`,
      reason:
        'Te avisamos una vez, cinco días antes de que venza tu membresía.',
    }),
  };
}

export function membershipCancelledEmail(p_: {
  nombre: string;
  planName: string;
  cancelDate: string;
}): EmailContent {
  return {
    subject: `Confirmamos la baja de tu plan ${p_.planName}`,
    senderName: 'FrameGym Membresías',
    html: layout({
      department: 'Membresías',
      eyebrow: 'Suscripción cancelada',
      title: 'Tu baja fue procesada',
      tone: 'danger',
      body: `
        ${greeting(p_.nombre)}
        ${p(`Te confirmamos que tu suscripción al plan ${strong(p_.planName)} fue dada de baja y recibimos tu comentario. Gracias por ayudarnos a mejorar.`)}
        ${details(
          [
            { label: 'Plan cancelado', value: p_.planName },
            { label: 'Fecha de baja', value: p_.cancelDate },
            { label: 'Cobros futuros', value: 'Ninguno', highlight: true },
          ],
          'danger',
        )}
        ${p('Tu historial de rutinas y progreso queda guardado. Si vuelves, lo encontrarás tal como lo dejaste.')}
        ${button('Volver a FrameGym', appLink('/membresia'), 'brand')}`,
      reason: 'Recibes este correo porque cancelaste tu membresía.',
    }),
  };
}

const TICKET_STATES = {
  EN_TRAMITE: {
    label: 'En trámite',
    tone: 'brand' as const,
    title: 'Estamos revisando tu solicitud',
  },
  CITADO_SEDE: {
    label: 'Te esperamos en sede',
    tone: 'info' as const,
    title: 'Necesitamos verte en tu sede',
  },
  RESUELTO_ONLINE: {
    label: 'Resuelto',
    tone: 'success' as const,
    title: 'Tu solicitud fue resuelta',
  },
};

export function membershipTicketUpdateEmail(p_: {
  userName: string;
  titulo: string;
  estadoTicket: keyof typeof TICKET_STATES;
  respuesta: string;
  actionAppliedMessage?: string;
}): EmailContent {
  const st = TICKET_STATES[p_.estadoTicket] || TICKET_STATES.EN_TRAMITE;
  return {
    subject: `${st.label} · ${p_.titulo}`,
    senderName: 'FrameGym Soporte Membresías',
    html: layout({
      department: 'Soporte membresías',
      eyebrow: `Ticket · ${st.label}`,
      title: st.title,
      tone: st.tone,
      body: `
        ${greeting(p_.userName)}
        ${p(`Administración actualizó tu solicitud ${strong(p_.titulo)}.`)}
        ${callout('Respuesta de administración', p_.respuesta, st.tone, {
          footer: p_.actionAppliedMessage,
        })}
        ${button('Ver mis solicitudes', appLink('/membresia'), st.tone)}`,
      reason: 'Recibes este correo porque abriste una solicitud de membresía.',
    }),
  };
}

// ===========================================================================
// SOPORTE · CENTRO DE AYUDA
// ===========================================================================

export function supportTicketCreatedEmail(p_: {
  ticketId: string;
  asunto: string;
  categoria?: string;
  mensaje?: string;
}): EmailContent {
  const folio = p_.ticketId.slice(0, 8).toUpperCase();
  return {
    subject: `Recibimos tu ticket #${folio} · ${p_.asunto}`,
    senderName: 'FrameGym Soporte',
    html: layout({
      department: 'Centro de ayuda',
      eyebrow: `Ticket #${folio}`,
      title: 'Recibimos tu solicitud',
      tone: 'info',
      preheader: 'Te responderemos por este mismo medio.',
      body: `
        ${p('Gracias por escribirnos. Nuestro equipo ya tiene tu ticket y te avisaremos por correo apenas tengamos una respuesta.')}
        ${details(
          [
            { label: 'Ticket', value: `#${folio}`, highlight: true },
            { label: 'Asunto', value: p_.asunto },
            p_.categoria ? { label: 'Categoría', value: p_.categoria } : null,
            { label: 'Estado', value: 'Abierto' },
          ],
          'info',
        )}
        ${p_.mensaje ? callout('Tu mensaje', p_.mensaje, 'info') : ''}
        ${button('Ver mis tickets', appLink('/soporte'), 'info')}`,
      reason:
        'Recibes este correo porque abriste un ticket en el Centro de Ayuda.',
    }),
  };
}

export function supportTicketAnsweredEmail(p_: {
  ticketId: string;
  asunto: string;
  respuesta: string;
}): EmailContent {
  const folio = p_.ticketId.slice(0, 8).toUpperCase();
  return {
    subject: `Respondimos tu ticket #${folio} · ${p_.asunto}`,
    senderName: 'FrameGym Soporte',
    html: layout({
      department: 'Centro de ayuda',
      eyebrow: `Ticket #${folio} · Respondido`,
      title: 'Tienes una respuesta',
      tone: 'success',
      body: `
        ${p(`Nuestro equipo respondió tu ticket ${strong(p_.asunto)}.`)}
        ${callout('Respuesta de soporte', p_.respuesta, 'success')}
        ${note('Si el problema sigue, abre un nuevo ticket desde el Centro de Ayuda y menciona este número.')}
        ${button('Ver respuesta en la app', appLink('/soporte'), 'success')}`,
      reason:
        'Recibes este correo porque abriste un ticket en el Centro de Ayuda.',
    }),
  };
}

// ===========================================================================
// TIENDA
// ===========================================================================

export function storeInvoiceEmail(p_: {
  customerName: string;
  folio: string;
  total: number;
  items: any[];
  deliveryMethod: 'delivery' | 'pickup';
  pickupBranch?: { Nombre?: string; Comuna?: string; Dirección?: string };
  pickupCode: string | null;
  pickupQrDataUrl?: string;
  siiDte?: any;
  tbkMetadata?: any;
  pdfBuffer: Buffer;
}): EmailContent {
  const filename = `Boleta_SII_FrameGym_${safeName(p_.folio)}.pdf`;
  const attachments: Attachment[] = [pdf(filename, p_.pdfBuffer)];
  const isPickup =
    p_.deliveryMethod === 'pickup' && !!p_.pickupCode && !!p_.pickupQrDataUrl;
  let pickupHtml = '';
  if (isPickup) {
    const b64 = String(p_.pickupQrDataUrl).split('base64,')[1] || '';
    attachments.push({
      filename: `QR_Retiro_${safeName(p_.folio)}.png`,
      content: Buffer.from(b64, 'base64'),
      cid: 'qr_retiro_framegym',
    });
    const b = p_.pickupBranch || {};
    pickupHtml = qrPass({
      cid: 'qr_retiro_framegym',
      code: String(p_.pickupCode),
      place: b.Nombre || 'tu sucursal',
      address: b.Dirección
        ? `${b.Dirección}${b.Comuna ? `, ${b.Comuna}` : ''}`
        : undefined,
    });
  }
  const tbk = p_.tbkMetadata;
  return {
    subject: `Gracias por tu compra · Boleta Nº ${p_.folio}`,
    senderName: 'FrameGym Tienda',
    html: layout({
      department: 'Tienda',
      eyebrow: 'Compra confirmada',
      title: '¡Gracias por tu compra!',
      tone: 'brand',
      preheader: `Total pagado ${clp(p_.total)}. Adjuntamos tu boleta electrónica.`,
      body: `
        ${greeting(p_.customerName)}
        ${p(
          isPickup
            ? 'Tu pedido está pagado. Te avisaremos cuando esté listo y podrás retirarlo con el QR de este correo.'
            : 'Tu pedido está pagado. Te avisaremos por correo cuando lo estemos preparando y cuando salga a despacho.',
        )}
        ${pickupHtml}
        ${itemsTable(
          (p_.items || []).map((it) => ({
            name: it.name,
            qty: it.quantity,
            amount: clp(it.lineTotal ?? it.price),
          })),
          {
            title: `Pedido #${p_.folio}`,
            totals: [
              { label: 'Monto neto', value: clp(p_.siiDte?.montoNeto) },
              { label: 'IVA (19%)', value: clp(p_.siiDte?.montoIva) },
              { label: 'Total pagado', value: clp(p_.total), strong: true },
            ],
          },
        )}
        ${
          tbk
            ? details(
                [
                  { label: 'Orden de compra', value: tbk.buyOrder },
                  {
                    label: 'Código de autorización',
                    value: tbk.authorizationCode,
                  },
                  {
                    label: 'Medio de pago',
                    value: `${tbk.paymentTypeLabel || 'Tarjeta'}${tbk.cardLast4 ? ` •••• ${tbk.cardLast4}` : ''}`,
                  },
                  tbk.installmentsNumber > 0
                    ? { label: 'Cuotas', value: tbk.installmentsNumber }
                    : null,
                  {
                    label: 'Track ID SII (DTE 39)',
                    value: p_.siiDte?.trackId || '---',
                  },
                ],
                'info',
                'Comprobante Webpay Plus',
              )
            : ''
        }
        ${attachmentNote(filename, `Boleta electrónica SII Nº ${p_.folio}`)}
        ${button('Ver mis pedidos', appLink('/tienda'), 'brand')}`,
      reason: 'Recibes este correo porque compraste en la tienda FrameGym.',
    }),
    attachments,
  };
}

export function storeShippingEmail(p_: {
  customerName: string;
  folio: string;
  shippingStatus: 'en_preparacion' | 'enviado_blueexpress';
  shippingAddress?: any;
  items: any[];
}): EmailContent {
  const prep = p_.shippingStatus === 'en_preparacion';
  const a = p_.shippingAddress;
  const address = a
    ? [a.address, a.comuna, a.region].filter(Boolean).join(', ')
    : 'Dirección registrada en tu cuenta';
  return {
    subject: prep
      ? `Estamos preparando tu pedido #${p_.folio}`
      : `Tu pedido #${p_.folio} va en camino`,
    senderName: 'FrameGym Logística',
    html: layout({
      department: 'Tienda · Despacho',
      eyebrow: prep ? 'Pedido en preparación' : 'Pedido despachado',
      title: prep ? 'Estamos preparando tu pedido' : 'Tu pedido va en camino',
      tone: prep ? 'brand' : 'info',
      body: `
        ${greeting(p_.customerName)}
        ${p(
          prep
            ? `Nuestro equipo ya está preparando y embalando los productos de tu pedido ${strong(`#${p_.folio}`)}. Te avisaremos apenas salga a despacho.`
            : `Tu pedido ${strong(`#${p_.folio}`)} salió de nuestra bodega y fue entregado a ${strong('BlueExpress')} para llevarlo a tu domicilio.`,
        )}
        ${steps(
          [
            'Pago confirmado',
            prep ? 'Preparando tu pedido (ahora)' : 'Pedido preparado',
            prep
              ? 'Entrega a BlueExpress'
              : 'En camino con BlueExpress (ahora)',
            'Entrega en tu domicilio',
          ],
          prep ? 'brand' : 'info',
        )}
        ${details(
          [
            { label: 'Pedido', value: `#${p_.folio}`, highlight: true },
            {
              label: 'Operador',
              value: prep ? 'Bodega central FrameGym' : 'BlueExpress Chile',
            },
            { label: 'Destino', value: address },
          ],
          prep ? 'brand' : 'info',
        )}
        ${itemsTable(
          (p_.items || []).map((it) => ({ name: it.name, qty: it.quantity })),
          { title: 'Productos' },
        )}
        ${button('Seguir mi pedido', appLink('/tienda'), prep ? 'brand' : 'info')}`,
      reason: 'Recibes este correo porque compraste en la tienda FrameGym.',
    }),
  };
}

export function storePickupCompletedEmail(p_: {
  customerName: string;
  customerRut?: string;
  folio: string;
  pickupCode: string;
  pickupBranch?: any;
  items: any[];
  totalAmount: number;
  pickedUpAt: Date;
}): EmailContent {
  const branch = p_.pickupBranch?.Nombre || 'Sucursal FrameGym';
  const comuna = p_.pickupBranch?.Comuna || '';
  const when = p_.pickedUpAt.toLocaleString('es-CL', {
    timeZone: 'America/Santiago',
    dateStyle: 'medium',
    timeStyle: 'short',
  });
  return {
    subject: `Retiraste tu pedido #${p_.folio} en ${branch}`,
    senderName: 'FrameGym Punto de Retiro',
    html: layout({
      department: 'Tienda · Retiro',
      eyebrow: 'Retiro completado',
      title: 'Entregamos tu pedido',
      tone: 'success',
      body: `
        ${greeting(p_.customerName)}
        ${p(`Confirmamos que retiraste tu pedido ${strong(`#${p_.folio}`)} en el punto de retiro de ${strong(branch)}. Guarda este correo como comprobante de entrega.`)}
        ${details(
          [
            {
              label: 'Titular verificado',
              value: `${p_.customerName}${p_.customerRut ? ` (${p_.customerRut})` : ''}`,
            },
            { label: 'Código validado', value: p_.pickupCode },
            {
              label: 'Sucursal',
              value: `${branch}${comuna ? ` (${comuna})` : ''}`,
            },
            { label: 'Fecha y hora', value: when, highlight: true },
          ],
          'success',
        )}
        ${itemsTable(
          (p_.items || []).map((it) => ({
            name: it.name,
            qty: it.quantity,
            amount: clp(it.lineTotal ?? it.price),
          })),
          {
            title: 'Productos entregados',
            totals: [
              { label: 'Total', value: clp(p_.totalAmount), strong: true },
            ],
          },
        )}
        ${note('¡Gracias por entrenar y suplementarte con FrameGym!')}`,
      reason:
        'Recibes este correo porque retiraste un pedido de la tienda FrameGym.',
    }),
  };
}

// ===========================================================================
// RUTINAS Y RECETAS (PDF)
// ===========================================================================

export function routinePdfEmail(p_: {
  athleteName: string;
  rutinaNombre: string;
  rutinaDescripcion?: string;
  originLabel: string;
  items: any[];
  pdfBuffer: Buffer;
}): EmailContent {
  const filename = `Rutina_FrameGym_${safeName(p_.rutinaNombre)}.pdf`;
  const items = p_.items || [];
  const totalSeries = items.reduce((n, it) => n + (it.series?.length || 0), 0);
  const groups = Array.from(
    new Set(
      items.map((it) => String(it.grupoMuscular || '').trim()).filter(Boolean),
    ),
  );
  const fmtSerie = (s: any) =>
    `${typeof s.kg === 'number' ? `${s.kg} kg` : String(s.kg ?? '')} × ${s.reps ?? '-'}`;
  return {
    subject: `Tu rutina en PDF: ${p_.rutinaNombre}`,
    senderName: 'Atlas · FrameGym Entrenamiento',
    html: layout({
      department: 'Entrenamiento',
      eyebrow: 'Rutina en PDF',
      title: p_.rutinaNombre,
      tone: 'atlas',
      preheader: `${items.length} ejercicios, ${totalSeries} series. El PDF va adjunto.`,
      body: `
        ${greeting(p_.athleteName)}
        ${p(`Como le pediste a ${strong('Atlas')}, te enviamos tu rutina en PDF lista para tu celular o para imprimir.`)}
        ${p_.rutinaDescripcion ? note(esc(p_.rutinaDescripcion)) : ''}
        ${details(
          [
            { label: 'Tipo', value: p_.originLabel },
            { label: 'Ejercicios', value: items.length },
            { label: 'Series totales', value: totalSeries },
            groups.length
              ? { label: 'Grupos musculares', value: groups.join(', ') }
              : null,
          ],
          'atlas',
        )}
        ${itemsTable(
          items.map((it, i) => ({
            name: `${i + 1}. ${it.nombre}`,
            meta: [it.grupoMuscular, it.equipamiento]
              .filter(Boolean)
              .join(' · '),
            amount: `${it.series?.length || 0} series`,
          })),
          { title: 'Ejercicios' },
        )}
        ${note(
          items
            .slice(0, 1)
            .map((it) =>
              (it.series || []).length
                ? `Ejemplo: ${esc(it.nombre)} → ${(it.series || []).map((s: any) => esc(fmtSerie(s))).join(' · ')}. El detalle de cada serie está en el PDF.`
                : '',
            )
            .join(''),
        )}
        ${attachmentNote(filename, 'Rutina completa con series, cargas y repeticiones')}
        ${button('Abrir Mis Rutinas', appLink('/rutinas'), 'atlas')}`,
      reason: 'Recibes este correo porque pediste a Atlas tu rutina en PDF.',
    }),
    attachments: [pdf(filename, p_.pdfBuffer)],
  };
}

export function recipesPdfEmail(p_: {
  title: string;
  recipes: Array<{
    title: string;
    totalCalories?: number;
    duration?: string;
    macros?: { protein?: number; carbs?: number; fats?: number };
  }>;
  pdfBuffer: Buffer;
}): EmailContent {
  const filename = `${safeName(p_.title || 'Recetario_WikiMuscle')}.pdf`;
  const kcal = p_.recipes.reduce(
    (n, r) => n + (Number(r.totalCalories) || 0),
    0,
  );
  return {
    subject: `Tu recetario en PDF: ${p_.title}`,
    senderName: 'FrameGym Nutrición',
    html: layout({
      department: 'Nutrición · WikiMuscle',
      eyebrow: 'Recetario en PDF',
      title: p_.title,
      tone: 'success',
      preheader: `${p_.recipes.length} recetas seleccionadas en WikiMuscle. El PDF va adjunto.`,
      body: `
        ${p(`Aquí tienes las ${strong(p_.recipes.length)} recetas que elegiste en ${strong('WikiMuscle')}, con ingredientes, preparación y macros.`)}
        ${itemsTable(
          p_.recipes.map((r) => ({
            name: r.title,
            meta: [
              r.duration,
              r.macros
                ? `P ${r.macros.protein || 0} g · C ${r.macros.carbs || 0} g · G ${r.macros.fats || 0} g`
                : '',
            ]
              .filter(Boolean)
              .join(' · '),
            amount: `${Number(r.totalCalories) || 0} kcal`,
          })),
          {
            title: 'Recetas incluidas',
            totals: [
              {
                label: 'Calorías en total',
                value: `${kcal} kcal`,
                strong: true,
              },
            ],
          },
        )}
        ${attachmentNote(filename, 'Recetario con ingredientes y preparación paso a paso')}
        ${button('Explorar más recetas', appLink('/wikimuscle'), 'success')}`,
      reason:
        'Recibes este correo porque pediste un recetario desde WikiMuscle.',
    }),
    attachments: [pdf(filename, p_.pdfBuffer)],
  };
}

// ===========================================================================
// ANUNCIOS
// ===========================================================================

const ANNOUNCEMENT_TYPES: Record<
  string,
  { label: string; tone: 'info' | 'warning' | 'danger' | 'success' | 'brand' }
> = {
  informativo: { label: 'Informativo', tone: 'info' },
  urgente: { label: 'Urgente', tone: 'danger' },
  mantenimiento: { label: 'Mantenimiento', tone: 'warning' },
  evento: { label: 'Evento', tone: 'success' },
  promocion: { label: 'Promoción', tone: 'brand' },
  promoción: { label: 'Promoción', tone: 'brand' },
  horario: { label: 'Horario especial', tone: 'warning' },
};

export function announcementEmail(p_: {
  type: string;
  title: string;
  content: string;
  imageUrl: string | null;
}): EmailContent {
  const key = String(p_.type || '').toLowerCase();
  const t =
    ANNOUNCEMENT_TYPES[key] ||
    Object.entries(ANNOUNCEMENT_TYPES).find(([k]) => key.includes(k))?.[1] ||
    ANNOUNCEMENT_TYPES.informativo;
  const attachments: Attachment[] = [];
  let img = '';
  if (p_.imageUrl?.startsWith('data:image/')) {
    const b64 = p_.imageUrl.split(';base64,').pop();
    if (b64) {
      attachments.push({
        filename: 'anuncio-framegym.jpg',
        content: Buffer.from(b64, 'base64'),
        cid: 'imagen_anuncio_framegym',
      });
      img = image('cid:imagen_anuncio_framegym', p_.title);
    }
  } else if (p_.imageUrl && /^https?:\/\//.test(p_.imageUrl)) {
    img = image(p_.imageUrl, p_.title);
  }
  return {
    subject: `${t.label}: ${p_.title}`,
    senderName: 'FrameGym Comunicados',
    html: layout({
      department: 'Comunicados',
      eyebrow: t.label,
      title: p_.title,
      tone: t.tone,
      body: `
        ${img}
        ${richText(p_.content)}
        ${button('Ver en el tablón', appLink('/dashboard'), t.tone)}`,
      reason: 'Recibes este correo porque eres socio de FrameGym.',
    }),
    attachments,
  };
}

// ===========================================================================
// CLASES Y SESIONES
// ===========================================================================

export type ClassNoticeKind = 'new' | 'started' | 'cancelled' | 'emergency';

const CLASS_KINDS: Record<
  ClassNoticeKind,
  {
    eyebrow: string;
    tone: 'brand' | 'success' | 'danger' | 'warning';
    subject: (t: string, b: string) => string;
    title: (t: string) => string;
  }
> = {
  new: {
    eyebrow: 'Nueva clase grupal',
    tone: 'brand',
    subject: (t, b) => `Nueva clase en ${b}: ${t}`,
    title: (t) => `Nueva clase: ${t}`,
  },
  started: {
    eyebrow: 'Clase en curso · Cupos cerrados',
    tone: 'success',
    subject: (t, b) => `Comenzó ${t} en ${b}`,
    title: (t) => `${t} acaba de comenzar`,
  },
  cancelled: {
    eyebrow: 'Clase cancelada',
    tone: 'danger',
    subject: (t, b) => `Cancelamos ${t} en ${b}`,
    title: (t) => `Cancelamos ${t}`,
  },
  emergency: {
    eyebrow: 'Cierre anticipado',
    tone: 'warning',
    subject: (t, b) => `${t} terminó antes en ${b}`,
    title: (t) => `${t} terminó antes de lo previsto`,
  },
};

export function classNoticeEmail(p_: {
  kind: ClassNoticeKind;
  branchName: string;
  branchLocation: string;
  classTitle: string;
  coachName: string;
  date: string;
  timeRange: string;
  maxSpots: number;
  /** Motivo (cancelación / emergencia) o mensaje adicional. */
  message: string;
}): EmailContent {
  const k = CLASS_KINDS[p_.kind];
  const lead: Record<ClassNoticeKind, string> = {
    new: `Tu sede programó una nueva clase. Hay ${strong(`${p_.maxSpots} cupos`)} y se asignan por orden de reserva.`,
    started:
      'La clase ya está en marcha y los cupos de inscripción quedaron cerrados.',
    cancelled:
      'Lamentamos avisarte que esta clase fue cancelada. Si tenías cupo, ya quedó liberado.',
    emergency:
      'La clase tuvo que terminar antes por un imprevisto. La asistencia de los presentes quedó registrada.',
  };
  const showReason = p_.kind === 'cancelled' || p_.kind === 'emergency';
  return {
    subject: k.subject(p_.classTitle, p_.branchName),
    senderName: p_.branchName || 'FrameGym Clases',
    html: layout({
      department: 'Clases',
      eyebrow: k.eyebrow,
      title: k.title(p_.classTitle),
      tone: k.tone,
      subline: `${p_.branchName} · ${p_.branchLocation}`,
      body: `
        ${p(lead[p_.kind])}
        ${details(
          [
            { label: 'Clase', value: p_.classTitle, highlight: true },
            { label: 'Coach', value: p_.coachName },
            { label: 'Fecha', value: p_.date },
            { label: 'Horario', value: p_.timeRange },
            { label: 'Sede', value: p_.branchName },
            p_.kind === 'new'
              ? { label: 'Cupos', value: `${p_.maxSpots}` }
              : null,
          ],
          k.tone,
        )}
        ${showReason ? callout('Motivo informado por el coach', p_.message, k.tone, { quote: true }) : p_.message ? note(esc(p_.message)) : ''}
        ${button(p_.kind === 'new' ? 'Reservar mi cupo' : 'Ver clases disponibles', appLink('/clases'), k.tone)}`,
      reason: `Recibes este correo porque eres socio de ${p_.branchName}.`,
    }),
  };
}

export function sessionResponseEmail(p_: {
  status: 'confirmed' | 'rejected';
  studentName: string;
  coachName: string;
  branchName: string;
  branchLocation: string;
  date: string;
  timeRange: string;
  objective: string;
  room?: string;
  coachComment: string;
}): EmailContent {
  const ok = p_.status === 'confirmed';
  return {
    subject: ok
      ? `Tu sesión 1 a 1 con ${p_.coachName} está confirmada`
      : `Tu sesión 1 a 1 necesita otro horario`,
    senderName: 'FrameGym Sesiones',
    html: layout({
      department: 'Sesiones 1 a 1',
      eyebrow: ok ? 'Sesión confirmada' : 'Solicitud no disponible',
      title: ok ? '¡Tu sesión está confirmada!' : 'Elige otro horario',
      tone: ok ? 'success' : 'danger',
      subline: `${p_.branchName} · ${p_.branchLocation}`,
      body: `
        ${greeting(p_.studentName)}
        ${p(
          ok
            ? `${strong(p_.coachName)} aceptó tu solicitud de sesión privada. Llega 10 minutos antes para calentar.`
            : `${strong(p_.coachName)} no tiene disponibilidad en el bloque que pediste. Puedes elegir otro horario desde la sección Clases.`,
        )}
        ${details(
          [
            { label: 'Coach', value: p_.coachName },
            {
              label: ok ? 'Fecha' : 'Fecha solicitada',
              value: p_.date,
              highlight: ok,
            },
            { label: 'Horario', value: p_.timeRange, highlight: ok },
            ok && p_.room ? { label: 'Lugar', value: p_.room } : null,
            { label: 'Objetivo', value: p_.objective },
          ],
          ok ? 'success' : 'danger',
        )}
        ${callout('Comentario de tu coach', p_.coachComment, ok ? 'success' : 'danger', { quote: true })}
        ${button(ok ? 'Ver mi agenda' : 'Elegir otro horario', appLink('/clases'), ok ? 'success' : 'danger')}`,
      reason:
        'Recibes este correo porque solicitaste una sesión 1 a 1 con un coach.',
    }),
  };
}
