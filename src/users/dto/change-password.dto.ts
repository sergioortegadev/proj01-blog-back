/**
 * backend/src/users/dto/change-password.dto.ts
 * DTO de cambio de contraseña (US-01-05-BE, CV-P17, OQ-3fc8b66c): exige la
 * contraseña actual. La política completa FR-02 (CV-P14: min 8 + símbolo
 * permitido) se valida en UsersService reutilizando validatePasswordPolicy
 * (CV-P14, no duplicar).
 */
import { IsNotEmpty, IsString, MinLength } from 'class-validator';

export class ChangePasswordDto {
  @IsString()
  @IsNotEmpty({ message: 'La contraseña actual es obligatoria' })
  currentPassword!: string;

  @IsString()
  @IsNotEmpty({ message: 'La nueva contraseña es obligatoria' })
  @MinLength(8, {
    message: 'La contraseña debe tener al menos 8 caracteres',
  })
  newPassword!: string;
}
