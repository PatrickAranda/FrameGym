/* =========================================================================
   DOCUMENTOS LEGALES FRAMEGYM
   Fuente única para Términos y Condiciones, Política de Privacidad y
   Reglamento Interno. La usan las páginas /terminos, /privacidad,
   /reglamento y el modal de Términos del registro.

   Marco legal verificado en Ley Chile (Biblioteca del Congreso Nacional):
   - Ley N° 19.628, sobre protección de la vida privada (D.O. 28-08-1999).
     https://www.bcn.cl/leychile/navegar?idNorma=141599
   - Ley N° 21.719, regula la protección y el tratamiento de los datos
     personales y crea la Agencia de Protección de Datos Personales
     (D.O. 13-12-2024). Modifica la Ley N° 19.628 y, según su artículo
     primero transitorio, entra en vigencia el 15-10-2027.
     https://www.bcn.cl/leychile/navegar?idNorma=1209272
   ========================================================================= */

export interface LegalSection {
  num: string;
  titulo: string;
  items: string[];
}

export interface LegalLaw {
  numero: string;
  nombre: string;
  detalle: string;
  url: string;
}

export interface LegalDoc {
  slug: 'terminos' | 'privacidad' | 'reglamento';
  href: string;
  label: string;
  kicker: string;
  titulo: string;
  resumen: string;
  secciones: LegalSection[];
}

export const LEGAL_VERSION = 'Versión 2.0';
export const LEGAL_FECHA = '27 de noviembre de 2026';
export const LEGAL_CONTACTO = 'framegymcorp@gmail.com';

export const LEYES_DATOS: LegalLaw[] = [
  {
    numero: 'Ley N° 19.628',
    nombre: 'Sobre Protección de la Vida Privada',
    detalle:
      'Publicada en el Diario Oficial el 28 de agosto de 1999. Es la norma vigente que regula el tratamiento de datos personales en Chile.',
    url: 'https://www.bcn.cl/leychile/navegar?idNorma=141599',
  },
  {
    numero: 'Ley N° 21.719',
    nombre: 'Regula la Protección y el Tratamiento de los Datos Personales y crea la Agencia de Protección de Datos Personales',
    detalle:
      'Publicada en el Diario Oficial el 13 de diciembre de 2024. Modifica la Ley N° 19.628 y, según su artículo primero transitorio, entra en vigencia el 15 de octubre de 2027.',
    url: 'https://www.bcn.cl/leychile/navegar?idNorma=1209272',
  },
];

/* -------------------------------------------------------------------------
   TÉRMINOS Y CONDICIONES
   ------------------------------------------------------------------------- */
export const TERMINOS_SECCIONES: LegalSection[] = [
  {
    num: '01',
    titulo: 'Registro, Identidad y Cuenta Personal',
    items: [
      'El usuario se compromete a proporcionar datos reales y verificables: Nombre completo, RUT válido, teléfono de contacto (+56 9) y comuna de residencia en la Región Metropolitana.',
      'La cuenta de usuario y las credenciales de acceso a nuestras sucursales (Independencia, Batuco y Renca) son estrictamente personales e intransferibles.',
    ],
  },
  {
    num: '02',
    titulo: 'Reservas de Clases Grupales y Sesiones Privadas 1 a 1',
    items: [
      'Límite Diario: Todo miembro activo puede reservar hasta un máximo de dos (2) clases grupales por día en el Horario Interactivo (Boxeo, Kick Boxing, Pilates, GAP, Zumba y Aeróbico).',
      'Cierre de Cupos en Vivo: Una vez que el Coach de la sede inicia la sesión en el Monitor en Vivo, los cupos se cierran automáticamente y no se permiten nuevas inscripciones ni bajas.',
      'Sesiones 1 a 1 (Exclusivo Plan Advance): Los atletas con Plan Advance pueden solicitar sesiones personalizadas de hasta 90 minutos sujetas a disponibilidad horaria y aprobación del Coach de su sede.',
    ],
  },
  {
    num: '03',
    titulo: 'Uso de FrameGym Store y Enciclopedia WikiMuscle',
    items: [
      'Los productos adquiridos en la tienda oficial FrameGym Store (proteínas, creatinas, pre-entrenos y accesorios) cuentan con retiro presencial en la sucursal vinculada al perfil del usuario.',
      'El módulo WikiMuscle y los gráficos de seguimiento corporal tienen fines orientativos y educativos para optimizar la ejecución biomecánica de cada ejercicio.',
    ],
  },
  {
    num: '04',
    titulo: 'Salud, Aptitud Física y Prevención de Riesgos',
    items: [
      'El atleta declara encontrarse en condiciones médicas aptas para realizar entrenamiento físico y cardiovascular.',
      'FrameGym no se responsabiliza por lesiones ocasionadas por el uso imprudente de pesas o máquinas al ignorar las instrucciones directas del staff de planta.',
    ],
  },
  {
    num: '05',
    titulo: 'Protección de Datos Personales (Leyes N° 19.628 y N° 21.719)',
    items: [
      'FrameGym trata sus datos personales conforme a la Ley N° 19.628, sobre Protección de la Vida Privada, y adecúa sus procesos a la Ley N° 21.719, que modifica la anterior, regula la protección y el tratamiento de los datos personales y crea la Agencia de Protección de Datos Personales (publicada el 13 de diciembre de 2024, con entrada en vigencia el 15 de octubre de 2027).',
      'Al aceptar estos Términos, usted otorga su consentimiento libre, informado, específico e inequívoco para que FrameGym trate sus datos con las finalidades descritas en la Política de Privacidad. Puede revocarlo en cualquier momento y sin expresión de causa, por un medio similar al usado para otorgarlo; la revocación no tiene efecto retroactivo.',
      'Sus métricas corporales, fotografías de progreso, información de salud y certificados médicos son datos personales sensibles. Solo se tratan con su consentimiento expreso y para las finalidades informadas.',
      'Usted puede ejercer en todo momento sus derechos de acceso, rectificación, supresión, oposición, portabilidad y bloqueo, que son personales, intransferibles e irrenunciables. El procedimiento y los plazos de respuesta se detallan en la Política de Privacidad.',
      'Su correo electrónico se utilizará exclusivamente para avisos operativos de su sede, notificaciones de clases programadas/canceladas y seguridad de su cuenta.',
    ],
  },
  {
    num: '06',
    titulo: 'Normas de Convivencia y Uso Correcto del Sistema',
    items: [
      'Conductas que atenten contra la convivencia en las sucursales o la manipulación indebida de los cupos del horario facultarán a FrameGym para suspender la cuenta temporal o definitivamente.',
      'El uso de las sedes se rige además por el Reglamento Interno, que forma parte integrante de estos Términos.',
    ],
  },
  {
    num: '07',
    titulo: 'Contacto Oficial y Soporte al Atleta',
    items: [
      `Para soporte técnico, consultas sobre membresías, actualización de datos sensibles o el ejercicio de sus derechos sobre datos personales, puede escribirnos directamente a ${LEGAL_CONTACTO}.`,
    ],
  },
];

/* -------------------------------------------------------------------------
   POLÍTICA DE PRIVACIDAD
   ------------------------------------------------------------------------- */
export const PRIVACIDAD_SECCIONES: LegalSection[] = [
  {
    num: '01',
    titulo: 'Responsable del Tratamiento y Canal de Contacto',
    items: [
      'El responsable del tratamiento de sus datos personales es FrameGym Chile, con sedes en Independencia, Batuco y Renca, Región Metropolitana.',
      `Todas las solicitudes sobre sus datos personales se reciben en ${LEGAL_CONTACTO} o en el Centro de Ayuda y Soporte de la plataforma.`,
      'Esta política se mantiene publicada de forma permanente en el sitio, con su fecha y versión, conforme al deber de información y transparencia que establece la Ley N° 21.719.',
    ],
  },
  {
    num: '02',
    titulo: 'Marco Legal Aplicable',
    items: [
      'Ley N° 19.628, sobre Protección de la Vida Privada: regula hoy el tratamiento de datos personales. Exige que el titular autorice el tratamiento después de ser informado de su propósito, salvo las excepciones legales (art. 4°), e impone deber de secreto a quienes trabajan con los datos (art. 7°).',
      'Ley N° 21.719: modifica la Ley N° 19.628, que pasa a llamarse "sobre protección de los datos personales", amplía los derechos de los titulares y crea la Agencia de Protección de Datos Personales. Entra en vigencia el 15 de octubre de 2027. FrameGym adopta desde ya sus principios y estándares.',
      'Ambas leyes se fundan en el artículo 19 N° 4 de la Constitución Política de la República, que asegura el respeto y protección de la vida privada y de los datos personales.',
    ],
  },
  {
    num: '03',
    titulo: 'Datos que Recopilamos',
    items: [
      'Identificación y contacto: nombre completo, RUT, correo electrónico, teléfono y comuna.',
      'Cuenta y membresía: plan contratado, sede, historial de pagos y estado de la membresía. Los pagos se procesan mediante Webpay (Transbank); FrameGym no almacena los datos completos de su tarjeta.',
      'Uso de las sedes: reservas de clases, asistencia, pases QR y retiros de pedidos de la tienda.',
      'Progreso y salud: peso, medidas antropométricas, fotografías de progreso, rutinas y, cuando usted lo adjunta, certificados médicos.',
      'Soporte y asistentes: tickets de soporte y las conversaciones que mantiene con los asistentes virtuales de la plataforma.',
    ],
  },
  {
    num: '04',
    titulo: 'Datos Personales Sensibles',
    items: [
      'La Ley N° 21.719 considera sensibles, entre otros, los datos relativos a la salud, al perfil biológico humano y los datos biométricos. Sus métricas corporales, fotografías de progreso y certificados médicos entran en esta categoría.',
      'Estos datos solo se tratan con su consentimiento expreso (art. 10 de la Ley N° 19.628 y art. 16 en su texto modificado por la Ley N° 21.719), y únicamente para mostrar su evolución, personalizar su entrenamiento y gestionar solicitudes como el congelamiento de la membresía.',
    ],
  },
  {
    num: '05',
    titulo: 'Finalidades y Bases de Licitud',
    items: [
      'Ejecución del contrato de membresía: gestionar su cuenta, acceso a sedes, reservas, pagos y retiros de la tienda.',
      'Consentimiento: seguimiento de progreso, fotografías, uso de asistentes virtuales y tratamiento de datos de salud.',
      'Cumplimiento de obligaciones legales, por ejemplo tributarias o de protección al consumidor.',
      'Conforme a los principios de finalidad y proporcionalidad, solo recopilamos los datos necesarios para estos fines y no los usamos para fines distintos a los informados.',
    ],
  },
  {
    num: '06',
    titulo: 'Destinatarios y Proveedores Tecnológicos',
    items: [
      'FrameGym no vende ni cede sus datos personales a terceros con fines comerciales.',
      'Para operar la plataforma usamos proveedores que tratan datos por cuenta de FrameGym: Google Firebase (autenticación y base de datos), Cloudinary (almacenamiento de imágenes), Transbank Webpay (pagos) y Google Gemini (asistentes virtuales).',
      'Algunos de estos proveedores almacenan información en servidores fuera de Chile. Exigimos que apliquen medidas de seguridad y confidencialidad equivalentes a las de esta política.',
    ],
  },
  {
    num: '07',
    titulo: 'Seguridad, Confidencialidad y Vulneraciones',
    items: [
      'Aplicamos medidas técnicas y organizativas para proteger sus datos contra el tratamiento no autorizado, la pérdida, la filtración o la destrucción, según el principio de seguridad.',
      'Todo el personal de FrameGym con acceso a datos personales está obligado a guardar secreto, obligación que se mantiene aun después de terminar su relación con la empresa (art. 7° de la Ley N° 19.628).',
      'Si ocurre una vulneración de seguridad que genere un riesgo razonable para sus derechos, la reportaremos a la Agencia de Protección de Datos Personales y, cuando involucre datos sensibles, se lo comunicaremos a usted en lenguaje claro, según el art. 14 sexies incorporado por la Ley N° 21.719.',
    ],
  },
  {
    num: '08',
    titulo: 'Plazo de Conservación',
    items: [
      'Conservamos sus datos mientras su cuenta esté activa y por el tiempo necesario para cumplir obligaciones legales.',
      'Cumplido ese plazo, los datos se suprimen o se anonimizan, conforme al principio de proporcionalidad.',
    ],
  },
  {
    num: '09',
    titulo: 'Sus Derechos y Cómo Ejercerlos',
    items: [
      'Acceso: saber si tratamos sus datos, cuáles, su origen, finalidad y destinatarios.',
      'Rectificación: corregir datos inexactos, desactualizados o incompletos.',
      'Supresión: pedir la eliminación de sus datos cuando ya no sean necesarios, retire su consentimiento o se hayan tratado ilícitamente, salvo las excepciones legales.',
      'Oposición: oponerse a un tratamiento específico de sus datos en los casos que señala la ley.',
      'Portabilidad: recibir una copia de los datos que nos entregó en un formato electrónico estructurado y de uso común, y pedir su envío a otro responsable.',
      'Bloqueo: pedir la suspensión temporal del tratamiento mientras se resuelve una solicitud de rectificación, supresión u oposición.',
      `Para ejercerlos, escriba a ${LEGAL_CONTACTO} indicando su nombre, RUT, un correo para la respuesta, los datos o el tratamiento al que se refiere y, si pide una rectificación o supresión, los antecedentes que la respaldan. El trámite es gratuito.`,
      'Plazos de respuesta: bajo el texto vigente de la Ley N° 19.628, si FrameGym no responde dentro de dos días hábiles, usted puede recurrir al juez de letras en lo civil (art. 16). Desde la entrada en vigencia de la Ley N° 21.719, responderemos dentro de 30 días corridos, prorrogables una vez por igual plazo, y si rechazamos o no respondemos su solicitud podrá reclamar ante la Agencia de Protección de Datos Personales.',
    ],
  },
  {
    num: '10',
    titulo: 'Asistentes Virtuales y Decisiones Automatizadas',
    items: [
      'Los asistentes virtuales de FrameGym entregan recomendaciones de entrenamiento y nutrición con fines orientativos. No toman decisiones automatizadas que produzcan efectos jurídicos sobre usted ni le afecten significativamente.',
      'Usted siempre puede pedir la revisión de una recomendación por parte de un Coach, en línea con el derecho a la intervención humana del art. 8° bis incorporado por la Ley N° 21.719.',
    ],
  },
  {
    num: '11',
    titulo: 'Niños, Niñas y Adolescentes',
    items: [
      'Los datos de menores de edad solo se tratan atendiendo a su interés superior. Para niños y niñas menores de 14 años se requiere el consentimiento de sus padres o representantes legales, conforme al art. 16 quáter incorporado por la Ley N° 21.719.',
    ],
  },
  {
    num: '12',
    titulo: 'Cambios a esta Política',
    items: [
      'Cuando actualicemos esta política, publicaremos la nueva versión con su fecha en esta misma página y le avisaremos por correo si el cambio afecta la forma en que tratamos sus datos.',
    ],
  },
];

/* -------------------------------------------------------------------------
   REGLAMENTO INTERNO
   ------------------------------------------------------------------------- */
export const REGLAMENTO_SECCIONES: LegalSection[] = [
  {
    num: '01',
    titulo: 'Acceso a las Sedes',
    items: [
      'El ingreso a las sedes de Independencia, Batuco y Renca se realiza con el pase QR personal de la plataforma. Prestar o compartir el pase es una falta que puede significar la suspensión de la membresía.',
      'Horario: lunes a viernes de 06:00 a 23:00 hrs; sábados, domingos y festivos de 08:00 a 20:00 hrs.',
    ],
  },
  {
    num: '02',
    titulo: 'Clases Grupales y Reservas',
    items: [
      'Cada socio puede reservar hasta dos (2) clases grupales por día. Los cupos se cierran cuando el Coach inicia la sesión en el Monitor en Vivo.',
      'Si no puede asistir, libere su cupo con anticipación para que otro socio pueda usarlo.',
    ],
  },
  {
    num: '03',
    titulo: 'Uso de Máquinas y Seguridad',
    items: [
      'Siga siempre las indicaciones del staff de planta. Ante dudas sobre la técnica de un ejercicio, consulte a un Coach antes de usar la máquina.',
      'Devuelva pesas, discos y accesorios a su lugar y limpie las máquinas después de usarlas.',
      'Informe de inmediato al staff cualquier máquina dañada o situación de riesgo.',
    ],
  },
  {
    num: '04',
    titulo: 'Higiene y Vestimenta',
    items: [
      'Es obligatorio el uso de ropa deportiva, calzado cerrado y toalla personal en el área de entrenamiento.',
    ],
  },
  {
    num: '05',
    titulo: 'Convivencia',
    items: [
      'Se exige un trato respetuoso hacia otros socios y hacia el personal. Las conductas agresivas, discriminatorias o de acoso facultan a FrameGym para suspender la cuenta temporal o definitivamente.',
      'Las sanciones pueden apelarse desde el Centro de Ayuda y Soporte.',
    ],
  },
  {
    num: '06',
    titulo: 'Privacidad y Datos Personales dentro de la Sede',
    items: [
      'La imagen de una persona es un dato personal. Está prohibido fotografiar o grabar a otros socios o al personal sin su consentimiento.',
      'Sus métricas, fotografías de progreso y antecedentes de salud son datos sensibles: el staff solo puede consultarlos para cumplir su función y nunca comentarlos con terceros.',
      'Las pantallas y registros de la sede no deben mostrar datos personales de socios a quienes no corresponda verlos.',
    ],
  },
  {
    num: '07',
    titulo: 'Deberes del Personal en el Tratamiento de Datos',
    items: [
      'Coaches, recepcionistas y administradores acceden solo a los datos necesarios para su labor, conforme a los principios de finalidad y proporcionalidad de la Ley N° 21.719.',
      'Todo el personal debe guardar secreto sobre los datos personales que conozca, incluso después de terminar su relación con FrameGym (art. 7° de la Ley N° 19.628).',
      'Cualquier pérdida, filtración o acceso no autorizado a datos de socios debe informarse de inmediato a la administración, para evaluar su reporte a la Agencia de Protección de Datos Personales y a los afectados cuando corresponda.',
    ],
  },
  {
    num: '08',
    titulo: 'Tienda y Retiro de Pedidos',
    items: [
      'Los pedidos de FrameGym Store se retiran en la sede vinculada al perfil, presentando el código QR del pedido. Solo el titular de la cuenta puede retirarlos.',
    ],
  },
];

export const LEGAL_DOCS: LegalDoc[] = [
  {
    slug: 'terminos',
    href: '/terminos',
    label: 'Términos y Condiciones',
    kicker: 'Documento oficial • FrameGym FMS',
    titulo: 'Términos y Condiciones',
    resumen:
      'Reglas de uso de la plataforma, las sedes y la tienda, y el consentimiento para el tratamiento de sus datos personales.',
    secciones: TERMINOS_SECCIONES,
  },
  {
    slug: 'privacidad',
    href: '/privacidad',
    label: 'Política de Privacidad',
    kicker: 'Protección de datos • Leyes N° 19.628 y N° 21.719',
    titulo: 'Política de Privacidad',
    resumen:
      'Qué datos personales tratamos, para qué, con quién los compartimos y cómo puede ejercer sus derechos.',
    secciones: PRIVACIDAD_SECCIONES,
  },
  {
    slug: 'reglamento',
    href: '/reglamento',
    label: 'Reglamento Interno',
    kicker: 'Normas de las sedes • FrameGym Chile',
    titulo: 'Reglamento Interno',
    resumen:
      'Normas de acceso, seguridad, convivencia y resguardo de datos personales dentro de las sedes.',
    secciones: REGLAMENTO_SECCIONES,
  },
];
