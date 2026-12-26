// URL base del backend NestJS. En producción se define con NEXT_PUBLIC_API_URL
// (ej. https://api.framegym.cl); en local cae a http://localhost:3000.
export const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000'
).replace(/\/$/, '');
