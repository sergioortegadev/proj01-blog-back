/**
 * backend/src/comments/schemas/comment.schema.ts
 * Colección comments (BC-04, US-05-03-BE, LIT-24): article (ref Article),
 * author (ref Account), content (HTML sanitizado — CV-12, ADR-008),
 * parentComment (ref Comment, nullable — hilos INV-06), isActive (soft
 * delete INV-07 — la moderación US-04-04-BE lo pondrá a false preservando
 * el hilo), createdAt/updatedAt. Publicación inmediata sin aprobación
 * previa (FR-13-AC-01, INV-05).
 */
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

@Schema({ collection: 'comments', timestamps: true })
export class Comment {
  _id?: string;

  /** Artículo comentado (ref Article; solo Published — INV-02). */
  @Prop({ required: true, type: String, index: true })
  article!: string;

  /** Autor del comentario (ref Account, CV-15). */
  @Prop({ required: true, type: String })
  author!: string;

  /** Contenido sanitizado con sanitizeArticleContent antes de persistir (SEC-03, CV-12). */
  @Prop({ required: true })
  content!: string;

  /** Comentario padre (hilos, INV-06); null en comentario raíz. */
  @Prop({ type: String, default: null })
  parentComment?: string | null;

  /** Soft delete (ADR-005, INV-07): moderación futura lo pone a false. */
  @Prop({ default: true, index: true })
  isActive?: boolean;

  createdAt?: Date;
  updatedAt?: Date;
}

export type CommentDocument = HydratedDocument<Comment>;
export const CommentSchema = SchemaFactory.createForClass(Comment);

// Índices de consulta (NFR-05 SVC-04: queries por articleId indexadas)
CommentSchema.index({ article: 1, isActive: 1, createdAt: 1 });
