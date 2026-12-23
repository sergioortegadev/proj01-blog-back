/**
 * backend/src/comments/schemas/favorite.schema.ts
 * Colección intermedia favorites (BC-04, US-05-02-BE, ADR-005): user (ref
 * Account), article (ref Article), createdAt. Índice único {user, article}
 * (CV-03) — 1 favorito por usuario/artículo; E11000 → 409. Patrón:
 * backend/src/comments/schemas/like.schema.ts.
 */
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

@Schema({ collection: 'favorites', timestamps: true })
export class Favorite {
  _id?: string;

  /** Usuario que guarda el favorito (ref Account, CV-15). */
  @Prop({ required: true, type: String })
  user!: string;

  /** Artículo favorito (ref Article; solo Published visible en listado — INV-03). */
  @Prop({ required: true, type: String })
  article!: string;

  createdAt?: Date;
  updatedAt?: Date;
}

export type FavoriteDocument = HydratedDocument<Favorite>;
export const FavoriteSchema = SchemaFactory.createForClass(Favorite);

// Índice único {user, article} (CV-03): 1 favorito por usuario/artículo
FavoriteSchema.index({ user: 1, article: 1 }, { unique: true });
