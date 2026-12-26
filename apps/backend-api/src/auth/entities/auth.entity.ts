// En: apps/backend-api/src/auth/entities/auth.entity.ts

export class Auth {
  uid: string;
  email: string;
  nombre: string;
  apellido: string;
  rut: string;
  fechaRegistro: Date;
  'form-per': number; // Campo añadido para definir la estructura
}
