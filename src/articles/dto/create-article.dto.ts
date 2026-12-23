/**
 * backend/src/articles/dto/create-article.dto.ts
 * DTO de creación de artículo (US-03-01-BE, CV-02, CV-10): title/excerpt/
 * content requeridos; coverImageUrl/category/tags/slug/status opcionales.
 * Validación estricta class-validator (SEC-04, CV-18).
 */
import {
  IsIn,
  IsMongoId,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class CreateArticleDto {
  @IsString()
  @IsNotEmpty({ message: 'El título es obligatorio' })
  @MaxLength(200, { message: 'El título no puede exceder 200 caracteres' })
  title!: string;

  @IsString()
  @IsNotEmpty({ message: 'El resumen es obligatorio' })
  @MaxLength(300, { message: 'El resumen no puede exceder 300 caracteres' })
  excerpt!: string;

  @IsString()
  @IsNotEmpty({ message: 'El contenido es obligatorio' })
  content!: string;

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
