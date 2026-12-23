/**
 * backend/src/notifications/schemas/notification.schema.ts
 * Colección notifications (BC-04, US-05-04-BE, LIT-25): recipient (ref
 * Account), type ('comment' — CV-04, OQ-4b4962c6), referenceId (commentId),
 * message (español, CV-13), isRead (default false). Índice {recipient: 1,
 * isRead: 1} (NFR-05 SVC-04, derived-default). Patrón:
 * backend/src/comments/schemas/comment.schema.ts.
 */
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

@Schema({ collection: 'notifications', timestamps: true })
export class Notification {
  _id?: string;

  /** Destinatario (ref Account, CV-15): solo el propio usuario consulta (SEC-02). */
  @Prop({ required: true, type: String, index: true })
  recipient!: string;

  /** Tipo de notificación (LIT-25): 'comment' para CommentCreated (CV-04, OQ-4b4962c6). */
  @Prop({ required: true, enum: ['comment'] })
  type!: 'comment';

  /** Referencia al comentario que originó la notificación (commentId). */
  @Prop({ required: true, type: String })
  referenceId!: string;

  /** Mensaje descriptivo en español (CV-13): 'Nuevo comentario en "{articleTitle}"'. */
  @Prop({ required: true })
  message!: string;

  /** Leída (FR-15-AC-02): false al crear; marcar leídas individual/masiva (OQ-738fc512). */
  @Prop({ default: false, index: true })
  isRead?: boolean;

  createdAt?: Date;
  updatedAt?: Date;
}

export type NotificationDocument = HydratedDocument<Notification>;
export const NotificationSchema = SchemaFactory.createForClass(Notification);

// Índice de consulta (NFR-05 SVC-04: contador de no leídas por recipient)
NotificationSchema.index({ recipient: 1, isRead: 1 });
