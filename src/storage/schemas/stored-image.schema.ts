/**
 * backend/src/storage/schemas/stored-image.schema.ts
 * Colección images (ADR-005, SVC-06-BE): registro de cada imagen almacenada.
 * El registro se crea solo tras el éxito de la escritura (SEC-D06,
 * US-07-01-AC-04); soft delete universal isActive (ADR-005).
 */
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

@Schema({ collection: 'images', timestamps: true })
export class StoredImage {
  _id?: string;

  /** Ruta pública servida: /images/YYYY/MM/DD/<uuid>.<ext> (LIT-10, CV-P03). */
  @Prop({ required: true, index: true })
  url!: string;

  @Prop({ required: true })
  mimetype!: string;

  @Prop({ required: true })
  size!: number;

  /** accountId del usuario que subió la imagen (CV-P02). */
  @Prop({ required: true, index: true })
  uploadedBy!: string;

  /** Soft delete universal (ADR-005, TERM-08). */
  @Prop({ default: true, index: true })
  isActive?: boolean;
}

export type StoredImageDocument = HydratedDocument<StoredImage>;
export const StoredImageSchema = SchemaFactory.createForClass(StoredImage);
