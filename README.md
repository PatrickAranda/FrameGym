<p align="center">
  <img src="apps/web-client/public/landing/Mancuerna-Amarilla-Logo.jpg" alt="FrameGym — Busca tu mejor versión" width="150" />
</p>

<h1 align="center">FrameGym FMS</h1>

<p align="center">
  <em>Fitness Management System</em> para una cadena de gimnasios multi-sucursal en Chile<br/>
  <strong>Sede Independencia · Sede Renca · Sede Batuco</strong>
</p>

FrameGym FMS conecta a **atletas**, **entrenadores (*staff*)** y **administradores** en una
plataforma web que comparte base de datos (**Cloud Firestore**) con la aplicación móvil
**Android** de FrameGym, de modo que lo que se registra en un lado aparece al instante en el otro.

En un solo lugar reúne:

- Rutinas personalizadas estilo Hevy y la enciclopedia de ejercicios **WikiMuscle**.
- Progreso corporal, historial de entrenamientos y galería de fotos.
- Comunidad social, clases grupales y sesiones privadas 1 a 1 por sede.
- Tienda oficial (**FrameGym Store**) con despacho **BlueExpress** o retiro en sede con **código QR**.
- Membresías con pago **Transbank Webpay Plus** y **Boleta Electrónica SII (DTE 39)** en PDF.
- Catastro de máquinas con QR y reporte de fallas.
- **Atlas** y **Atenea**, agentes personales de IA por texto y voz (con acento chileno) que
  responden dudas y ejecutan acciones reales en la cuenta del socio (rutinas, carrito, favoritos y trámites de membresía).

> Proyecto de título de Ingeniería en Informática (INACAP), desarrollado en equipo.
> **Patrick Aranda** estuvo a cargo del backend y el frontend.
> Esta copia pública no incluye el historial de commits ni credenciales.

> **Estado:** en desarrollo activo. Monorepo con 3 servicios (`web-client`, `backend-api`,
> `atlas-python`) más la app Android, que se conecta directo a Firestore. Los módulos principales
> están implementados y operativos.

## Contenido

1. [Stack tecnológico](#stack-tecnológico)
2. [Arquitectura](#arquitectura)
3. [Decisiones técnicas](#decisiones-técnicas) y [puesta en marcha](#puesta-en-marcha)
4. [Variables de entorno y credenciales](#variables-de-entorno-y-credenciales)
5. [Comandos del monorepo](#comandos-del-monorepo)
6. [Módulos funcionales](#módulos-funcionales)
7. [Agentes de IA: Atlas y Atenea](#agentes-de-ia-atlas-y-atenea)
8. [Pagos y Boleta SII](#pagos-transbank-webpay-plus-y-boleta-sii-dte-39)
9. [Referencia de API](#referencia-de-api)
10. [Base de datos (Firestore)](#base-de-datos-cloud-firestore)
11. [Estructura del repositorio](#estructura-del-repositorio)
12. [Convenciones técnicas](#convenciones-técnicas)
13. [Flujo Git y Pull Requests](#flujo-git-y-pull-requests-obligatorio)
14. [Seguridad y datos personales](#seguridad-y-datos-personales)

---

## Stack tecnológico

| Capa | Servicio | Tecnologías principales |
| --- | --- | --- |
| **Frontend web** | `apps/web-client` (`:3001`) | Next.js 16 (App Router), React 19, TypeScript, CSS Modules, Firebase Client SDK, `framer-motion`, `react-icons`, `lucide-react`, `robot-heads`, `MediaRecorder` / Web Audio API |
| **Backend core** | `apps/backend-api` (`:3000`) | NestJS 11, Firebase Admin SDK, `transbank-sdk` 6, `pdfkit`, `qrcode`, `nodemailer`, `cloudinary`, `class-validator` |
| **Microservicio IA** | `apps/atlas-python` (`:8000`) | Python 3.11, FastAPI, Uvicorn, `google-genai` (Gemini), `edge-tts`, `firebase-admin`, `httpx`, `pydantic` |
| **App móvil** | Android (repositorio externo) | Lee y escribe en el mismo Firestore (`workoutHistory`, `community_*`, `rutinas`, etc.) |
| **Datos y autenticación** | Firebase | Cloud Firestore (tiempo real con `onSnapshot`) y Firebase Authentication |
| **Multimedia** | Cloudinary | Avatares, galería de progreso, certificados médicos y fotos de máquinas |
| **Pagos y tributación** | Chile | Transbank Webpay Plus y Boleta Electrónica SII DTE 39 en PDF (Neto + IVA 19 %) |
| **Orquestación local** | Monorepo | `pnpm@10.20.0` y `concurrently` |

---

## Arquitectura

```text
                     Atletas / Staff / Admin
                      │                  │
              Navegador web          App Android
                      ▼                  │
        ┌───────────────────────────┐    │
        │ apps/web-client  (:3001)  │    │
        │ Next.js + React + TS      │    │
        └──┬──────────┬──────────┬──┘    │
   REST +  │   Chat / │  onSnap- │       │ Firestore SDK
   ID token│   voz    │  shot    ▼       ▼
           │          │   ┌──────────────────────────────┐
           │          │   │ Firebase Auth + Firestore    │
           │          │   │ (fuente única de verdad)     │
           │          │   └──────▲──────────────▲────────┘
           ▼          ▼          │              │
 ┌──────────────────┐ ┌──────────┴───────────┐  │
 │ apps/backend-api │ │ apps/atlas-python    │  │
 │ NestJS (:3000)   │◄┤ FastAPI (:8000)      │  │
 │                  │ │ Gemini + edge-tts    │  │
 └──┬──────┬─────┬──┘ └──────────────────────┘  │
    │      │     └──────────────────────────────┘
    ▼      ▼
 Webpay  Cloudinary   Nodemailer + PDFKit + QRCode
 Plus                 (boletas, rutinas en PDF, avisos)
```

**Principios clave**

1. **Modelo híbrido.** Las vistas que necesitan actualización instantánea entre web y Android
   (comunidad, progreso, panel staff, usuarios admin) escuchan Firestore directamente con
   `onSnapshot`. Las operaciones transaccionales (pagos, correos, PDFs, subidas a Cloudinary,
   baja de cuentas) pasan por NestJS.
2. **IA desacoplada.** `atlas-python` corre como proceso aparte. Lee Firestore directamente y,
   si no encuentra credenciales, consulta a NestJS por HTTP (`NESTJS_API_URL`). Si el
   microservicio no responde, el frontend usa los endpoints equivalentes de NestJS
   (`/tienda/chatbot`, `/rutinas/framebot`, `/membership/atlas-chat`).
3. **Segmentación por sede.** Clases, sesiones 1 a 1, chats con coach, correos y máquinas se
   filtran por la sucursal del usuario (`"1"` Independencia, `"2"` Renca, `"3"` Batuco).

---

## Decisiones técnicas

- **Lecturas en tiempo real, operaciones por el backend.** Las vistas que cambian al instante escuchan Firestore directamente. Los pagos, correos, PDF y subidas de imágenes pasan por NestJS.
- **IA en un servicio separado.** Si deja de responder, el frontend usa los endpoints equivalentes del backend.
- **Confirmación de pago idempotente.** Repetir la confirmación no duplica una compra ni una renovación.
- **Datos separados por sede.** Clases, chats, avisos y máquinas se filtran según la sucursal del usuario.

---

## Puesta en marcha

> Instalación desde cero en Windows, paso a paso y con solución de errores comunes: ver [SETUP.md](SETUP.md).

### Requisitos

- [Node.js](https://nodejs.org) 20 LTS o 22 LTS y [pnpm](https://pnpm.io) (`npm install -g pnpm`).
- [Python 3.11](https://www.python.org/downloads/) de 64 bits.
- **Windows**: los scripts de `package.json` usan PowerShell y rutas `.venv\Scripts\`. En
  macOS/Linux, ver los comandos equivalentes más abajo.
- Acceso a las credenciales del proyecto (pídeselas al administrador del repositorio):
  cuenta de servicio de Firebase, API key de Gemini y la cuenta de correo para Nodemailer.

### 1. Clonar e instalar dependencias

```bash
git clone https://github.com/PatrickAranda/framegym.git
cd framegym

pnpm install --ignore-scripts
pnpm --dir apps/backend-api install --ignore-scripts
pnpm --dir apps/web-client install --ignore-scripts
```

> `--ignore-scripts` evita bloqueos con hooks de instalación en Windows. No ejecutes
> `npm audit fix --force`: puede romper las versiones de NestJS.

### 2. Preparar el entorno Python de Atlas

```bash
pnpm run setup:atlas
```

Crea `apps/atlas-python/.venv` e instala `apps/atlas-python/requirements.txt`.

<details>
<summary>Equivalente en macOS / Linux</summary>

```bash
cd apps/atlas-python
python3.11 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
```

</details>

### 3. Colocar credenciales y variables de entorno

Ninguno de estos archivos se sube a GitHub (están en `.gitignore`). Cada servicio trae un
`.env.example` con las variables vacías: cópialo como `.env` (o `.env.local` en el frontend) y
completa los valores.


| Archivo | Ubicación | Contenido |
| --- | --- | --- |
| `firebase-service-account.json` | `apps/backend-api/` | Llave de cuenta de servicio de Firebase. **Obligatoria** para el backend, que la carga desde esa ruta. Atlas también la encuentra ahí. |
| `.env` | `apps/backend-api/` | Correo, Gemini, Transbank y datos del emisor SII |
| `.env.local` | `apps/web-client/` | Config pública de Firebase y URLs de los servicios |
| `.env` | `apps/atlas-python/` | Gemini y, opcionalmente, credenciales de Firebase por variables |

El detalle de cada variable está en [Variables de entorno y credenciales](#variables-de-entorno-y-credenciales).

### 4. Levantar todo

```bash
pnpm run dev
```

Arranca los 3 servicios en una sola terminal, cada uno con su prefijo de color:

| Proceso | Color | URL | Verificación rápida |
| --- | --- | --- | --- |
| `BACKEND` (NestJS) | Azul | <http://localhost:3000> | `GET /sucursales` |
| `ATLAS-PY` (FastAPI) | Magenta | <http://localhost:8000> | `GET /health` |
| `FRONTEND` (Next.js) | Amarillo | <http://localhost:3001> | Landing y `/login` |

El frontend espera 4 segundos antes de arrancar para que NestJS ya esté escuchando. `Ctrl + C`
detiene los tres procesos (`concurrently -k`).

<details>
<summary>Equivalente en macOS / Linux (tres terminales)</summary>

```bash
pnpm --dir apps/backend-api run start:dev
cd apps/atlas-python && .venv/bin/python main.py
pnpm --dir apps/web-client exec next dev -p 3001
```

</details>

---

## Variables de entorno y credenciales

### `apps/web-client/.env.local`

| Variable | Requerida | Descripción |
| --- | --- | --- |
| `NEXT_PUBLIC_FIREBASE_API_KEY`, `..._AUTH_DOMAIN`, `..._PROJECT_ID`, `..._STORAGE_BUCKET`, `..._MESSAGING_SENDER_ID`, `..._APP_ID` | Sí | Configuración web del proyecto Firebase |
| `NEXT_PUBLIC_API_URL` | No | URL de NestJS. Por defecto `http://localhost:3000` |
| `NEXT_PUBLIC_ATLAS_URL` | No | URL de Atlas. Por defecto `http://localhost:8000` |

### `apps/backend-api/.env`

| Variable | Requerida | Descripción |
| --- | --- | --- |
| `CLOUDINARY_CLOUD_NAME` / `CLOUDINARY_API_KEY` / `CLOUDINARY_API_SECRET` | Sí | Credenciales de Cloudinary para subir avatares, galería, certificados y fotos de máquinas |
| `EMAIL_USER` / `EMAIL_PASS` | Sí | Cuenta Gmail con contraseña de aplicación para Nodemailer. `SMTP_USER` / `SMTP_PASS` se aceptan como alternativa en membresías y rutinas |
| `GEMINI_API_KEY` | Sí, para chat de respaldo | Usada por los chats de respaldo de membresías y rutinas en NestJS |
| `GEMINI_MODEL` | No | Por defecto `gemini-flash-lite-latest` |
| `TRANSBANK_ENV` | No | `PRODUCTION` activa producción; cualquier otro valor usa el ambiente de integración |
| `TRANSBANK_COMMERCE_CODE` / `TRANSBANK_API_KEY` | Solo en producción | Si faltan, se usan las credenciales públicas de integración de Webpay Plus |
| `SII_EMISOR_RUT`, `SII_EMISOR_RAZON_SOCIAL`, `SII_EMISOR_GIRO`, `SII_EMISOR_DIRECCION` | No | Datos del emisor impresos en la boleta. Tienen valores de ejemplo por defecto |
| `SII_RESOLUCION_NUMERO`, `SII_RESOLUCION_FECHA` | No | Resolución SII impresa en la boleta |
| `SII_API_URL` / `SII_API_KEY` | No | Integración opcional con un proveedor de timbraje SII |

> El puerto de NestJS está fijo en `3000` (`apps/backend-api/src/main.ts`).

### `apps/atlas-python/.env`

| Variable | Requerida | Descripción |
| --- | --- | --- |
| `GEMINI_API_KEY` | Sí | Clave de Google AI Studio |
| `GEMINI_MODEL` | No | Por defecto `gemini-flash-lite-latest` |
| `NESTJS_API_URL` | No | Por defecto `http://localhost:3000` |
| `PORT` | No | Por defecto `8000` |
| `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` | No | Alternativa al JSON de cuenta de servicio |

Atlas resuelve la conexión a Firestore en este orden (`atlas_tools.py`):

1. Variables `FIREBASE_*`.
2. Un archivo `*firebase*.json` o `serviceAccountKey.json` en `apps/atlas-python/` o `apps/backend-api/`.
3. Si no hay credenciales, puente HTTP contra NestJS (`NESTJS_API_URL`).

---

## Comandos del monorepo

| Comando | Qué hace |
| --- | --- |
| `pnpm run dev` | Levanta backend, Atlas y frontend en paralelo |
| `pnpm run setup:atlas` | Crea el `.venv` de Atlas e instala sus dependencias |
| `pnpm run dev:backend` | Solo NestJS (`start:dev`, con recarga) |
| `pnpm run dev:frontend` | Solo Next.js en el puerto `3001` |
| `pnpm run dev:atlas` | Solo Atlas (Uvicorn con recarga, puerto `8000`) |
| `pnpm --dir apps/web-client run build` | Build de producción y chequeo de tipos del frontend |
| `pnpm --dir apps/web-client run lint` | ESLint del frontend |
| `pnpm --dir apps/backend-api run build` | Compila NestJS a `dist/` |
| `pnpm --dir apps/backend-api run test` | Tests unitarios del backend (Jest) |
| `apps\atlas-python\.venv\Scripts\python.exe -m py_compile apps/atlas-python/main.py apps/atlas-python/atlas_tools.py` | Revisa la sintaxis de Atlas sin levantarlo |

---

## Módulos funcionales

### Portal del atleta (`role: "user"`)

| Ruta | Módulo | Qué ofrece |
| --- | --- | --- |
| `/` | Landing | Hero, clases, progreso, tienda y mapa de sedes |
| `/login`, `/register`, `/form-per` | Acceso | Autenticación Firebase y formulario de personalización inicial |
| `/dashboard`, `/mi-cuenta` | Cuenta | Inicio personalizado del socio y datos de la cuenta |
| `/rutinas` | Rutinas | Creador/editor estilo Hevy y rutinas recomendadas |
| `/wikimuscle` | WikiMuscle | Atlas muscular, NutriGuía y calculadoras de IMC y calorías |
| `/progreso` | Progreso | Perfil, historial de entrenamientos, composición corporal y galería |
| `/comunidad` | Comunidad | Feed social en tiempo real compartido con Android |
| `/clases` | Clases | Horario de la sede y sesiones privadas 1 a 1 |
| `/membresia` | Membresía | Plan vigente, renovación, upgrade/downgrade y trámites |
| `/tienda` | Tienda | Catálogo, carrito, favoritos y checkout |
| `/soporte` | Soporte | Tickets del socio |

#### Rutinas (`/rutinas`)

- Dos columnas: **Mis Rutinas** (máximo **5 rutinas propias**) y **Recomendadas** por el administrador.
- Editor con nota fijada, temporizador de descanso, tabla de series (efectiva, calentamiento,
  drop set) con kg y repeticiones, y GIF de cada ejercicio.
- Panel lateral con total de ejercicios y series, duración estimada, distribución muscular y
  buscador sobre la biblioteca `atlasmuscular`.
- Las recomendadas se pueden clonar a "Mis Rutinas", y cualquier rutina se puede recibir en PDF
  por correo.

#### WikiMuscle (`/wikimuscle`)

- **Atlas muscular** (`/wikimuscle/atlas-muscular`): mapa anatómico SVG por zonas. Cada
  ejercicio tiene nombre, equipamiento, GIF, descripción biomecánica e instrucciones paso a paso.
- **NutriGuía** (`/wikimuscle/nutri-guia`) con planes nutricionales enviables en PDF.
- **Calculadoras** de IMC (`/wikimuscle/calculadora-imc`) y calorías (`/wikimuscle/calculadora-calorias`).

#### Progreso (`/progreso`)

- **Perfil editable:** foto (Cloudinary), nombre, `@username`, biografía, estatura y objetivo.
- **Historial de entrenamientos:** sesiones registradas en Android (`workoutHistory`) en tiempo
  real, con desglose por ejercicio, duración, volumen total y medallas de récord personal (PR).
- **Composición corporal:** peso, masa magra, masa grasa, % de grasa y otros, con variación
  respecto a la medición anterior y gráfico histórico.
- **Galería:** fotos por ángulo y fecha con comparador **Antes / Después**.

#### Comunidad (`/comunidad`)

Feed en tiempo real sobre las colecciones compartidas con Android: perfiles
(`community_profiles`), publicaciones con comentarios y likes (`community_posts`), seguidores
(`community_follows`) y notificaciones (`community_notifications`). Las rutinas publicadas se
pueden importar. El buscador ignora mayúsculas, tildes y el prefijo `@`.

#### Clases y sesiones 1 a 1 (`/clases`)

- Horario semanal filtrado por la sede del socio: Boxeo, Kick Boxing, Funcional, Zumba, GAP,
  Pilates y Core & Flex, con cupos en vivo y avisos por correo.
- **Sesiones 1 a 1 (solo Plan Advance, `membresia3`):** el socio queda emparejado con el coach
  de su misma sede, con chat y solicitud de bloques privados de hasta 90 minutos.

#### Membresía (`/membresia`)

- Plan vigente (Basic, Pro, Advance), sede, días restantes con aviso desde **5 días** antes del
  vencimiento, antigüedad e historial de pagos.
- **Renovar:** extiende desde el vencimiento actual vía Webpay Plus y emite boleta.
- **Upgrade:** disponible de inmediato.
- **Downgrade:** requiere **365 días** de antigüedad; si falta, se muestra cuántos días quedan.
- **Gestionar membresía:** ticket de arreglo con la sede o solicitud de baja con feedback obligatorio.

#### Tienda (`/tienda`)

- Catálogo con stock real, reseñas, etiquetas, favoritos y carrito en `users/{uid}/cart`.
- **Evento de descuento masivo** (`store_settings/active_event`) con banner y cuenta regresiva.
- **Entrega:** despacho BlueExpress con correos en cada cambio de etapa, o **retiro gratis en
  sede** con código `FG-PICKUP-...` y pase QR adjunto a la boleta.

### Panel staff (`/staff/dashboard`)

- Detecta la sede del coach (`sucursal`, `personalizacion.sucursal` o
  `personalizacion.medidas.sucursal`) y carga sus datos.
- **Mis alumnos** y **chats** muestran solo socios de su sede con **Plan Advance**.
- Crea, inicia, finaliza o cancela clases (`staff_classes`), controla asistencia, responde
  solicitudes 1 a 1 (`staff_chats`) y envía avisos por correo a la sede.

### Panel de administración (`/admin`)

Menú lateral (`NavbarAdmin.tsx`) con contador de reportes pendientes:

| Ruta | Sección | Qué hace |
| --- | --- | --- |
| `/admin/dashboard-admin` | Dashboard | KPIs (ingresos, órdenes, usuarios activos), rendimiento y actividad reciente |
| `/admin/usuarios` | Usuarios | Listado en tiempo real con filtros por sede y plan, cambio de rol y baja (respaldo en `users_bajas` y borrado en Firebase Auth) |
| `/admin/membresias` | Membresías | Planes, asignación manual y renovaciones |
| `/admin/tienda` | Productos | CRUD de productos, stock y eventos de descuento |
| `/admin/pedidos` | Pedidos | Etapas de despacho BlueExpress |
| `/admin/punto-retiro` | Punto de retiro | Escáner QR para entregar compras en sede |
| `/admin/rutinas` | Rutinas | Rutinas recomendadas |
| `/admin/maquinas` | Máquinas | Catastro por sede y zona muscular, con QR único por máquina |
| `/admin/ejercicios` | WikiMuscle | Biblioteca de ejercicios |
| `/admin/nutriguia` | NutriGuía | Planes nutricionales |
| `/admin/anuncios` | Anuncios | Avisos que ven los socios |
| `/admin/reportes` | Reportes | Dos bandejas: trámites de membresía y fallas de máquinas |
| `/admin/verificacion` | Verificación | Código de seguridad de 6 dígitos para entrar al panel |

**Bandejas de reportes (`/admin/reportes`)**

1. **Soporte y trámites de membresía** (`soporte`): filtros por `CAMBIO_SEDE`,
   `CONGELAMIENTO_MEDICO`, `ARREGLO_MEMBRESIA` y `BAJA_MEMBRESIA`, visor del certificado médico
   y respuesta en tres estados (`EN_TRAMITE`, `CITADO_SEDE`, `RESUELTO_ONLINE`). Con
   `applySystemChanges: true`, el sistema cambia la sede o suma los días de reposo al
   vencimiento automáticamente.
2. **Reportes de máquinas** (`reportmachines`): fallas reportadas por QR con foto. Al
   actualizar el ticket se sincroniza el estado de la máquina (`habilitada`,
   `en_mantenimiento`, `deshabilitada`).

---

## Agentes de IA: Atlas y Atenea

Los chats de **Membresías** (`AtlasMembresiaChat.tsx`), **Tienda** (`FrameBotChat.tsx`) y
**Rutinas** (`FrameBotRutinasChat.tsx`) comparten la misma arquitectura conversacional y usan el
microservicio `apps/atlas-python` (v5.5).

### Dos agentes intercambiables

Desde el ícono de configuración (`FiSettings`) en la cabecera de cualquier chat se elige el agente:

| Agente | Personalidad | Colores | Voz (`edge-tts`) |
| --- | --- | --- | --- |
| **Atlas** | Táctico, seguro y carismático | Dorado (`#fbbf24`, `#f59e0b`) | `es-CL-LorenzoNeural`, `rate +16%`, `pitch +0Hz` |
| **Atenea** | Chispeante, ingeniosa, cómplice y muy simpática | Violeta / magenta (`#c084fc`, `#a855f7`) | `es-CL-CatalinaNeural`, `rate +16%`, `pitch +2Hz` |

- Ambos comparten las mismas herramientas; solo cambian personalidad, voz y colores (incluido el
  `RobotHead` de `robot-heads`, con `trimColor` y `screenColor` propios).
- **Persistencia:** el agente elegido, el volumen y el silencio se guardan en `localStorage`
  (`framegym_selected_agent`, `framegym_agent_volume`, `framegym_agent_muted`) y se sincronizan
  al instante entre chats y pestañas con el evento `framegym-agent-persona-change` y `storage`.
- **Detalles de interfaz:**
  - En reposo, el ícono flotante muestra el `RobotHead` dormido (`sleeping`) con un aura
    (`.atlas-trigger-aura`) y un anillo de pulso (`.atlas-trigger-ring`) del color del agente;
    al pasar el cursor despierta con el gesto `happy`.
  - El botón de envío (`.atlas-send-btn`, flecha `FiArrowUp`) queda discreto con el input vacío
    y se ilumina al escribir.
  - El `RobotHead` cambia de gesto según el estado: `idle`, `listening`, `thinking`,
    `searching`, `working`, `speaking`, `happy`, `error` y `sleeping`.

### Llamadas a herramientas en un solo turno

`main.py` llama a Gemini con la ejecución automática de funciones desactivada
(`AutomaticFunctionCallingConfig(disable=True)`) y ejecuta las funciones Python en un solo
viaje, con un interceptor de respaldo (`try_intercept_json_tool_output`). Esto evita errores de
`thought_signature` y reduce cuota y latencia.

| Módulo (endpoint) | Herramientas |
| --- | --- |
| **Tienda** (`/tienda/chatbot`, `/atlas/tienda`) | `buscar_suplementos_nutricionales`, `buscar_equipamiento_y_accesorios`, `buscar_combos_y_promociones_con_descuento`, `consultar_stock_y_precio_producto`, `agregar_producto_al_carrito`, `quitar_producto_del_carrito`, `marcar_producto_favorito` |
| **Rutinas** (`/rutinas/framebot`, `/atlas/rutinas`) | `mostrar_catalogo_grupos_musculares_wikimuscle`, `buscar_ejercicios_wikimuscle`, `mostrar_rutinas_del_usuario_o_admin`, `mostrar_catalogo_de_splits`, `crear_nueva_rutina_usuario`, `editar_rutina_existente_usuario`, `eliminar_rutina_usuario` |
| **Membresías** (`/membership/atlas-chat`, `/atlas/membresia`) | `abrir_formulario_cambio_sede`, `abrir_formulario_congelamiento_medico`, `mostrar_atajos_renovacion_membresia` |

En Membresías, los formularios de cambio de sede (2 pasos) y congelamiento médico (4 pasos, con
carga de JPG/PNG/PDF) se completan como conversación guiada y terminan con botones
**Confirmar** / **Cancelar** antes de crear el ticket.

### Bienvenida en el landing público

En el hero del landing (`app/components/landing/AgentWelcome.tsx`) Atlas y Atenea saludan con
una nube de texto que se escribe sola. El audio **nunca** arranca solo: el visitante pulsa
**Escuchar bienvenida**. El audio se busca en este orden:

1. MP3 estáticos en `apps/web-client/public/landing/audio/bienvenida-{atlas,atenea}.mp3`.
   Se generan con las mismas voces chilenas:
   `apps/atlas-python/.venv/Scripts/python.exe apps/atlas-python/scripts/generar_audio_bienvenida.py`
   (en macOS/Linux, `.venv/bin/python`).
2. `POST /atlas/tts` del microservicio, si está corriendo.
3. `speechSynthesis` del navegador, priorizando voces `es-CL`.

Los avatares son `RobotHead` de [robot-heads](https://github.com/fayazara/robot-heads) (MIT).

### Voz

- **Respuesta hablada:** `edge-tts` con la voz chilena del agente activo. Si falla, el
  navegador usa `speechSynthesis`, priorizando voces `es-CL`.
- **Primera frase al instante:** `build_instant_voice_payload` sintetiza solo la primera oración
  (con caché en memoria de hasta 250 entradas) y la devuelve en `audioBase64` junto con
  `remainingSpeechText`. El frontend la reproduce mientras pide el resto a `POST /atlas/tts`.
- **Sin emojis en voz alta:** antes de sintetizar, `apply_jarvis_phonetics` (Python, con
  `EMOJI_AND_SYMBOL_PATTERN`) y `formatPhoneticTextForSpeech` (TypeScript) eliminan emojis,
  banderas, flechas y selectores Unicode para que la voz no los describa.
- **Pronunciación:** las mismas funciones adaptan términos como FrameGym → "Freim Yim", WikiMuscle → "Güiki Máscol",
  Webpay Plus → "Güeb pei Plus", BlueExpress → "Blu Exprés", Whey → "güey" y CLP → "pesos".
- **Volumen:** al pasar el cursor sobre el botón de silencio aparece un control de 0 a 100 % que
  ajusta el audio en vivo; el ícono cambia entre `FiVolumeX`, `FiVolume1` y `FiVolume2`.

### Dictado por voz (`useAtlasVoice.ts`)

- No depende de `SpeechRecognition`, así que funciona en Chrome, Edge, Brave, Opera GX y
  Firefox: graba `audio/webm;codecs=opus` con `MediaRecorder` y mide el nivel con `AnalyserNode`.
- Mientras graba, el input se reemplaza por una cápsula con un punto de grabación
  (`.atlas-rec-dot`) y 20 barras simétricas que reaccionan a la voz.
- Corta tras **750 ms de silencio** después de hablar (o 6,5 s sin voz), envía el audio a
  `POST /atlas/transcribe` (Gemini multimodal) y manda el texto al chat.

---

## Pagos (Transbank Webpay Plus) y Boleta SII DTE 39

Membresías y tienda usan el mismo flujo con `transbank-sdk`:

1. **Crear** (`POST /transbank/membership/create` o `POST /transbank/store/create`): genera un
   `buyOrder` (`FGM-...` membresía, `FGS-...` tienda), guarda la intención en
   `transbank_transactions/{token}` y devuelve `{ token, url }`.
2. **Redirigir:** el frontend envía un formulario POST con `token_ws` a Webpay.
3. **Volver:** Webpay redirige a la `returnUrl` con `token_ws` (aprobado o rechazado) o
   `TBK_TOKEN` (anulado por el usuario).
4. **Confirmar** (`POST /transbank/commit`, idempotente): si está autorizado, activa o extiende
   la membresía (o descuenta stock y crea la orden), calcula Neto e IVA (19 %), genera la
   **Boleta DTE 39** en PDF con PDFKit (timbre, QR, voucher y código de retiro si aplica) y la
   envía por correo.

> En desarrollo se usa el ambiente de integración de Transbank. Las tarjetas de prueba están en
> [Transbank Developers](https://www.transbankdevelopers.cl/).

---

## Referencia de API

### NestJS (`http://localhost:3000`)

Las rutas protegidas esperan `Authorization: Bearer <Firebase ID token>`.

| Módulo | Rutas principales |
| --- | --- |
| **Auth** | `POST /auth/register`, `POST /auth/login`, `GET /auth/profile` |
| **Sucursales** | `GET /sucursales`, `POST /sucursales/:id/mapa`, máquinas por sede en `/sucursales/:id/maquinas...`, `GET /sucursales/admin/reportes`, `PATCH /sucursales/admin/reportes/:reportId` |
| **Transbank** | `POST /transbank/membership/create`, `POST /transbank/store/create`, `POST /transbank/commit`, `GET /transbank/status/:token` |
| **Membresías** | `GET /membership/:uid`, `POST /membership/subscribe`, `POST /membership/atlas-chat`, `POST /membership/tickets/create`, `POST /membership/tickets/medical-freeze` (multipart, campo `archivo`), `GET /membership/tickets/user/:uid` |
| **Membresías (admin)** | `GET /membership/admin/tickets`, `POST /membership/admin/tickets/:ticketId/respond`, `GET /membership/admin/users-with-plans`, `POST /membership/admin/assign-plan`, `POST /membership/admin/renew-manual`, `POST /membership/admin/remove-user-plan`, `POST /membership/admin/create-plan`, `PUT /membership/plan/:id`, `DELETE /membership/admin/plan/:id` |
| **Tienda** | `GET /tienda/products`, `GET /tienda/product/:id`, reseñas en `/tienda/product/:id/reviews`, `GET/POST/DELETE /tienda/discount-event`, carrito en `/tienda/cart/:userId`, favoritos en `/tienda/favorite(s)/:userId`, `POST /tienda/checkout`, `POST /tienda/chatbot` |
| **Tienda (admin)** | `POST /tienda/product`, `POST /tienda/product/:id/update`, `DELETE /tienda/product/:id`, `GET /tienda/orders`, `PATCH /tienda/orders/:orderId/shipping-status`, `POST /tienda/orders/verify-qr`, `PATCH /tienda/orders/:orderId/pickup`, `GET /tienda/metrics` |
| **Rutinas** | `GET/POST /rutinas`, `PUT/DELETE /rutinas/:id`, `POST /rutinas/framebot`, CRUD de recomendadas en `/rutinas-admin/recomendadas` |
| **WikiMuscle** | `GET /atlasmuscular`, `GET /atlasmuscular/:id`, CRUD en `/wiki-muscle/exercises` |
| **Nutrición y salud** | CRUD en `/nutrition`, `POST /nutrition/send-pdf`, `POST /health-tools/imc`, `POST /health-tools/calories` |
| **Progreso** | `GET /progress`, `PATCH /progress/profile`, `POST /progress/avatar`, `POST /progress/record`, `POST /progress/gallery`, `POST /progress/daily`, `DELETE /progress/record/:id`, `DELETE /progress/gallery/:id` |
| **Comunidad** | `GET /community/overview`, `POST /community/follow/:targetUid`, posts, likes y comentarios en `/community/posts...`, `GET /community/notifications` |
| **Clases y chat (socio)** | `GET /user/classes-hub`, `POST /user/classes/:classId/enroll` / `unenroll`, `POST /user/chat/send`, `POST /user/chat/read`, `POST /user/chat/request-session` |
| **Staff** | `GET /staff/dashboard/:coachUid`, `GET /staff/schedule/:coachUid`, `POST /staff/classes`, `POST /staff/classes/:classId/cancel`, `PATCH /staff/classes/:classId/attendance`, `PATCH /staff/sessions/:sessionId`, `POST /staff/classes/notify`, más las rutas `/user/staff/...` |
| **Máquinas** | `GET/POST /maquines`, `PATCH/DELETE /maquines/:id`, `PATCH /maquines/:id/estado`, `GET /maquines/sucursales` |
| **Soporte** | `POST /soporte`, `GET /soporte/mis-tickets`, `GET /soporte/admin/todos`, `PATCH /soporte/:id/responder`, `GET /soporte/admin/maquinas`, `PATCH /soporte/admin/maquinas/:id` |
| **Usuarios (admin)** | `GET /user-admin`, `GET /user-admin/metrics`, `PATCH /user-admin/:uid`, `PATCH /user-admin/:uid/role`, `POST /user-admin/toggle-status`, `DELETE /user-admin/:uid` |
| **Anuncios** | `GET /anuncios`, `GET /anuncios/all`, `POST /anuncios`, `PATCH/DELETE /anuncios/:id` |

### Atlas — FastAPI (`http://localhost:8000`)

| Ruta | Descripción |
| --- | --- |
| `POST /tienda/chatbot` (alias `/atlas/tienda`) | Atlas/Atenea en tienda: inventario, carrito y favoritos |
| `POST /rutinas/framebot` (alias `/atlas/rutinas`) | Atlas/Atenea en rutinas: CRUD, splits y WikiMuscle |
| `POST /membership/atlas-chat` (alias `/atlas/membresia`) | Atlas/Atenea en membresía: estado del plan y trámites guiados |
| `POST /atlas/transcribe` | Transcribe audio Base64 (`audio/webm`) a texto |
| `POST /atlas/tts` | Sintetiza voz chilena con `edge-tts` (fonética, filtro de emojis y caché) |
| `GET /health` | Estado, modelo Gemini activo, perfiles de voz, fecha del sistema y si hay API key |

---

## Base de datos (Cloud Firestore)

Firestore es la fuente única de verdad para web, NestJS, Atlas y Android.

| Colección | Contenido |
| --- | --- |
| `users/{uid}` | Perfil y membresía: `nombre`, `apellido`, `username`, `email`, `rut`, `role` (`user` \| `staff` \| `admin`), `sucursal`, `planId`, `planName`, `planStartDate`, `vencimiento` (`YYYY-MM-DD`), `estadoMembresia`, `diasCongelados`, objeto `personalizacion` (sede, objetivo, medidas). Subcolecciones `paymentHistory`, `cart`, `favorites` |
| `users_bajas/{uid}` | Respaldo de cuentas dadas de baja |
| `sucursales/{id}` | Sedes (`"1"` Independencia, `"2"` Renca, `"3"` Batuco) |
| `membresias/{id}` | Planes (`membresia1`, `membresia2`, `membresia3` = Plan Advance) con `name`, `price`, `features`, `order` |
| `rutinas`, `rutinas_recomendadas` | Rutinas de usuario (`ownerUid`, `items[]` con `series[]`) y oficiales |
| `atlasmuscular`, `ejercicios` | Biblioteca WikiMuscle |
| `nutritional_plans` | Planes de NutriGuía |
| `progress`, `gallery` | Mediciones corporales y fotos de progreso |
| `workoutHistory` | Sesiones registradas desde Android (`ejercicios[]`, `volumenTotalKg`, `duracionSegundos`, flag `isPr`) |
| `community_profiles`, `community_posts` (+ `comments`), `community_follows`, `community_notifications` | Red social |
| `staff_classes`, `staff_chats` | Clases por sede, chats coach–alumno y solicitudes 1 a 1 |
| `products` (+ `reviews`), `catalogs`, `store_settings/active_event` | Tienda y evento de descuento |
| `orders/{orderId}` | Órdenes: `items[]`, `montoNeto`, `montoIva`, `deliveryMethod` (`pickup` \| `delivery`), `pickupCode`, `shippingStatus` |
| `transbank_transactions/{token}` | Trazabilidad de pagos Webpay (`buyOrder`, `type`, `amount`, `status`) |
| `soporte/{ticketId}` | Tickets generales y trámites de membresía (`subtipo`, `estadoTicket`, `sedeDestino`, `diasReposo`, `archivoUrl`) |
| `machines`, `reportmachines` | Máquinas por sede y reportes de fallas |
| `anuncios` | Avisos publicados por administración |

> Al filtrar por sede, revisa siempre `sucursal`, `sucursalId`, `personalizacion.sucursal` y
> `personalizacion.medidas.sucursal`: según el origen del registro (web o Android) el dato puede
> estar en cualquiera de ellos.

---

## Estructura del repositorio

```text
framegym-project/
├── package.json              Scripts del monorepo (pnpm + concurrently)
├── pnpm-workspace.yaml
└── apps/
    ├── web-client/           Frontend Next.js (:3001)
    │   ├── public/landing/   Logo e imágenes del landing
    │   ├── lib/              firebase.ts y servicios HTTP
    │   └── app/
    │       ├── page.tsx      Landing
    │       ├── login/ register/ form-per/ dashboard/ mi-cuenta/
    │       ├── rutinas/ wikimuscle/ progreso/ comunidad/
    │       ├── clases/ membresia/ tienda/ soporte/
    │       ├── staff/dashboard/
    │       ├── admin/        Panel de administración (ver tabla de rutas)
    │       └── components/   Navbars, Footer, chats de Atlas/Atenea, useAtlasVoice.ts, PickupQrScanner, mapa de sedes
    ├── backend-api/          Backend NestJS (:3000)
    │   └── src/
    │       ├── main.ts       Arranque, CORS y límite de 50 MB
    │       ├── auth/         Firebase Admin, AuthGuard y perfiles
    │       ├── transbank/    Webpay Plus
    │       ├── membership/   Planes, boletas DTE 39 y tickets
    │       ├── tienda/       Catálogo, carrito, órdenes, QR y descuentos
    │       ├── RutinasAdmin/ Rutinas, WikiMuscle (atlasmuscular) y PDFs
    │       ├── wiki-muscle/  CRUD de ejercicios
    │       ├── nutrition/ health-tools/
    │       ├── progress/ community/ user/ staff/
    │       ├── maquines/ sucursales/ soporte/
    │       ├── user-admin/ anuncios/
    │       └── cloudinary/   Subida de imágenes y archivos
    └── atlas-python/         Microservicio IA FastAPI (:8000)
        ├── main.py           Agentes, /atlas/transcribe, /atlas/tts, /health
        ├── atlas_tools.py    Acceso a Firestore/NestJS, splits y utilidades
        └── requirements.txt
```

---

## Convenciones técnicas

- **Paleta:** fondos oscuros (`#050a18`, `#0b1020`, `#13192b`), acento dorado (`#fbbf24`,
  `#f59e0b`) y azul (`#3b82f6`) para la marca y Atlas, violeta/magenta (`#a855f7`, `#c084fc`,
  `#e879f9`) para Atenea; éxito `#10b981`, alerta `#ef4444`, información `#38bdf8`.
- **Estilos e íconos:** CSS Modules (`*.module.css`) e íconos de `react-icons/fi` y
  `lucide-react`. Preferir íconos vectoriales a emojis en la interfaz.
- **GIFs de ejercicios en GitHub:** convertir enlaces `/blob/` a `raw.githubusercontent.com` y
  usar `referrerPolicy="no-referrer"` para evitar bloqueos de hotlinking.
- **Autenticación:** el frontend envía `Authorization: Bearer <idToken>`
  (`auth.currentUser.getIdToken()`) y NestJS lo valida con `AuthGuard`.

---

## Flujo Git y Pull Requests (obligatorio)

Aplica a cualquier cambio en este repositorio, hecho por personas o por asistentes de IA:

1. **Nunca trabajar sobre `main`.** Ni commits, ni push, ni merge directos.
2. **Crear una rama** desde `main` actualizado con un nombre descriptivo: `feat/...`, `fix/...`,
   `refactor/...`, `docs/...` o `test/...`.
3. **Verificar antes de subir**, según lo que se tocó:
   - Frontend: `pnpm --dir apps/web-client run build` y `pnpm --dir apps/web-client run lint`
   - Backend: `pnpm --dir apps/backend-api run build`
   - Atlas: `py_compile` de `main.py` y `atlas_tools.py` (ver [comandos](#comandos-del-monorepo))
   - `git status` para confirmar que no van `.env`, llaves de Firebase ni `.venv/`.
4. **Commits atómicos** con [Conventional Commits](https://www.conventionalcommits.org/es/)
   (`feat:`, `fix:`, `refactor:`, `docs:`, `chore:`) y `git push -u origin <rama>`.
5. **Abrir un Pull Request hacia `main`** (listo para revisión, o *Draft* si falta validar) con:
   - **Resumen:** qué cambió y por qué.
   - **Archivos modificados:** módulos afectados.
   - **Guía de testeo:** pasos concretos para probarlo.
6. **No hacer merge sin aprobación explícita** del responsable tras las pruebas manuales.

---

## Seguridad y datos personales

- **Rutas cerradas por defecto:** `AccessGuard` exige sesión en todo el backend. Una ruta solo queda
  abierta con `@Public()`, y se restringe con `@Roles('admin')`, `@Roles('staff', 'admin')`,
  `@OwnerParam('uid')` u `@OwnerBody('uid')`. `access.guard.spec.ts` recorre todas las rutas y falla
  si alguna queda abierta sin estar en la lista.
- **Llamadas desde el frontend:** usa `apiFetch` (`lib/api-fetch.ts`), que agrega el token de la sesión.
- **Identidad en Atlas:** el uid sale del token (`session.py`), nunca del cuerpo de la petición.
- **Panel de administración:** el código de 6 dígitos lo genera el backend y llega al correo de la
  cuenta admin. Vence en 10 minutos.
- **Secretos fuera del repositorio:** `.gitignore` excluye `.env`, `.env.local`, `.env.*`,
  `firebase-service-account.json`, `serviceAccountKey.json`, `*firebase*.json` y `.venv/`.
  Nunca subas credenciales en el código fuente; si una se filtra, rótala.
- **Datos sensibles:** certificados médicos, RUT, historial físico y correos de socios deben
  quedar restringidos por rol, conforme a la Ley N.º 19.628 y la Ley N.º 21.719.

---

## Autor

**Patrick Aranda** · [GitHub](https://github.com/PatrickAranda) · [LinkedIn](https://www.linkedin.com/in/patrick-aranda-rodriguez-366a8a458/)
