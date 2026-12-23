/**
 * backend/src/comments/dto/create-comment.dto.ts
 * DTO de creación de comentario (US-05-03-BE, ADR-006): content no vacío
 * (IsString + IsNotEmpty + longitud máxima 5000 — IG-01/OQ-21645ea2: LIT-24
 * no define el límite exacto; 500 chars es un límite razonable documentado
 * aquí, ajustable al confirmar LIT-24), parentComment opcional ObjectId
 * válido. class-validator estricto con whitelist + forbidNonWhitelisted
 * global (SEC-04). Patrón: backend/src/articles/dto/create-article.dto.ts.
 */
import { IsMongoId, IsNotEmpty, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

/** Límite razonable documentado (IG-01, OQ-21645ea2): ajustable al confirmar LIT-24. */
export const COMMENT_CONTENT_MAX_LENGTH = 5000;

export class CreateCommentDto {
  /** Artículo comentado (ObjectId válido). */
  @IsNotEmpty({ message: 'El campo articleId no puede estar vacío' })
  @IsMongoId({ message: 'articleId debe ser un ObjectId válido' })
  articleId!: string;

  /** Contenido del comentario; se sanitiza con sanitizeArticleContent (SEC-03, CV-12). */
  @IsString({ message: 'content debe ser texto' })
  @IsNotEmpty({ message: 'El contenido del comentario no puede estar vacío' })
  @MaxLength(COMMENT_CONTENT_MAX_LENGTH, {
    message: `El contenido del comentario no puede exceder ${COMMENT_CONTENT_MAX_LENGTH} caracteres`,
  })
  content!: string;

  /** Comentario padre (hilos, INV-06); opcional. */
  @IsOptional()
  @IsMongoId({ message: 'parentComment debe ser un ObjectId válido' })
  parentComment?: string;
}
