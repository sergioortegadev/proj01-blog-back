/**
 * backend/src/notifications/notifications.service.spec.ts
 * Unit (US-05-04-BE): TC-BE-NOTIF-01..04 — destinatarios de la notificación
 * (autor del artículo + Editor/Admin activos, exclusión del comentarista,
 * dedup — OQ-55fc2ccb, INV-08), mensaje CV-13, contador, marcar leídas
 * individual/masiva (OQ-738fc512), acceso solo propio (SEC-02), handler no
 * bloqueante con modelo que rechaza (US-05-04-AC-04, RSK-S6-01).
 */
import { jest } from '@jest/globals';
import {
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';

import { NotificationsService } from './notifications.service';

function makeModel() {
  return {
    create: jest.fn<(...args: any[]) => Promise<any>>(),
    insertMany: jest.fn<(...args: any[]) => Promise<any>>(),
    find: jest.fn<(...args: any[]) => any>(),
    findOne: jest.fn<(...args: any[]) => any>(),
    countDocuments: jest.fn<(...args: any[]) => any>(),
    updateOne: jest.fn<(...args: any[]) => any>(),
    updateMany: jest.fn<(...args: any[]) => any>(),
  };
}

/** Envuelve un valor/rechazo en un "query" con .exec() (los métodos del servicio llaman .exec()). */
function queryLike(promise: Promise<any>): { exec: () => Promise<any> } {
  return { exec: () => promise };
}

const PAYLOAD = {
  commentId: 'comment-1',
  articleId: 'art-1',
  authorId: 'commenter-1',
};

const ARTICLE = {
  _id: 'art-1',
  title: 'Mi artículo',
  author: 'author-1',
  isActive: true,
};

describe('NotificationsService — handler CommentCreated (US-05-04-BE, INV-08)', () => {
  let notificationModel: ReturnType<typeof makeModel>;
  let articleModel: ReturnType<typeof makeModel>;
  let accountModel: ReturnType<typeof makeModel>;
  let logger: { error: ReturnType<typeof jest.fn> };
  let service: NotificationsService;

  beforeEach(() => {
    notificationModel = makeModel();
    articleModel = makeModel();
    accountModel = makeModel();
    logger = { error: jest.fn() };
    service = new NotificationsService(
      notificationModel as never,
      articleModel as never,
      accountModel as never,
      logger as never,
    );
  });

  it('TC-BE-NOTIF-01: notifica a autor del artículo + Editor/Admin activos, excluye al comentarista y deduplica (OQ-55fc2ccb, INV-08)', async () => {
    articleModel.findOne.mockReturnValue(
      queryLike(Promise.resolve(ARTICLE)),
    );
    accountModel.find.mockReturnValue({
      select: () => ({
        exec: () =>
          Promise.resolve([
            { _id: 'editor-1' },
            { _id: 'admin-1' },
            // El comentarista es también Editor → debe excluirse
            { _id: 'commenter-1' },
          ]),
      }),
    });
    notificationModel.insertMany.mockResolvedValue([]);

    await service.handleCommentCreated(PAYLOAD);

    const docs = notificationModel.insertMany.mock.calls[0][0] as Array<{
      recipient: string;
      type: string;
      referenceId: string;
      message: string;
      isRead: boolean;
    }>;
    const recipients = docs.map((d) => d.recipient).sort();
    // autor del artículo + editor + admin; sin commenter-1 (auto-notificación excluida)
    expect(recipients).toEqual(['admin-1', 'author-1', 'editor-1']);
    expect(docs.every((d) => d.type === 'comment')).toBe(true); // CV-04, OQ-4b4962c6
    expect(docs.every((d) => d.referenceId === 'comment-1')).toBe(true);
    expect(docs.every((d) => d.isRead === false)).toBe(true);
  });

  it('TC-BE-NOTIF-01b: mensaje CV-13 con título del artículo interpolado (FR-15-AC-01)', async () => {
    articleModel.findOne.mockReturnValue(queryLike(Promise.resolve(ARTICLE)));
    accountModel.find.mockReturnValue({
      select: () => ({ exec: () => Promise.resolve([]) }),
    });
    notificationModel.insertMany.mockResolvedValue([]);

    await service.handleCommentCreated(PAYLOAD);

    const docs = notificationModel.insertMany.mock.calls[0][0] as Array<{
      message: string;
    }>;
    expect(docs[0].message).toBe('Nuevo comentario en "Mi artículo"');
  });

  it('TC-BE-NOTIF-01c: artículo inexistente → handler registra y retorna sin notificaciones (no lanza)', async () => {
    articleModel.findOne.mockReturnValue(queryLike(Promise.resolve(null)));
    notificationModel.insertMany.mockResolvedValue([]);

    await expect(service.handleCommentCreated(PAYLOAD)).resolves.toBeUndefined();
    expect(notificationModel.insertMany).not.toHaveBeenCalled();
    expect(logger.error).toHaveBeenCalled();
  });

  it('TC-BE-NOTIF-04: BD caída (modelo rechaza) → handler NO lanza y registra el fallo sin payload (US-05-04-AC-04, RSK-S6-01, CV-16)', async () => {
    articleModel.findOne.mockReturnValue(
      queryLike(Promise.reject(new Error('ECONNREFUSED'))),
    );

    await expect(service.handleCommentCreated(PAYLOAD)).resolves.toBeUndefined();
    expect(logger.error).toHaveBeenCalledTimes(1);
    // Sin contenido de payload en el log (CV-16)
    const logged = String(logger.error.mock.calls[0][0]);
    expect(logged).not.toContain('comment-1');
    expect(logged).not.toContain('art-1');
  });
});

describe('NotificationsService — API campanita (US-05-04-AC-02, SEC-02)', () => {
  let notificationModel: ReturnType<typeof makeModel>;
  let service: NotificationsService;

  beforeEach(() => {
    notificationModel = makeModel();
    service = new NotificationsService(
      notificationModel as never,
      {} as never,
      {} as never,
      { error: jest.fn() } as never,
    );
  });

  it('TC-BE-NOTIF-02: contador de no leídas filtrado por recipient (SEC-02)', async () => {
    notificationModel.countDocuments.mockReturnValue(
      queryLike(Promise.resolve(3)),
    );

    const result = await service.getUnreadCount('user-1');

    expect(result).toEqual({ unreadCount: 3 });
    expect(notificationModel.countDocuments).toHaveBeenCalledWith({
      recipient: 'user-1',
      isRead: false,
    });
  });

  it('TC-BE-NOTIF-02b: marcar leída individual — matched 0 (ajena o inexistente) → 404 (SEC-02)', async () => {
    notificationModel.updateOne.mockReturnValue(
      queryLike(Promise.resolve({ matchedCount: 0, modifiedCount: 0 })),
    );

    await expect(service.markAsRead('user-1', 'notif-ajena')).rejects.toThrow(
      NotFoundException,
    );
  });

  it('TC-BE-NOTIF-02c: marcar leída individual propia → {marked:true} (OQ-738fc512)', async () => {
    notificationModel.updateOne.mockReturnValue(
      queryLike(Promise.resolve({ matchedCount: 1, modifiedCount: 1 })),
    );

    const result = await service.markAsRead('user-1', 'notif-1');

    expect(result).toEqual({ marked: true });
    expect(notificationModel.updateOne).toHaveBeenCalledWith(
      { _id: 'notif-1', recipient: 'user-1' },
      { isRead: true },
    );
  });

  it('TC-BE-NOTIF-03: marcar todas como leídas → {markedCount} con filtro recipient+isRead:false (SEC-02)', async () => {
    notificationModel.updateMany.mockReturnValue(
      queryLike(Promise.resolve({ modifiedCount: 5 })),
    );

    const result = await service.markAllAsRead('user-1');

    expect(result).toEqual({ markedCount: 5 });
    expect(notificationModel.updateMany).toHaveBeenCalledWith(
      { recipient: 'user-1', isRead: false },
      { isRead: true },
    );
  });

  it('TC-BE-NOTIF-04b: BD caída en contador → 500 genérico en español (CV-06)', async () => {
    notificationModel.countDocuments.mockReturnValue(
      queryLike(Promise.reject(new Error('ECONNREFUSED'))),
    );

    await expect(service.getUnreadCount('user-1')).rejects.toThrow(
      InternalServerErrorException,
    );
  });
});
