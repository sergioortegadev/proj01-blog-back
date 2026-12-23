/**
 * backend/src/taxonomies/dto/create-taxonomy.dto.ts
 * DTO de creación de taxonomía (CV-P10, LIT-26): name requerido, slug con
 * formato kebab-case, description opcional. Validación estricta
 * class-validator (CV-08).
 */
import {
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';

export class CreateTaxonomyDto {
  @IsString()
  @IsNotEmpty({ message: 'El nombre es obligatorio' })
  @MaxLength(100, { message: 'El nombre no puede exceder 100 caracteres' })
  name!: string;

  @IsString()
  @IsNotEmpty({ message: 'El slug es obligatorio' })
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, {
    message:
      'El slug solo puede contener letras minúsculas, números y guiones (formato: mi-taxonomia)',
  })
  slug!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500, {
    message: 'La descripción no puede exceder 500 caracteres',
  })
  description?: string;
}
