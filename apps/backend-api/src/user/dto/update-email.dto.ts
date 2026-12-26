import { IsEmail, IsNotEmpty } from 'class-validator';

export class UpdateEmailDto {
  @IsEmail({}, { message: 'El nuevo correo electrónico debe ser válido.' })
  @IsNotEmpty({ message: 'El nuevo correo electrónico es requerido.' })
  newEmail: string;
}
