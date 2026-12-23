/**
 * backend/src/notifications/notifications.service.ts
 * NotificationsService (BC-04, US-05-04-BE, FR-15): handler in-process del
 * evento CommentCreated (CV-05, ADR-004) que genera notificaciones para el
 * autor del artículo y las cuentas Editor/Admin activas, excluyendo al autor
 * del comentario (sin auto-notificación — OQ-55fc2ccb, INV-08), más los
 * métodos de consulta del destinatario: contador de no leídas y marcar
 * leídas individual/masiva (CV-10, OQ-738fc512). El handler NUNCA lanza
 * (US-05-04-AC-04, RSK-S6-01): fallo de BD → logger.error sin payload
 * (CV-16) y return sin propagar. Queries SIEMPRE filtradas por recipient
 * (SEC-02). Errores RFC 7807 en español (CV-06). Patrón:
 * backend/src/comments/comments.service.ts.
 */
import {
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { OnEvent } from '@nestjs/event-emitter';
import { Logger } from 'nestjs-pino';
import { Model } from 'mongoose';

import { Article, type ArticleDocument } from '../articles/schemas/article.schema';
import { Account } from '../users/schemas/account.schema';
import { Notification, type NotificationDocument } from './schemas/notification.schema';
import { COMMENT_CREATED_EVENT } from '../comments/comments.service';

/** Valor de Notification.type para notificaciones de CommentCreated (CV-04, OQ-4b4962c6). */
const NOTIFICATION_TYPE_COMMENT = 'comment' as const;

/** Plantilla de mensaje (CV-13, FR-15-AC-01). */
const NOTIFICATION_MESSAGE_TEMPLATE = 'Nuevo comentario en "{articleTitle}"';

/** Mensaje de error genérico en español (CV-06). */
const GENERIC_ERROR = 'Ha ocurrido un error interno. Inténtelo de nuevo más tarde.';

@Injectable()
export class NotificationsService {
  constructor(
    @InjectModel(Notification.name)
    private readonly notificationModel: Model<NotificationDocument>,
    @InjectModel(Article.name)
    private readonly articleModel: Model<ArticleDocument>,
    @InjectModel(Account.name)
    private readonly accountModel: Model<Account>,
    private readonly logger: Logger,
  ) {}

  /**
   * Handler del evento CommentCreated (CV-05): resuelve el artículo, calcula
   * destinatarios (autor del artículo + Editor/Admin activos, excluyendo al
   * autor del comentario, deduplicados — OQ-55fc2ccb) y crea una Notification
   * por destinatario con message CV-13. Idempotente y NO bloqueante: todo el
   * cuerpo en try/catch, cualquier fallo → logger.error sin payload (CV-16)
   * y return sin propagar (US-05-04-AC-04, RSK-S6-01). Agnóstico al
   * parentComment: no notifica al autor del comentario respondido
   * (OQ-64457448).
   */
  @OnEvent(COMMENT_CREATED_EVENT, { async: true, promisify: false })
  async handleCommentCreated(payload: {
    commentId: string;
    articleId: string;
    authorId: string;
  }): Promise<void> {
    try {
      // (a) Resolver artículo: author + title (colección articles vía
      // forFeature, sin importar ArticlesModule — CV-19b)
      const article = await this.articleModel
        .findOne({ _id: payload.articleId, isActive: true })
        .exec();
      if (!article) {
        // Artículo inexistente/eliminado → registrar y retornar sin lanzar
        this.logger.error(
          'Notificación omitida: artículo no encontrado al procesar CommentCreated',
        );
        return;
      }

      // (b) Destinatarios: cuentas Editor/Admin activas (colección accounts)
      const editorAdminIds = await this.accountModel
        .find({ role: { $in: ['Editor', 'Admin'] }, status: 'Active', isActive: true })
        .select('_id')
        .exec();

      // (c)+(d) Excluir al autor del comentario (sin auto-notificación,
      // OQ-55fc2ccb) y deduplicar recipients (PRISK-02)
      const recipientIds = new Set<string>();
      recipientIds.add(String(article.author));
      for (const account of editorAdminIds) {
        recipientIds.add(String(account._id));
      }
      recipientIds.delete(payload.authorId);

      // (e) Una Notification por destinatario con message CV-13
      const message = NOTIFICATION_MESSAGE_TEMPLATE.replace(
        '{articleTitle}',
        article.title,
      );
      await this.notificationModel.insertMany(
        Array.from(recipientIds).map((recipientId) => ({
          recipient: recipientId,
          type: NOTIFICATION_TYPE_COMMENT,
          referenceId: payload.commentId,
          message,
          isRead: false,
        })),
      );
    } catch {
      // Fallo de BD u otro error → registrado sin contenido de payload
      // (CV-16) y sin propagar: el comentario ya está persistido
      // (US-05-04-AC-04, RSK-S6-01)
      this.logger.error(
        'Fallo al procesar CommentCreated para notificaciones (sin bloquear la creación del comentario)',
      );
    }
  }

  /**
   * Contador de notificaciones no leídas del destinatario (US-05-04-AC-02,
   * CV-10). Filtro SIEMPRE por recipient = request.user.id (SEC-02).
   */
  async getUnreadCount(recipient: string): Promise<{ unreadCount: number }> {
    try {
      const unreadCount = await this.notificationModel
        .countDocuments({ recipient, isRead: false })
        .exec();
      return { unreadCount };
    } catch {
      // BD no responde (lazyConnection) → 500 genérico en español (CV-06)
      throw new InternalServerErrorException(GENERIC_ERROR);
    }
  }

  /**
   * Marca una notificación como leída (US-05-04-AC-02, OQ-738fc512). El
   * filtro incluye recipient (SEC-02): notificación ajena → 404.
   */
  async markAsRead(
    recipient: string,
    notificationId: string,
  ): Promise<{ marked: true }> {
    try {
      const result = await this.notificationModel
        .updateOne(
          { _id: notificationId, recipient },
          { isRead: true },
        )
        .exec();
      if (result.matchedCount === 0) {
        throw new NotFoundException('Notificación no encontrada');
      }
      return { marked: true };
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw error;
      }
      throw new InternalServerErrorException(GENERIC_ERROR);
    }
  }

  /**
   * Marca todas las notificaciones no leídas del destinatario como leídas
   * (US-05-04-AC-02, OQ-738fc512). Filtro SIEMPRE por recipient (SEC-02).
   */
  async markAllAsRead(recipient: string): Promise<{ markedCount: number }> {
    try {
      const result = await this.notificationModel
        .updateMany({ recipient, isRead: false }, { isRead: true })
        .exec();
      return { markedCount: result.modifiedCount };
    } catch {
      throw new InternalServerErrorException(GENERIC_ERROR);
    }
  }
}
