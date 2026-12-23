/**
 * backend/src/comments/schemas/like.schema.ts
 * Colección intermedia likes (BC-04, ADR-005, CV-03): user (ref Account),
 * article (ref Article), createdAt. Índice único {user, article} (CV-03,
 * ASM-04/OQ-2367b845) — garantía de 1 like por usuario (INV-01); E11000 →
 * 409 (RSK-05-01). likeCount NUNCA se persiste en Article (CV-04,
 * OQ-b24f21e4): se deriva por countDocuments en la respuesta.
 */
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

@Schema({ collection: 'likes', timestamps: true })
export class Like {
  _id?: string;

  /** Usuario que da el like (ref Account, CV-15). */
  @Prop({ required: true, type: String })
  user!: string;

  /** Artículo liked (ref Article, CV-02: solo sobre Published — INV-02). */
  @Prop({ required: true, type: String })
  article!: string;

  createdAt?: Date;
  updatedAt?: Date;
}

export type LikeDocument = HydratedDocument<Like>;
export const LikeSchema = SchemaFactory.createForClass(Like);

// Índice único {user, article} (CV-03, INV-01): garantía de 1 like por usuario
LikeSchema.index({ user: 1, article: 1 }, { unique: true });
