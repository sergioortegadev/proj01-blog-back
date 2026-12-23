/**
 * backend/src/users/dto/register.dto.ts
 * DTO de registro (CV-11): email, password con política LIT-04/05 (CV-10:
 * min 8 chars + al menos un símbolo de ! @ # - _ á é í ó ú ñ Ñ ? ¿),
 * firstName, lastName. Validación estricta class-validator (CV-08).
 */
import {
  IsEmail,
  IsString,
  Matches,
  MinLength,
  IsNotEmpty,
} from 'class-validator';

export class RegisterDto {
  @IsEmail({}, { message: 'El email debe tener un formato válido' })
  email!: string;

  @IsString()
  @IsNotEmpty({ message: 'La contraseña es obligatoria' })
  @MinLength(8, { message: 'La contraseña debe tener al menos 8 caracteres' })
  @Matches(/[!@#\-_áéíóúñÑ?¿]/, {
    message:
      'La contraseña debe contener al menos un símbolo permitido (! @ # - _ á é í ó ú ñ Ñ ? ¿)',
  })
  password!: string;

  @IsString()
  @IsNotEmpty({ message: 'El nombre es obligatorio' })
  firstName!: string;

  @IsString()
  @IsNotEmpty({ message: 'El apellido es obligatorio' })
  lastName!: string;
}
