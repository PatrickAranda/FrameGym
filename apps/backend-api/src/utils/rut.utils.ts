// En: apps/backend-api/src/utils/rut.util.ts

/**
 * Limpia un RUT quitando puntos, guiones y convirtiendo la 'k' a mayúscula.
 * @param rut string - RUT de entrada (ej. "12.345.678-k")
 * @returns string - RUT limpio (ej. "12345678K")
 */
const cleanRut = (rut: string): string => {
  return rut.replace(/[^0-9kK]/g, '').toUpperCase();
};

/**
 * Valida un RUT chileno.
 * @param rut string - RUT (puede estar con o sin formato)
 * @returns boolean - True si es válido, False si no.
 */
export const validateRut = (rut: string): boolean => { // 👈 REVISA ESTA LÍNEA
  const rutLimpio = cleanRut(rut);
  let valor = rutLimpio.slice(0, -1);
  let dv = rutLimpio.slice(-1);

  if (valor.length < 7) {
    return false;
  }

  let T = 0;
  let M = 2;
  for (let i = valor.length - 1; i >= 0; i--) {
    T += parseInt(valor.charAt(i), 10) * M;
    M = M === 7 ? 2 : M + 1;
  }

  const V = 11 - (T % 11);
  let dvCalculado = '';

  if (V === 11) {
    dvCalculado = '0';
  } else if (V === 10) {
    dvCalculado = 'K';
  } else {
    dvCalculado = V.toString();
  }

  return dvCalculado === dv;
};

/**
 * Formatea un RUT al formato NN.NNN.NNN-D
 * @param rut string - RUT (puede estar con o sin formato)
 * @returns string - RUT formateado (ej. "12.345.678-K")
 */
export const formatRut = (rut: string): string => { // 👈 REVISA ESTA LÍNEA
  const rutLimpio = cleanRut(rut);
  const valor = rutLimpio.slice(0, -1);
  const dv = rutLimpio.slice(-1);

  let valorFormateado = '';
  // Formateamos al revés, añadiendo puntos cada 3 dígitos
  for (let i = valor.length - 1, j = 0; i >= 0; i--, j++) {
    if (j > 0 && j % 3 === 0) {
      valorFormateado = '.' + valorFormateado;
    }
    valorFormateado = valor.charAt(i) + valorFormateado;
  }

  return `${valorFormateado}-${dv}`;
};