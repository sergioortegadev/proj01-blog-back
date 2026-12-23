/**
 * backend/src/taxonomies/schemas/tag.schema.ts
 * Colección tags (BC-03, LIT-26): mismas props que categories.
 * Índice único parcial {slug} con partialFilterExpression {isActive: true}
 * (CV-P11, OQ-9b776452).
 */
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

@Schema({ collection: 'tags', timestamps: true })
export class Tag {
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

export type TagDocument = HydratedDocument<Tag>;
export const TagSchema = SchemaFactory.createForClass(Tag);

// Índice único parcial (CV-P11, OQ-9b776452)
TagSchema.index(
  { slug: 1 },
  {
    unique: true,
    partialFilterExpression: { isActive: true },
  },
);
