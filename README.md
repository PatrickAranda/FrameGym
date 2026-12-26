# FrameGym

Plataforma web para administrar una cadena de gimnasios con varias sedes. Conecta a atletas, entrenadores y administradores en un solo sistema, que comparte datos en tiempo real con una app Android.

Es mi proyecto de título de Ingeniería en Informática (INACAP), desarrollado en equipo. **Estuve a cargo del backend y el frontend.**

> Este repositorio presenta el proyecto. El código es privado; puedo mostrarlo en una entrevista.

## Qué hace

**Atletas**
- Crean sus rutinas, revisan su progreso y participan en la comunidad.
- Reservan clases y sesiones 1 a 1 en su sede.
- Contratan o renuevan su membresía y compran en la tienda, con despacho o retiro con código QR.

**Entrenadores**
- Administran clases, asistencia y solicitudes de los alumnos de su sede.

**Administradores**
- Gestionan usuarios, membresías, productos, pedidos, máquinas y reportes de fallas.

**Asistente de IA**
- Atlas y Atenea responden por texto o voz y ejecutan acciones en la cuenta, como crear una rutina o agregar un producto al carrito.

## Arquitectura

```mermaid
flowchart TD
    U[Navegador] --> W[Frontend web<br/>Next.js + React]
    M[App Android] --> F[(Firebase<br/>Auth + Firestore)]
    W -->|REST| B[Backend<br/>NestJS]
    W -->|Chat y voz| A[Servicio de IA<br/>FastAPI + Gemini]
    W -->|Tiempo real| F
    B --> F
    A --> F
    B --> T[Transbank<br/>Webpay Plus]
    B --> C[Cloudinary]
    B --> P[Correos y boletas en PDF]
```

## Decisiones técnicas

- **Lecturas en tiempo real, operaciones por el backend.** Las vistas que cambian al instante escuchan Firestore directamente. Los pagos, correos, PDF y subidas de imágenes pasan por NestJS.
- **IA en un servicio separado.** Si deja de responder, el frontend usa los endpoints equivalentes del backend.
- **Confirmación de pago idempotente.** Repetir la confirmación no duplica una compra ni una renovación.
- **Datos separados por sede.** Clases, chats, avisos y máquinas se filtran según la sucursal del usuario.

## Tecnologías

| Capa | Tecnologías |
| --- | --- |
| Frontend | Next.js, React, TypeScript, CSS Modules |
| Backend | NestJS, Firebase Admin SDK, PDFKit, Nodemailer |
| IA y voz | Python, FastAPI, Gemini, edge-tts |
| Datos | Cloud Firestore, Firebase Authentication |
| Servicios | Transbank Webpay Plus (ambiente de integración), Cloudinary |

## Autor

**Patrick Aranda** · [GitHub](https://github.com/PatrickAranda) · [LinkedIn](https://www.linkedin.com/in/patrick-aranda-rodriguez-366a8a458/)
