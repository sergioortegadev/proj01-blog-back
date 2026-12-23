/**
 * backend/src/articles/dto/update-article.dto.ts
 * DTO de actualización de artículo: todos los campos opcionales
 * (equivalente a PartialType(CreateArticleDto) sin dependencia adicional;
 * @nestjs/mapped-types no está instalada — convención AGENTS.md, patrón
 * update-taxonomy.dto.ts).
 */
import {
  IsIn,
  IsMongoId,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class UpdateArticleDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: 'El título es obligatorio' })
  @MaxLength(200, { message: 'El título no puede exceder 200 caracteres' })
  title?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: 'El resumen es obligatorio' })
  @MaxLength(300, { message: 'El resumen no puede exceder 300 caracteres' })
  excerpt?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: 'El contenido es obligatorio' })
  content?: string;

  @IsOptional()
  @IsString()
  coverImageUrl?: string;

  @IsOptional()
  @IsMongoId({ message: 'La categoría debe ser un identificador válido' })
  category?: string;

  @IsOptional()
  @IsMongoId({ each: true, message: 'Cada etiqueta debe ser un identificador válido' })
  tags?: string[];

  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: 'El slug no puede estar vacío' })
  slug?: string;

  @IsOptional()
  @IsIn(['Draft', 'Published', 'Archived'], {
    message: 'El estado debe ser Draft, Published o Archived',
  })
  status?: 'Draft' | 'Published' | 'Archived';
}
