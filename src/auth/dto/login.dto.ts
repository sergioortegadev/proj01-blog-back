/**
 * backend/src/auth/dto/login.dto.ts
 * DTO de login (CV-12): email + password, validación estricta class-validator
 * (CV-08). El ValidationPipe global rechaza con 400 cualquier payload inválido.
 */
import { IsEmail, IsNotEmpty, IsString } from 'class-validator';

export class LoginDto {
  @IsEmail({}, { message: 'El email debe tener un formato válido' })
  email!: string;

  @IsString()
  @IsNotEmpty({ message: 'La contraseña es obligatoria' })
  password!: string;
}
