// En: apps/backend-api/src/auth/dto/create-auth.dto.ts

import { IsString, IsEmail, MinLength, IsNotEmpty, IsNumber, IsOptional } from 'class-validator';

export class CreateAuthDto {
  @IsEmail({}, { message: 'El correo electrónico debe ser válido.' })
  @IsNotEmpty({ message: 'El correo electrónico es requerido.' })
  email: string;

  @IsString()
  @MinLength(6, { message: 'La contraseña debe tener al menos 6 caracteres.' })
  @IsNotEmpty({ message: 'La contraseña es requerida.' })
  password: string;

  @IsString()
  @IsNotEmpty({ message: 'El nombre es requerido.' })
  nombre: string;

  @IsString()
  @IsNotEmpty({ message: 'El apellido es requerido.' })
  apellido: string;

  @IsString()
  @IsNotEmpty({ message: 'El RUT es requerido.' })
  rut: string;

  @IsNumber({}, { message: 'form-per debe ser un número.' })
  @IsOptional()
  'form-per'?: number; // Campo añadido
}
