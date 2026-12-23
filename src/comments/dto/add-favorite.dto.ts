/**
 * backend/src/comments/dto/add-favorite.dto.ts
 * DTO de alta de favorito (US-05-02-BE, ADR-006): articleId ObjectId válido
 * (class-validator estricto; whitelist + forbidNonWhitelisted global —
 * SEC-04). Patrón: backend/src/articles/dto/create-article.dto.ts.
 */
import { IsMongoId, IsNotEmpty } from 'class-validator';

export class AddFavoriteDto {
  /** Artículo a guardar como favorito (ObjectId válido, CV-02). */
  @IsNotEmpty({ message: 'El campo articleId no puede estar vacío' })
  @IsMongoId({ message: 'articleId debe ser un ObjectId válido' })
  articleId!: string;
}
