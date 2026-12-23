/**
 * backend/src/taxonomies/schemas/category.schema.ts
 * Colección categories (BC-03, ADR-005, LIT-26): name, slug único parcial
 * (CV-P11, OQ-9b776452), description, isActive (soft delete ADR-005/TERM-08).
 * El índice único parcial {slug} con partialFilterExpression {isActive: true}
 * permite reutilizar el slug de una taxonomía desactivada (OQ-9b776452).
 */
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

@Schema({ collection: 'categories', timestamps: true })
export class Category {
  _id?: string;

  @Prop({ required: true, trim: true })
  name!: string;

  @Prop({ required: true, lowercase: true, trim: true })
  slug!: string;

  @Prop({ default: '' })
  description?: string;

  /** Soft delete universal (ADR-005, TERM-08). */
  @Prop({ default: true, index: true })
  isActive?: boolean;
}

export type CategoryDocument = HydratedDocument<Category>;
export const CategorySchema = SchemaFactory.createForClass(Category);

// Índice único parcial (CV-P11, OQ-9b776452): slug único solo entre activas
CategorySchema.index(
  { slug: 1 },
  {
    unique: true,
    partialFilterExpression: { isActive: true },
  },
);
