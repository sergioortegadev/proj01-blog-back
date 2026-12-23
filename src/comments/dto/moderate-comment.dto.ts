/**
 * backend/src/comments/dto/moderate-comment.dto.ts
 * ReplyAsModeratorDto (US-04-04-BE, CV-11): body de
 * POST /api/v1/moderation/comments/:commentId/reply. class-validator estricto
 * (ValidationPipe global whitelist + forbidNonWhitelisted). Longitud máxima
 * razonable documentada en el propio DTO (OQ-21645ea2 — fallback determinista
 * mientras LIT-24 no precise un máximo).
 */
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

/**
 * Longitud máxima de content: 5000 chars (consistente con CreateCommentDto;
 * ajustable al confirmar LIT-24 — OQ-21645ea2).
 */
const CONTENT_MAX_LENGTH = 5000;

export class ReplyAsModeratorDto {
  /** Artículo al que pertenece el comentario padre (validado contra parent.article — INV-06). */
  @IsNotEmpty({ message: 'El articleId no puede estar vacío' })
  @IsString({ message: 'El articleId debe ser una cadena de texto' })
  articleId!: string;

  /** Contenido de la respuesta; se sanitiza con sanitizeArticleContent antes de persistir (SEC-06). */
  @IsNotEmpty({ message: 'El contenido del comentario no puede estar vacío' })
  @IsString({ message: 'El contenido debe ser una cadena de texto' })
  @MaxLength(CONTENT_MAX_LENGTH, {
    message: `El contenido no puede exceder ${CONTENT_MAX_LENGTH} caracteres`,
  })
  content!: string;
}
