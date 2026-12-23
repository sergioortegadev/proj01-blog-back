/**
 * backend/src/articles/dto/assign-featured.dto.ts
 * DTO de asignación de destacados (US-04-03-BE, CV-03, CV-04, CV-16):
 * array de exactamente 3 pares {articleId, position 1/2/3} (OQ-d1662275).
 * La unicidad de posiciones y artículos se valida en el servicio
 * (mensajes de error en español, CV-09).
 */
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsMongoId,
  IsNumber,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

/** Par individual {articleId, position} (CV-03, CV-04). */
export class FeaturedAssignment {
  @IsMongoId({ message: 'El identificador del artículo no es válido' })
  articleId!: string;

  @IsNumber({}, { message: 'La posición debe ser numérica' })
  @IsIn([1, 2, 3], { message: 'La posición debe ser 1, 2 o 3' })
  position!: number;
}

export class AssignFeaturedDto {
  @IsArray()
  @ArrayMinSize(3, { message: 'Debe asignar exactamente 3 artículos' })
  @ArrayMaxSize(3, { message: 'Debe asignar exactamente 3 artículos' })
  @ValidateNested({ each: true })
  @Type(() => FeaturedAssignment)
  assignments!: FeaturedAssignment[];
}
