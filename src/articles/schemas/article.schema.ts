/**
 * backend/src/articles/schemas/article.schema.ts
 * Colección articles (BC-02, ADR-005, CV-13): title, slug único parcial
 * ({slug, isActive:true} — OQ-9b776452), excerpt, content, coverImageUrl,
 * author (ref Account), category (ref Category), tags (ref Tag[]), status
 * enum Draft/Published/Archived (LIT-03, CV-02), isActive (soft delete
 * ADR-005), featuredPosition 1/2/3/null (LIT-21, CV-03), likes, publishedAt,
 * createdAt/updatedAt (LIT-23).
 */
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

@Schema({ collection: 'articles', timestamps: true })
export class Article {
  _id?: string;

  @Prop({ required: true, trim: true })
  title!: string;

  @Prop({ required: true, lowercase: true, trim: true })
  slug!: string;

  @Prop({ required: true, trim: true })
  excerpt!: string;

  /** Contenido HTML del editor enriquecido; siempre sanitizado antes de persistir (CV-08, KPI-01). */
  @Prop({ required: true })
  content!: string;

  @Prop()
  coverImageUrl?: string;

  /** Autor del artículo (ref Account, CV-15). */
  @Prop({ required: true, type: String })
  author!: string;

  @Prop({ type: String })
  category?: string;

  @Prop({ type: [String], default: [] })
  tags?: string[];

  /** Estado del artículo (LIT-03, CV-02): transiciones libres según permisos (FR-06). */
  @Prop({ required: true, enum: ['Draft', 'Published', 'Archived'], default: 'Draft' })
  status!: 'Draft' | 'Published' | 'Archived';

  /** Soft delete universal (ADR-005). */
  @Prop({ default: true, index: true })
  isActive?: boolean;

  /** Posición destacada 1/2/3 o null (LIT-21, CV-03, CV-17). */
  @Prop({ type: Number, default: null })
  featuredPosition?: number | null;

  @Prop({ type: [String], default: [] })
  likes?: string[];

  @Prop()
  publishedAt?: Date;

  createdAt?: Date;
  updatedAt?: Date;
}

export type ArticleDocument = HydratedDocument<Article>;
export const ArticleSchema = SchemaFactory.createForClass(Article);

// Índice único parcial (OQ-9b776452): slug único solo entre artículos activos
ArticleSchema.index(
  { slug: 1 },
  {
    unique: true,
    partialFilterExpression: { isActive: true },
  },
);
