# Guía de instalación desde cero (Windows / PowerShell)

Pasos para levantar FrameGym FMS en un PC nuevo con Windows. Los tres servicios
(`backend-api`, `atlas-python` y `web-client`) se levantan juntos con `pnpm run dev`.

> Ninguna credencial real va en este repositorio. Pide los valores a Patrick por un canal privado.

---

## 1. Programas necesarios

| Programa | Versión | Cómo comprobarlo | Notas |
| --- | --- | --- | --- |
| Git | 2.40 o superior | `git --version` | <https://git-scm.com/download/win> |
| Node.js | 22 LTS (mínimo 20.9) | `node -v` | <https://nodejs.org>. Next.js 16 exige 20.9 o superior. Evita versiones impares (21, 23, 25) |
| pnpm | 10.20.0 | `pnpm -v` | Fijado en `package.json` (`packageManager`) |
| Python | **3.11, 64 bits** | `py -3.11 --version` | <https://www.python.org/downloads/release/python-3119/>. Marca "Add python.exe to PATH" y deja instalado el "py launcher" |
| VS Code (opcional) | Cualquiera | | El repo ya apunta el intérprete a `apps/atlas-python/.venv` |

Instalar pnpm en la versión del proyecto:

```powershell
npm install -g pnpm@10.20.0
# alternativa: corepack enable; corepack prepare pnpm@10.20.0 --activate
```

> **Por qué Python 3.11:** es la versión del proyecto. `requirements.txt` fija `pydantic==2.10.5`
> (`pydantic_core` 2.27.2), que trae binarios solo para Python 3.8 a 3.13 de 64 bits. Con Python 3.14
> o de 32 bits falla y aparece `ModuleNotFoundError: No module named 'pydantic_core._pydantic_core'`.

Si PowerShell bloquea scripts (`pnpm.ps1 cannot be loaded`), ejecuta una vez:

```powershell
Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned
```

---

## 2. Clonar e instalar dependencias de Node

Usa una ruta corta y **sin OneDrive** (por ejemplo `C:\dev`) para evitar problemas de rutas largas y sincronización.

```powershell
cd C:\dev
git clone https://github.com/PatrickAranda/framegym.git
cd framegym

pnpm install --frozen-lockfile --ignore-scripts
```

El repo es un workspace de pnpm (`pnpm-workspace.yaml` incluye `apps/*`), así que ese único comando
instala la raíz, `apps/backend-api` y `apps/web-client` con las versiones exactas de `pnpm-lock.yaml`,
incluidos los binarios nativos de Windows (Next SWC, Tailwind Oxide, LightningCSS).

No ejecutes `npm install` ni `npm audit fix --force`: el proyecto usa pnpm (el `package-lock.json` de
la raíz es un resto antiguo) y eso puede romper las versiones de NestJS.

---

## 3. Crear el entorno Python de Atlas

Un `.venv` **no se puede copiar ni mover** de carpeta: guarda rutas absolutas. Si se clonó o copió
el proyecto a otra ubicación, hay que borrarlo y crearlo de nuevo.

```powershell
cd apps\atlas-python

# Si ya existe un .venv roto o copiado de otra carpeta, bórralo
if (Test-Path .venv) { Remove-Item -Recurse -Force .venv }

py -3.11 -m venv .venv
.\.venv\Scripts\python.exe -m pip install --upgrade pip
.\.venv\Scripts\python.exe -m pip install -r requirements.txt

# Verificación: debe imprimir 3.11.x y "ok"
.\.venv\Scripts\python.exe --version
.\.venv\Scripts\python.exe -c "import pydantic_core, fastapi, uvicorn, google.genai, firebase_admin, edge_tts; print('ok')"

cd ..\..
```

> `pnpm run setup:atlas` hace lo mismo, pero primero prueba `python -m venv`, que puede tomar otra
> versión de Python si hay varias instaladas. Los comandos de arriba fuerzan la 3.11.

---

## 4. Credenciales y variables de entorno

Cada servicio trae un `.env.example`. Cópialos y completa los valores:

```powershell
Copy-Item apps\backend-api\.env.example  apps\backend-api\.env
Copy-Item apps\atlas-python\.env.example apps\atlas-python\.env
Copy-Item apps\web-client\.env.example   apps\web-client\.env.local
```

Resultado esperado (ninguno de estos archivos se sube a GitHub):

```text
apps/
├─ backend-api/
│  ├─ .env
│  └─ firebase-service-account.json   ← obligatorio
├─ atlas-python/
│  └─ .env
└─ web-client/
   └─ .env.local
```

### 4.1 `apps/backend-api/firebase-service-account.json` (obligatorio)

Llave de cuenta de servicio de Firebase. Firebase Console → ⚙️ Configuración del proyecto →
Cuentas de servicio → **Generar nueva clave privada**. Guarda el JSON con ese nombre exacto en
`apps/backend-api/`. Sin este archivo NestJS no arranca. Atlas también lo encuentra ahí, así que
no hace falta copiarlo a `atlas-python`.

### 4.2 `apps/backend-api/.env`

| Variable | ¿Obligatoria? | Qué es |
| --- | --- | --- |
| `CLOUDINARY_CLOUD_NAME` | Sí | Cloudinary → Dashboard → Cloud name |
| `CLOUDINARY_API_KEY` | Sí | Cloudinary → API Keys |
| `CLOUDINARY_API_SECRET` | Sí | Cloudinary → API Keys |
| `EMAIL_USER` | Sí | Cuenta Gmail que envía los correos |
| `EMAIL_PASS` | Sí | **Contraseña de aplicación** de Gmail (16 letras), no la contraseña normal |
| `FRONTEND_URL` | Recomendada | URL del frontend para los botones de los correos (por ejemplo `http://localhost:3001`). Sin ella los correos salen sin botones |
| `ACCOUNT_SECURITY_SECRET` | Recomendada | Secreto HMAC de "Mi Cuenta segura", mínimo 32 caracteres. En desarrollo usa uno temporal si falta; en producción es obligatorio |
| `FIREBASE_WEB_API_KEY` | Recomendada | La misma Web API Key que `NEXT_PUBLIC_FIREBASE_API_KEY`. Sin ella solo funciona la verificación por código de correo |
| `GEMINI_API_KEY` | Sí (chats de respaldo) | Clave de Google AI Studio |
| `GEMINI_MODEL` | No | Por defecto `gemini-flash-lite-latest` |
| `TRANSBANK_ENV` | No | Vacío = ambiente de integración (pruebas). `PRODUCTION` solo con credenciales reales |
| `TRANSBANK_COMMERCE_CODE`, `TRANSBANK_API_KEY` | Solo producción | Vacías usan las credenciales públicas de integración |
| `SII_EMISOR_RUT`, `SII_EMISOR_RAZON_SOCIAL`, `SII_EMISOR_GIRO`, `SII_EMISOR_DIRECCION` | No | Datos impresos en la boleta; tienen valores de ejemplo |
| `SII_RESOLUCION_NUMERO`, `SII_RESOLUCION_FECHA` | No | Resolución SII impresa en la boleta |
| `SII_API_URL`, `SII_API_KEY` | No | Proveedor de timbraje SII opcional |
| `SMTP_USER`, `SMTP_PASS` | No | Alternativa a `EMAIL_USER`/`EMAIL_PASS` (todos los correos salen por `src/mail/mail.service.ts`) |

Generar `ACCOUNT_SECURITY_SECRET`:

```powershell
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

El puerto de NestJS está fijo en `3000`.

### 4.3 `apps/atlas-python/.env`

| Variable | ¿Obligatoria? | Qué es |
| --- | --- | --- |
| `GEMINI_API_KEY` | Sí | Clave de Google AI Studio (<https://aistudio.google.com/apikey>) |
| `GEMINI_MODEL` | No | Por defecto `gemini-flash-lite-latest` |
| `NESTJS_API_URL` | No | Por defecto `http://localhost:3000` |
| `PORT` | No | Por defecto `8000` |
| `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` | No | Alternativa al JSON. Si tienes el JSON en `backend-api`, déjalas vacías |

### 4.4 `apps/web-client/.env.local`

Firebase Console → ⚙️ Configuración del proyecto → General → Tus apps → app web → objeto `firebaseConfig`.

| Variable | ¿Obligatoria? | Campo de `firebaseConfig` |
| --- | --- | --- |
| `NEXT_PUBLIC_FIREBASE_API_KEY` | Sí | `apiKey` |
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` | Sí | `authDomain` |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | Sí | `projectId` |
| `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` | Sí | `storageBucket` |
| `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | Sí | `messagingSenderId` |
| `NEXT_PUBLIC_FIREBASE_APP_ID` | Sí | `appId` |
| `NEXT_PUBLIC_API_URL` | No | Por defecto `http://localhost:3000` |
| `NEXT_PUBLIC_ATLAS_URL` | No | Por defecto `http://localhost:8000` |

> El archivo del frontend se llama `.env.local`, no `.env`. Si cambias una variable `NEXT_PUBLIC_*`,
> reinicia `pnpm run dev`.

### 4.5 Firebase: qué pedir

Lo normal es que el compañero use **el mismo proyecto Firebase** de FrameGym (comparte datos con
la app Android). Patrick debe:

1. Agregarlo como miembro del proyecto en Firebase Console (Usuarios y permisos), o bien
2. Pasarle por un canal privado el JSON de cuenta de servicio y los valores de `firebaseConfig`.

En Authentication → Configuración → Dominios autorizados debe estar `localhost`.

---

## 5. Levantar todo

Desde la raíz del repo:

```powershell
pnpm run dev
```

| Proceso | URL | Prueba rápida |
| --- | --- | --- |
| `BACKEND` (NestJS) | <http://localhost:3000> | <http://localhost:3000/sucursales> |
| `ATLAS-PY` (FastAPI) | <http://localhost:8000> | <http://localhost:8000/health> |
| `FRONTEND` (Next.js) | <http://localhost:3001> | Landing y `/login` |

`Ctrl + C` detiene los tres. También se pueden levantar por separado con `pnpm run dev:backend`,
`pnpm run dev:atlas` y `pnpm run dev:frontend`.

---

## 6. Errores frecuentes

| Error | Causa | Solución |
| --- | --- | --- |
| `No module named 'pydantic_core._pydantic_core'` | `.venv` copiado de otra carpeta, o creado con Python que no es 3.11 de 64 bits | Borrar `apps\atlas-python\.venv` y repetir el paso 3 |
| `.venv\Scripts\python.exe no se reconoce` | No se creó el `.venv` | Paso 3 |
| `ENOENT ... firebase-service-account.json` | Falta la llave en `apps/backend-api/` o tiene otro nombre | Paso 4.1 (nombre exacto) |
| `Firebase: Error (auth/invalid-api-key)` en el navegador | `.env.local` vacío, mal nombrado o en otra carpeta | Paso 4.4 y reiniciar |
| `EADDRINUSE :3000 / :3001 / :8000` | Quedó un proceso anterior corriendo | `Get-NetTCPConnection -LocalPort 3000 \| Select OwningProcess` y `Stop-Process -Id <PID>` |
| `pnpm.ps1 cannot be loaded` | Política de ejecución de PowerShell | `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` |
| `Invalid login` al enviar correos | `EMAIL_PASS` es la contraseña normal | Usar contraseña de aplicación de Gmail (requiere verificación en dos pasos) |
| Atlas responde sin IA | Falta `GEMINI_API_KEY` en `apps/atlas-python/.env` | Paso 4.3 |
| Atlas y Atenea hablan con la misma voz (la del navegador) y la consola `ATLAS-PY` muestra `[Atlas TTS] ... 403, message='Invalid response status'` | `edge-tts` desactualizado: Microsoft rechaza versiones antiguas | En `apps\atlas-python`: `./.venv/Scripts/python.exe -m pip install -r requirements.txt` y reiniciar `pnpm run dev`. Si vuelve a pasar en el futuro: `./.venv/Scripts/python.exe -m pip install -U edge-tts` |
| `El término './.venv/Scripts/python.exe' no se reconoce` | Comando ejecutado en otra carpeta, o la ruta mal escrita (`..venv`, `-..venv`) | Ejecutarlo dentro de `apps\atlas-python`, copiando y pegando la ruta `./.venv/Scripts/python.exe` |

## Correos

Todos los correos del backend salen por `apps/backend-api/src/mail/mail.service.ts` y usan las
plantillas de `src/mail/mail-templates.ts`. Para ver cómo se ven sin enviar nada:

```powershell
cd apps\backend-api
pnpm mail:preview
```

Se crea la carpeta `mail-previews/` con un HTML por plantilla.
