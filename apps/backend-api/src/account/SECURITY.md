# Mi Cuenta: diseño de seguridad

Todo cambio sensible pasa por el backend (`/account/*`). El cliente nunca escribe
estos datos directo en Firestore ni guarda secretos.

## Flujo

1. **Sesión**: `AccountAuthGuard` valida el ID token de Firebase con `checkRevoked=true`.
   Al cambiar contraseña o correo se revocan los refresh tokens: todas las sesiones se cierran.
2. **Re-verificación (step-up)**: antes de editar datos, cambiar correo/contraseña o borrar la cuenta,
   el socio confirma su identidad con:
   - su **contraseña**, verificada en el servidor contra Firebase Identity Toolkit, o
   - un **código de 6 dígitos** enviado a su correo registrado.
     El servidor entrega un permiso aleatorio de 256 bits, **válido 5 min y de un solo uso**,
     que se envía en la cabecera `X-Reauth-Token`. Solo se guarda su HMAC.
3. **Cambio de correo**: además del step-up, se confirma la propiedad del correo nuevo con un código
   enviado a esa dirección. Se avisa al correo antiguo.

## Controles

| Control                    | Valor                                                                                                             |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Código                     | 6 dígitos con `crypto.randomInt`, guardado como HMAC-SHA256 (`ACCOUNT_SECURITY_SECRET`), ligado a uid y propósito |
| Expiración del código      | 10 min                                                                                                            |
| Intentos por código        | 5, luego se invalida y se bloquea la verificación 15 min                                                          |
| Envío de códigos           | 1 cada 60 s, máximo 5 por hora                                                                                    |
| Fallos de contraseña       | 5 en 15 min bloquean la verificación 15 min                                                                       |
| Comparaciones              | `timingSafeEqual`                                                                                                 |
| Foto de perfil             | JPG/PNG/WEBP, máx. 5 MB, se revisa la firma real del archivo                                                      |
| Respuesta de `/account/me` | lista cerrada de campos (nunca tarjeta guardada ni datos internos)                                                |
| Auditoría                  | `account_audit`: acción, éxito, IP, user-agent, fecha. Nunca contraseñas, códigos ni tokens                       |
| Avisos                     | correo al socio tras cambio de datos, correo, contraseña o borrado                                                |

## Borrado de cuenta (soft delete)

- Se elimina el usuario de Firebase Authentication (no puede volver a iniciar sesión).
- `users/{uid}` se conserva con `accountStatus: 'deleted'` para respaldar boletas, pedidos y pagos.
- Se quitan `email`, `rut`, `photoUrl` y `savedCard`; la membresía queda `SIN PLAN ACTIVO`.
- RUT y correo se guardan en `deletedRut` / `deletedEmail` (auditoría) y quedan libres para un nuevo registro.
- Se borra `account_security/{uid}`.

## Reglas de Firestore

Mi Cuenta **no requiere cambiar las reglas actuales** del proyecto:

- `account_security` y `account_audit` caen en la regla comodín (solo `isAdmin()`), así que
  ningún socio puede leerlas ni escribirlas. El backend usa el Admin SDK y no depende de reglas.
- `users/{userId}` ya solo se puede leer siendo dueño, staff o admin. Por eso el Navbar y
  Comunidad usan `GET /community/directory` para mostrar a otros atletas.
