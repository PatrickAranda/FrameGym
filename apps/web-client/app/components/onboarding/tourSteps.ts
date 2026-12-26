import type { AgentPersona } from '../useAtlasVoice';

export interface TourStep {
  id: string;
  /** Sección a la que pertenece (se muestra arriba de la tarjeta). */
  section: string;
  /** Página donde vive el elemento. El tour navega solo si hace falta.
   *  Sin path, el paso se muestra en la página actual. */
  path?: string;
  /** Valor de data-tour del elemento a resaltar. Sin target: tarjeta centrada. */
  target?: string;
  /** Si el elemento no aparece, se salta el paso en vez de mostrarlo centrado. */
  optional?: boolean;
  /** Quién habla. Sin agent hablan los dos (bienvenida y cierre). */
  agent?: AgentPersona;
  title: string;
  body: string;
}

/**
 * Recorrido de bienvenida tras activar la membresía.
 * Atlas explica lo de entrenamiento y compras; Atenea lo social, la nutrición
 * y la cuenta. El texto usa {nombre} para saludar al socio.
 */
export const TOUR_STEPS: TourStep[] = [
  // ---------------------------------------------------------------- Bienvenida
  {
    id: 'intro',
    section: 'Bienvenida',
    title: '¡Tu membresía está activa, {nombre}!',
    body:
      'Desbloqueaste todas las secciones de FrameGym. Somos Atlas y Atenea y te vamos a mostrar cómo funciona cada parte, desde el menú hasta los botones de cada página. Puedes saltar una sección u omitir el tour cuando quieras.',
  },

  // ---------------------------------------------------------------- Navbar
  {
    id: 'nav-inicio',
    section: 'Menú principal',
    path: '/dashboard',
    target: 'nav-inicio',
    agent: 'atenea',
    title: 'Inicio',
    body: 'Tu portada: anuncios del gimnasio, tus próximas clases y las ofertas de la tienda. Desde cualquier página vuelves aquí con este botón o con el logo.',
  },
  {
    id: 'nav-clases',
    section: 'Menú principal',
    path: '/dashboard',
    target: 'nav-clases',
    agent: 'atlas',
    title: 'Clases',
    body: 'El horario de clases de tu sede. Te inscribes con un clic (hasta 2 clases por día) y, con plan Advance, pides sesiones privadas 1 a 1 con tu coach.',
  },
  {
    id: 'nav-membresia',
    section: 'Menú principal',
    path: '/dashboard',
    target: 'nav-membresia',
    agent: 'atenea',
    title: 'Membresía',
    body: 'Revisa cuándo vence tu plan, renuévalo, cámbialo y mira tu historial de pagos.',
  },
  {
    id: 'nav-tienda',
    section: 'Menú principal',
    path: '/dashboard',
    target: 'nav-tienda',
    agent: 'atlas',
    title: 'Tienda',
    body: 'Suplementos, ropa y accesorios. Compras con Webpay y retiras en tu sede o lo recibes en casa.',
  },
  {
    id: 'nav-progreso',
    section: 'Menú principal',
    path: '/dashboard',
    target: 'nav-progreso',
    agent: 'atlas',
    title: 'Progreso',
    body: 'Tu evolución corporal, tus entrenamientos registrados y tus fotos de antes y después.',
  },
  {
    id: 'nav-rutinas',
    section: 'Menú principal',
    path: '/dashboard',
    target: 'nav-rutinas',
    agent: 'atlas',
    title: 'Rutinas',
    body: 'Arma tus propias rutinas o usa las recomendadas por FrameGym, y regístralas mientras entrenas.',
  },
  {
    id: 'nav-comunidad',
    section: 'Menú principal',
    path: '/dashboard',
    target: 'nav-comunidad',
    agent: 'atenea',
    title: 'Comunidad',
    body: 'Comparte tus entrenos, sigue a otros atletas y comenta sus avances.',
  },
  {
    id: 'nav-wikimuscle',
    section: 'Menú principal',
    path: '/dashboard',
    target: 'nav-wikimuscle',
    agent: 'atenea',
    title: 'WikiMuscle',
    body: 'Tu biblioteca: calculadoras de IMC y calorías, guías de nutrición y el atlas muscular.',
  },
  {
    id: 'nav-iconos',
    section: 'Menú principal',
    path: '/dashboard',
    target: 'nav-iconos',
    agent: 'atenea',
    title: 'Tema, avisos y tu cuenta',
    body: 'El interruptor cambia entre tema oscuro y claro. La campana te avisa de seguidores, likes y novedades. En tu foto encuentras Mi Cuenta, Soporte y Cerrar sesión.',
  },

  // ---------------------------------------------------------------- Inicio
  {
    id: 'inicio-anuncios',
    section: 'Inicio',
    path: '/dashboard',
    target: 'inicio-anuncios',
    optional: true,
    agent: 'atenea',
    title: 'Anuncios del gimnasio',
    body: 'Aquí aparecen las novedades de FrameGym. Filtra por categoría y abre cualquier anuncio para leerlo completo.',
  },
  {
    id: 'inicio-clases',
    section: 'Inicio',
    path: '/dashboard',
    target: 'inicio-clases',
    optional: true,
    agent: 'atlas',
    title: 'Tus próximas clases',
    body: 'Ves las clases en las que estás inscrito y las que tienen cupo para unirte sin salir del inicio.',
  },
  {
    id: 'inicio-tienda',
    section: 'Inicio',
    path: '/dashboard',
    target: 'inicio-tienda',
    optional: true,
    agent: 'atlas',
    title: 'Acceso a la tienda',
    body: 'Un atajo directo a la tienda y sus ofertas del momento.',
  },

  // ---------------------------------------------------------------- Clases
  {
    id: 'clases-header',
    section: 'Clases',
    path: '/clases',
    target: 'clases-header',
    agent: 'atlas',
    title: 'Horario de tu sede',
    body: 'Arriba ves tu sede vinculada y la regla de inscripción: máximo 2 clases por día.',
  },
  {
    id: 'clases-stats',
    section: 'Clases',
    path: '/clases',
    target: 'clases-stats',
    optional: true,
    agent: 'atlas',
    title: 'Tu semana y tu coach',
    body: 'Cuántas clases llevas esta semana y quién es el coach de tu sede. Con plan Advance aparece aquí el botón para pedir una sesión privada 1 a 1.',
  },
  {
    id: 'clases-activas',
    section: 'Clases',
    path: '/clases',
    target: 'clases-activas',
    optional: true,
    agent: 'atlas',
    title: 'Clases activas de la semana',
    body: 'Cada tarjeta muestra horario, coach y cupos. Usa su botón para inscribirte o salir de la clase.',
  },
  {
    id: 'clases-horario',
    section: 'Clases',
    path: '/clases',
    target: 'clases-horario',
    optional: true,
    agent: 'atlas',
    title: 'Horario semanal',
    body: 'Navega con las flechas entre semanas anteriores y próximas para planificar tus entrenamientos.',
  },

  // ---------------------------------------------------------------- Membresía
  {
    id: 'membresia-estado',
    section: 'Membresía',
    path: '/membresia',
    target: 'membresia-estado',
    agent: 'atenea',
    title: 'Estado de tu plan',
    body: 'Cuántos días le quedan a tu membresía y los botones para renovarla, cambiar de plan o gestionarla.',
  },
  {
    id: 'membresia-cobros',
    section: 'Membresía',
    path: '/membresia',
    target: 'membresia-cobros',
    optional: true,
    agent: 'atenea',
    title: 'Próximos cobros',
    body: 'Las fechas y montos de tus próximos cobros, para que nada te tome por sorpresa.',
  },
  {
    id: 'membresia-pagos',
    section: 'Membresía',
    path: '/membresia',
    target: 'membresia-pagos',
    optional: true,
    agent: 'atenea',
    title: 'Historial de pagos',
    body: 'Todos tus pagos de membresía con fecha, plan, método de pago y monto. Cada boleta también te llega al correo.',
  },
  {
    id: 'membresia-agente',
    section: 'Membresía',
    path: '/membresia',
    target: 'agente-chat',
    optional: true,
    agent: 'atlas',
    title: 'Pregúntanos por tu membresía',
    body: 'Toca aquí para hablar con nosotros: resolvemos dudas de tu plan y abrimos tickets, como un congelamiento médico.',
  },

  // ---------------------------------------------------------------- Tienda
  {
    id: 'tienda-acciones',
    section: 'Tienda',
    path: '/tienda',
    target: 'tienda-acciones',
    optional: true,
    agent: 'atlas',
    title: 'Pedidos y favoritos',
    body: '"Mis Pedidos" muestra el estado de tus compras y el QR de retiro. "Ver Favoritos" filtra los productos que marcaste con el corazón.',
  },
  {
    id: 'tienda-filtros',
    section: 'Tienda',
    path: '/tienda',
    target: 'tienda-filtros',
    optional: true,
    agent: 'atlas',
    title: 'Busca y filtra',
    body: 'Escribe lo que buscas, ajusta el precio máximo o filtra por categoría para encontrarlo rápido.',
  },
  {
    id: 'tienda-productos',
    section: 'Tienda',
    path: '/tienda',
    target: 'tienda-productos',
    optional: true,
    agent: 'atlas',
    title: 'Catálogo',
    body: 'Toca un producto para ver su detalle, o agrégalo directo al carrito.',
  },
  {
    id: 'tienda-carrito',
    section: 'Tienda',
    path: '/tienda',
    target: 'tienda-carrito',
    optional: true,
    agent: 'atlas',
    title: 'Tu carrito',
    body: 'Aquí revisas lo que llevas, eliges retiro o despacho y pagas con Webpay.',
  },
  {
    id: 'tienda-agente',
    section: 'Tienda',
    path: '/tienda',
    target: 'agente-chat',
    optional: true,
    agent: 'atenea',
    title: 'Compra conversando',
    body: 'Pídenos un producto y lo buscamos, te lo mostramos y lo agregamos a tu carrito. También puedes hablarnos por voz.',
  },

  // ---------------------------------------------------------------- Progreso
  {
    id: 'progreso-registro',
    section: 'Progreso',
    path: '/progreso',
    target: 'progreso-registro',
    agent: 'atlas',
    title: 'Añade un registro',
    body: 'Anota tu peso y medidas cada cierto tiempo. Con eso armamos tus gráficos de evolución.',
  },
  {
    id: 'progreso-perfil',
    section: 'Progreso',
    path: '/progreso',
    target: 'progreso-perfil',
    optional: true,
    agent: 'atenea',
    title: 'Tu perfil de atleta',
    body: 'Tu foto y tus datos principales. Toca la cámara para cambiar tu foto de perfil.',
  },
  {
    id: 'progreso-tabs',
    section: 'Progreso',
    path: '/progreso',
    target: 'progreso-tabs',
    optional: true,
    agent: 'atlas',
    title: 'Pestañas de progreso',
    body: 'Cambia entre Evolución corporal, Entrenamientos, Galería de fotos y tus Registros.',
  },

  // ---------------------------------------------------------------- Rutinas
  {
    id: 'rutinas-nueva',
    section: 'Rutinas',
    path: '/rutinas',
    target: 'rutinas-nueva',
    agent: 'atlas',
    title: 'Crea tu rutina',
    body: 'Puedes tener hasta 5 rutinas propias. Elige los ejercicios, series, repeticiones y peso.',
  },
  {
    id: 'rutinas-recomendadas',
    section: 'Rutinas',
    path: '/rutinas',
    target: 'rutinas-recomendadas',
    optional: true,
    agent: 'atlas',
    title: 'Rutinas recomendadas',
    body: 'Rutinas armadas por FrameGym. Ábrelas para verlas en detalle o empezar a entrenar con ellas.',
  },
  {
    id: 'rutinas-agente',
    section: 'Rutinas',
    path: '/rutinas',
    target: 'agente-chat',
    optional: true,
    agent: 'atlas',
    title: 'Arma rutinas con nosotros',
    body: 'Cuéntanos tu objetivo y te proponemos una rutina a tu medida.',
  },

  // ---------------------------------------------------------------- Comunidad
  {
    id: 'comunidad-compartir',
    section: 'Comunidad',
    path: '/comunidad',
    target: 'comunidad-compartir',
    agent: 'atenea',
    title: 'Comparte tu entreno',
    body: 'Publica el entrenamiento que hiciste para que tus seguidores lo vean y lo comenten.',
  },
  {
    id: 'comunidad-buscar',
    section: 'Comunidad',
    path: '/comunidad',
    target: 'comunidad-buscar',
    optional: true,
    agent: 'atenea',
    title: 'Encuentra atletas',
    body: 'Busca a otros socios por nombre o usuario y síguelos.',
  },
  {
    id: 'comunidad-perfil',
    section: 'Comunidad',
    path: '/comunidad',
    target: 'comunidad-perfil',
    optional: true,
    agent: 'atenea',
    title: 'Tu perfil y sugerencias',
    body: 'Tus seguidores, tus rutinas guardadas y atletas que te podrían interesar.',
  },

  // ---------------------------------------------------------------- WikiMuscle
  {
    id: 'wiki-herramientas',
    section: 'WikiMuscle',
    path: '/wikimuscle',
    target: 'wiki-herramientas',
    agent: 'atenea',
    title: 'Herramientas del atleta',
    body: 'Calculadora de IMC, calculadora de calorías, Nutri-Guía con dietas y el atlas muscular. Toca una tarjeta para abrirla.',
  },

  // ---------------------------------------------------------------- Cierre
  {
    id: 'fin',
    section: 'Listo',
    path: '/dashboard',
    title: '¡Todo listo, {nombre}!',
    body: 'Ya conoces FrameGym. Si necesitas ayuda, búscanos en el botón flotante de Tienda, Rutinas o Membresía, o escribe a Soporte desde tu foto de perfil. ¡A entrenar!',
  },
];
