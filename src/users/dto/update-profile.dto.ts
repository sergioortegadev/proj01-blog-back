/**
 * backend/src/users/dto/update-profile.dto.ts
 * DTO de edición de perfil propio (US-01-05-BE, LIT-22, CV-P13):
 * firstName, lastName, bio, avatarUrl. Validación estricta class-validator
 * (CV-08).
 */
import {
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class UpdateProfileDto {
  @IsString()
  @IsNotEmpty({ message: 'El nombre es obligatorio' })
  @MaxLength(100, { message: 'El nombre no puede exceder 100 caracteres' })
  firstName!: string;

  @IsString()
  @IsNotEmpty({ message: 'El apellido es obligatorio' })
  @MaxLength(100, { message: 'El apellido no puede exceder 100 caracteres' })
  lastName!: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000, {
    message: 'La descripción no puede exceder 1000 caracteres',
  })
  bio?: string;

  @IsOptional()
  @IsString()
  avatarUrl?: string;
}
