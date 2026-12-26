/**
 * Datos de ejemplo para ver cada plantilla sin enviar correos.
 * Los usa `pnpm mail:preview` y las pruebas de plantillas.
 */
import * as m from './mail-templates';
import type { EmailContent } from './mail-templates';

const fakePdf = Buffer.from('%PDF-1.4 vista previa');

const branch = {
  branchName: 'FrameGym Providencia',
  branchLocation: 'Av. Providencia 1234, Providencia',
};

const routineItems = [
  {
    nombre: 'Press banca plano',
    grupoMuscular: 'Pecho',
    equipamiento: 'Barra',
    series: [
      { tipo: 'calentamiento', kg: 40, reps: 12 },
      { tipo: 'efectiva', kg: 60, reps: 10 },
      { tipo: 'efectiva', kg: 65, reps: 8 },
    ],
  },
  {
    nombre: 'Remo con mancuerna',
    grupoMuscular: 'Espalda',
    equipamiento: 'Mancuerna',
    series: [
      { kg: 22, reps: 12 },
      { kg: 24, reps: 10 },
      { kg: 24, reps: 10 },
    ],
  },
  {
    nombre: 'Sentadilla libre',
    grupoMuscular: 'Piernas',
    equipamiento: 'Barra',
    series: [
      { kg: 70, reps: 10 },
      { kg: 80, reps: 8 },
      { kg: 80, reps: 8 },
      { kg: 85, reps: 6 },
    ],
  },
  {
    nombre: 'Press militar',
    grupoMuscular: 'Hombros',
    equipamiento: 'Mancuerna',
    series: [
      { kg: 14, reps: 12 },
      { kg: 16, reps: 10 },
    ],
  },
];

const tbk = {
  buyOrder: 'FG-48213907',
  authorizationCode: '182736',
  paymentTypeLabel: 'Débito',
  cardLast4: '4821',
  installmentsNumber: 0,
};
const sii = { trackId: '0248137765', montoNeto: 25202, montoIva: 4788 };

export function buildPreviews(
  qrDataUrl = '',
): Array<{ id: string; label: string; email: EmailContent }> {
  return [
    {
      id: '01-bienvenida',
      label: 'Registro · Bienvenida y verificación',
      email: m.welcomeVerifyEmail({
        nombre: 'Camila Rojas',
        link: 'https://framegym.cl/verificar?oobCode=ejemplo',
      }),
    },
    {
      id: '02-recuperar-clave',
      label: 'Login · Recuperar contraseña',
      email: m.passwordResetEmail({
        link: 'https://framegym.cl/restablecer?oobCode=ejemplo',
      }),
    },
    {
      id: '03-codigo-verificacion',
      label: 'Mi Cuenta · Código de verificación',
      email: m.securityCodeEmail({
        code: '482913',
        reason: 'cambiar tu correo electrónico',
        ttlMinutes: 10,
      }),
    },
    {
      id: '03b-verificar-correo',
      label: 'Mi Cuenta · Verificar correo (enlace)',
      email: m.emailVerifyLinkEmail({
        link: 'https://www.framegym.cl/verificar-correo?uid=demo&token=ejemplo',
        ttlHours: 24,
      }),
    },
    {
      id: '04-aviso-seguridad',
      label: 'Mi Cuenta · Aviso de seguridad',
      email: m.securityNoticeEmail({
        title: 'Tu contraseña fue cambiada',
        message:
          'La contraseña de tu cuenta FrameGym se cambió correctamente desde Mi Cuenta.',
      }),
    },
    {
      id: '05-membresia-activa',
      label: 'Membresía · Compra (boleta PDF)',
      email: m.membershipPurchaseEmail({
        nombre: 'Camila Rojas',
        planName: 'Plan Advance Mensual',
        price: 29990,
        paymentDate: '27-11-2026',
        expirationDate: '27-12-2026',
        paymentMethod: 'Webpay Plus · Débito',
        folio: '100482',
        siiDte: sii,
        tbkMetadata: tbk,
        pdfBuffer: fakePdf,
      }),
    },
    {
      id: '06-membresia-mejora',
      label: 'Membresía · Mejora de plan',
      email: m.membershipPurchaseEmail({
        nombre: 'Camila Rojas',
        planName: 'Plan Elite Anual',
        price: 299990,
        paymentDate: '27-11-2026',
        expirationDate: '27-11-2027',
        paymentMethod: 'Webpay Plus · Crédito',
        folio: '100483',
        siiDte: sii,
        pdfBuffer: fakePdf,
        esUpgrade: true,
        planAnteriorNombre: 'Plan Advance Mensual',
      }),
    },
    {
      id: '07-membresia-vence',
      label: 'Membresía · Recordatorio de vencimiento',
      email: m.membershipExpiringEmail({
        nombre: 'Camila Rojas',
        planName: 'Plan Advance Mensual',
        price: 29990,
        expirationDate: '02-12-2026',
        diasRestantes: 5,
      }),
    },
    {
      id: '08-membresia-baja',
      label: 'Membresía · Cancelación',
      email: m.membershipCancelledEmail({
        nombre: 'Camila Rojas',
        planName: 'Plan Advance Mensual',
        cancelDate: '27-11-2026',
      }),
    },
    {
      id: '09-ticket-membresia',
      label: 'Membresía · Respuesta a ticket',
      email: m.membershipTicketUpdateEmail({
        userName: 'Camila Rojas',
        titulo: 'Cambio de sede a Providencia',
        estadoTicket: 'RESUELTO_ONLINE',
        respuesta:
          'Listo, ya actualizamos tu sede. Desde mañana puedes reservar clases en Providencia.',
        actionAppliedMessage:
          'Se actualizó la sede del socio a FrameGym Providencia.',
      }),
    },
    {
      id: '10-ticket-soporte-creado',
      label: 'Soporte · Ticket recibido',
      email: m.supportTicketCreatedEmail({
        ticketId: 'a8f3k29dLq',
        asunto: 'No puedo reservar la clase de spinning',
        categoria: 'Consulta',
        mensaje:
          'Al presionar Reservar me aparece un error y no se guarda mi cupo.',
      }),
    },
    {
      id: '11-ticket-soporte-respuesta',
      label: 'Soporte · Ticket respondido',
      email: m.supportTicketAnsweredEmail({
        ticketId: 'a8f3k29dLq',
        asunto: 'No puedo reservar la clase de spinning',
        respuesta:
          'Hola, corregimos un problema con los cupos de esa clase. Ya puedes reservar sin problemas. ¡Gracias por avisarnos!',
      }),
    },
    {
      id: '12-tienda-boleta',
      label: 'Tienda · Compra con retiro (boleta + QR)',
      email: m.storeInvoiceEmail({
        customerName: 'Camila Rojas',
        folio: '200917',
        total: 29990,
        items: [
          {
            name: 'Proteína Whey 2 lb Chocolate',
            quantity: 1,
            lineTotal: 24990,
          },
          { name: 'Shaker FrameGym 700 ml', quantity: 1, lineTotal: 5000 },
        ],
        deliveryMethod: 'pickup',
        pickupBranch: {
          Nombre: 'FrameGym Providencia',
          Comuna: 'Providencia',
          Dirección: 'Av. Providencia 1234',
        },
        pickupCode: 'FG-7K2Q',
        pickupQrDataUrl: qrDataUrl,
        siiDte: sii,
        tbkMetadata: tbk,
        pdfBuffer: fakePdf,
      }),
    },
    {
      id: '13-tienda-preparacion',
      label: 'Tienda · Pedido en preparación',
      email: m.storeShippingEmail({
        customerName: 'Camila Rojas',
        folio: '200918',
        shippingStatus: 'en_preparacion',
        shippingAddress: {
          address: 'Los Leones 456, depto 32',
          comuna: 'Providencia',
          region: 'Metropolitana',
        },
        items: [{ name: 'Creatina monohidrato 300 g', quantity: 2 }],
      }),
    },
    {
      id: '14-tienda-despachado',
      label: 'Tienda · Pedido despachado',
      email: m.storeShippingEmail({
        customerName: 'Camila Rojas',
        folio: '200918',
        shippingStatus: 'enviado_blueexpress',
        shippingAddress: {
          address: 'Los Leones 456, depto 32',
          comuna: 'Providencia',
          region: 'Metropolitana',
        },
        items: [{ name: 'Creatina monohidrato 300 g', quantity: 2 }],
      }),
    },
    {
      id: '15-tienda-retiro',
      label: 'Tienda · Retiro completado',
      email: m.storePickupCompletedEmail({
        customerName: 'Camila Rojas',
        customerRut: '12.345.678-5',
        folio: '200917',
        pickupCode: 'FG-7K2Q',
        pickupBranch: { Nombre: 'FrameGym Providencia', Comuna: 'Providencia' },
        items: [
          {
            name: 'Proteína Whey 2 lb Chocolate',
            quantity: 1,
            lineTotal: 24990,
          },
          { name: 'Shaker FrameGym 700 ml', quantity: 1, lineTotal: 5000 },
        ],
        totalAmount: 29990,
        pickedUpAt: new Date('2026-11-28T18:42:00-03:00'),
      }),
    },
    {
      id: '16-rutina-pdf',
      label: 'Rutinas · PDF enviado por Atlas',
      email: m.routinePdfEmail({
        athleteName: 'Camila',
        rutinaNombre: 'Full Body Fuerza 3 días',
        rutinaDescripcion:
          'Rutina de cuerpo completo enfocada en fuerza base, ideal para 3 sesiones por semana.',
        originLabel: 'Rutina recomendada oficial',
        items: routineItems,
        pdfBuffer: fakePdf,
      }),
    },
    {
      id: '17-recetario-pdf',
      label: 'Nutrición · Recetario PDF',
      email: m.recipesPdfEmail({
        title: 'Semana alta en proteína',
        recipes: [
          {
            title: 'Bowl de pollo y quinoa',
            totalCalories: 540,
            duration: '25 min',
            macros: { protein: 42, carbs: 55, fats: 14 },
          },
          {
            title: 'Panqueques de avena y claras',
            totalCalories: 380,
            duration: '15 min',
            macros: { protein: 28, carbs: 46, fats: 8 },
          },
          {
            title: 'Salmón con verduras al horno',
            totalCalories: 610,
            duration: '35 min',
            macros: { protein: 45, carbs: 22, fats: 36 },
          },
        ],
        pdfBuffer: fakePdf,
      }),
    },
    {
      id: '18-anuncio',
      label: 'Anuncios · Comunicado a socios',
      email: m.announcementEmail({
        type: 'Evento',
        title: 'Desafío FrameGym de diciembre',
        content:
          'Este sábado 6 de diciembre tenemos el desafío funcional por equipos en todas las sedes.\n\nInscríbete en recepción o desde la app. ¡Habrá premios para los tres primeros lugares!',
        imageUrl: null,
      }),
    },
    {
      id: '19-clase-nueva',
      label: 'Clases · Nueva clase',
      email: m.classNoticeEmail({
        kind: 'new',
        ...branch,
        classTitle: 'Spinning Intermedio',
        coachName: 'Diego Morales',
        date: '2026-12-02',
        timeRange: '19:00 - 19:45 (45 min)',
        maxSpots: 15,
        message: '',
      }),
    },
    {
      id: '20-clase-iniciada',
      label: 'Clases · Clase iniciada',
      email: m.classNoticeEmail({
        kind: 'started',
        ...branch,
        classTitle: 'Spinning Intermedio',
        coachName: 'Diego Morales',
        date: '2026-12-02',
        timeRange: 'Inicio 19:02 hrs · término estimado 19:47 hrs',
        maxSpots: 15,
        message: '',
      }),
    },
    {
      id: '21-clase-cancelada',
      label: 'Clases · Clase cancelada',
      email: m.classNoticeEmail({
        kind: 'cancelled',
        ...branch,
        classTitle: 'Spinning Intermedio',
        coachName: 'Diego Morales',
        date: '2026-12-02',
        timeRange: '19:00 - 19:45',
        maxSpots: 15,
        message: 'Corte de luz programado en la sala de spinning.',
      }),
    },
    {
      id: '22-clase-emergencia',
      label: 'Clases · Cierre anticipado',
      email: m.classNoticeEmail({
        kind: 'emergency',
        ...branch,
        classTitle: 'Spinning Intermedio',
        coachName: 'Diego Morales',
        date: '2026-12-02',
        timeRange: '19:00 - 19:45',
        maxSpots: 15,
        message: 'Falla en el sistema de ventilación de la sala.',
      }),
    },
    {
      id: '23-sesion-confirmada',
      label: 'Sesiones 1 a 1 · Confirmada',
      email: m.sessionResponseEmail({
        status: 'confirmed',
        studentName: 'Camila Rojas',
        coachName: 'Diego Morales',
        ...branch,
        date: '2026-12-03',
        timeRange: '08:00 - 09:00 hrs (60 min)',
        objective: 'Mejorar técnica de sentadilla',
        room: 'Zona Entrenamiento Personal',
        coachComment:
          'Perfecto, trae zapatillas planas y revisamos tu técnica desde cero.',
      }),
    },
    {
      id: '24-sesion-rechazada',
      label: 'Sesiones 1 a 1 · Rechazada',
      email: m.sessionResponseEmail({
        status: 'rejected',
        studentName: 'Camila Rojas',
        coachName: 'Diego Morales',
        ...branch,
        date: '2026-12-03',
        timeRange: '08:00 - 09:00 hrs (60 min)',
        objective: 'Mejorar técnica de sentadilla',
        coachComment:
          'Ese bloque lo tengo ocupado. ¿Te acomoda el jueves a la misma hora?',
      }),
    },
  ];
}
