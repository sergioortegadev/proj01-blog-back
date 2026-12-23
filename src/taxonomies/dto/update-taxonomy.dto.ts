/**
 * backend/src/taxonomies/dto/update-taxonomy.dto.ts
 * DTO de actualización de taxonomía: todos los campos opcionales
 * (equivalente a PartialType(CreateTaxonomyDto) sin dependencia adicional;
 * @nestjs/mapped-types no está instalada y las dependencias diferidas no se
 * añaden sin necesidad — convención AGENTS.md).
 */
import {
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';

export class UpdateTaxonomyDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: 'El nombre es obligatorio' })
  @MaxLength(100, { message: 'El nombre no puede exceder 100 caracteres' })
  name?: string;

  @IsOptional()
  @IsString()
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, {
    message:
      'El slug solo puede contener letras minúsculas, números y guiones (formato: mi-taxonomia)',
  })
  slug?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500, {
    message: 'La descripción no puede exceder 500 caracteres',
  })
  description?: string;
}
