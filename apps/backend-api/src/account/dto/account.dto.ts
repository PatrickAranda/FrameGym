import {
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

const NAME_RE = /^[A-Za-zÀ-ÖØ-öø-ÿÑñ' -]+$/;

export class VerifyPasswordDto {
  @IsString()
  @IsNotEmpty({ message: 'Ingresa tu contraseña.' })
  @MaxLength(128)
  password: string;
}

export class VerifyCodeDto {
  @IsString()
  @Matches(/^\d{6}$/, { message: 'El código debe tener 6 dígitos.' })
  code: string;
}

export class VerifyEmailLinkDto {
  @IsString()
  @Matches(/^[A-Za-z0-9_-]{1,128}$/, { message: 'El enlace no es válido.' })
  uid: string;

  @IsString()
  @Matches(/^[A-Za-z0-9_-]{20,128}$/, { message: 'El enlace no es válido.' })
  token: string;
}

export class UpdateProfileDto {
  @IsOptional()
  @IsString()
  @MinLength(2, { message: 'El nombre es muy corto.' })
  @MaxLength(50)
  @Matches(NAME_RE, { message: 'El nombre solo puede contener letras.' })
  nombre?: string;

  @IsOptional()
  @IsString()
  @MinLength(2, { message: 'El apellido es muy corto.' })
  @MaxLength(50)
  @Matches(NAME_RE, { message: 'El apellido solo puede contener letras.' })
  apellido?: string;

  @IsOptional()
  @IsString()
  @MaxLength(14)
  rut?: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Fecha de nacimiento inválida.' })
  fechaNacimiento?: string;
}

export class StartEmailChangeDto {
  @IsEmail({}, { message: 'Ingresa un correo válido.' })
  @MaxLength(254)
  newEmail: string;
}

export class ChangePasswordDto {
  @IsString()
  @MinLength(8, { message: 'La contraseña debe tener al menos 8 caracteres.' })
  @MaxLength(128)
  @Matches(/[a-z]/, { message: 'La contraseña debe incluir una minúscula.' })
  @Matches(/[A-Z]/, { message: 'La contraseña debe incluir una mayúscula.' })
  @Matches(/\d/, { message: 'La contraseña debe incluir un número.' })
  newPassword: string;
}

export class DeleteAccountDto {
  @IsIn(['ELIMINAR'], { message: 'Escribe ELIMINAR para confirmar.' })
  confirmText: string;
}
