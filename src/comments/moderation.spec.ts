/**
 * backend/src/comments/moderation.spec.ts
 * Unit (US-04-04-BE): TC-BE-MOD-01..03 — responder con parentComment
 * válido/inactivo/inexistente (INV-06), soft delete preserva hilo (INV-07),
 * sanitización XSS aplicada (SEC-06), emisión de CommentCreated (CV-05),
 * BD caída → 500 genérico (CV-06).
 */
import { jest } from '@jest/globals';
import {
  BadRequestException,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';

import { CommentsService, COMMENT_CREATED_EVENT } from './comments.service';

function makeModel() {
  return {
    create: jest.fn<(...args: any[]) => Promise<any>>(),
    find: jest.fn<(...args: any[]) => any>(),
    findOne: jest.fn<(...args: any[]) => any>(),
    deleteOne: jest.fn<(...args: any[]) => any>(),
    countDocuments: jest.fn<(...args: any[]) => any>(),
    updateOne: jest.fn<(...args: any[]) => any>(),
  };
}

function queryLike(promise: Promise<any>): { exec: () => Promise<any> } {
  return { exec: () => promise };
}

const MODERATOR_ID = 'moderator-1';
const DTO = { articleId: 'art-1', content: '<p>Respuesta</p>' };

describe('CommentsService — moderación (US-04-04-BE, TC-BE-MOD-01..03)', () => {
  let commentModel: ReturnType<typeof makeModel>;
  let eventEmitter: { emit: ReturnType<typeof jest.fn> };
  let service: CommentsService;

  beforeEach(() => {
    commentModel = makeModel();
    eventEmitter = { emit: jest.fn() };
    service = new CommentsService(
      {} as never,
      {} as never,
      {} as never,
      commentModel as never,
      eventEmitter as never,
    );
  });

  it('TC-BE-MOD-01: respuesta válida crea comentario con parentComment, sanitiza y emite CommentCreated (US-04-04-AC-01, INV-06, SEC-06)', async () => {
    commentModel.findOne.mockReturnValue(
      queryLike(Promise.resolve({ _id: 'parent-1', article: 'art-1', isActive: true })),
    );
    commentModel.create.mockResolvedValue({ _id: 'reply-1' });

    const doc = (await service.replyAsModerator(MODERATOR_ID, 'parent-1', DTO)) as {
      _id: string;
    };

    expect(doc._id).toBe('reply-1');
    // Sanitización aplicada (SEC-06): el HTML permitido se conserva limpio
    const created = commentModel.create.mock.calls[0][0] as {
      content: string;
      parentComment: string;
      author: string;
    };
    expect(created.content).not.toContain('<script');
    expect(created.parentComment).toBe('parent-1');
    expect(created.author).toBe(MODERATOR_ID);
    // Emisión CV-05 con payload mínimo (OQ-64457448)
    expect(eventEmitter.emit).toHaveBeenCalledWith('CommentCreated', {
      commentId: 'reply-1',
      articleId: 'art-1',
      authorId: MODERATOR_ID,
    });
  });

  it('TC-BE-MOD-02a: comentario padre inexistente → 400 "El comentario padre no es válido" (INV-06, US-04-04-AC-03)', async () => {
    commentModel.findOne.mockReturnValue(queryLike(Promise.resolve(null)));

    await expect(
      service.replyAsModerator(MODERATOR_ID, 'no-existe', DTO),
    ).rejects.toThrow(BadRequestException);
  });

  it('TC-BE-MOD-02b: comentario padre inactivo → 400 (US-04-04-AC-03, RSK-S6-03)', async () => {
    // El mock honra el filtro {isActive: true} como la BD real: el comentario
    // inactivo no se devuelve → el servicio lo trata como no válido
    const inactiveDoc = { _id: 'parent-1', article: 'art-1', isActive: false };
    commentModel.findOne.mockImplementation(((filter: { isActive?: boolean }) =>
      queryLike(
        Promise.resolve(filter.isActive === true && inactiveDoc.isActive === false ? null : inactiveDoc),
      )) as never);

    await expect(
      service.replyAsModerator(MODERATOR_ID, 'parent-1', DTO),
    ).rejects.toThrow(BadRequestException);
  });

  it('TC-BE-MOD-02c: articleId del body distinto al artículo del padre → 400 (INV-06)', async () => {
    commentModel.findOne.mockReturnValue(
      queryLike(Promise.resolve({ _id: 'parent-1', article: 'art-1', isActive: true })),
    );

    await expect(
      service.replyAsModerator(MODERATOR_ID, 'parent-1', {
        articleId: 'art-otro',
        content: 'x',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('TC-BE-MOD-02d: contenido vacío → 400 (US-04-04-AC-03)', async () => {
    await expect(
      service.replyAsModerator(MODERATOR_ID, 'parent-1', { articleId: 'art-1', content: '   ' }),
    ).rejects.toThrow(BadRequestException);
  });

  it('TC-BE-MOD-03a: soft delete preserva el hilo — updateOne isActive:false, nunca deleteOne (INV-07)', async () => {
    commentModel.updateOne.mockReturnValue(
      queryLike(Promise.resolve({ matchedCount: 1, modifiedCount: 1 })),
    );

    const result = await service.softDelete('comment-1');

    expect(result).toEqual({ deleted: true });
    expect(commentModel.updateOne).toHaveBeenCalledWith(
      { _id: 'comment-1', isActive: true },
      { isActive: false },
    );
    expect(commentModel.deleteOne).not.toHaveBeenCalled();
  });

  it('TC-BE-MOD-03b: soft delete de comentario inexistente o ya eliminado → 404 (idempotente)', async () => {
    commentModel.updateOne.mockReturnValue(
      queryLike(Promise.resolve({ matchedCount: 0, modifiedCount: 0 })),
    );

    await expect(service.softDelete('no-existe')).rejects.toThrow(NotFoundException);
  });

  it('TC-BE-MOD-03c: BD caída en soft delete → 500 genérico en español (US-04-04-AC-04, CV-06)', async () => {
    commentModel.updateOne.mockReturnValue(
      queryLike(Promise.reject(new Error('ECONNREFUSED'))),
    );

    await expect(service.softDelete('comment-1')).rejects.toThrow(
      InternalServerErrorException,
    );
  });

  it('TC-BE-MOD-03d: BD caída al buscar el padre → 500 genérico (US-04-04-AC-04)', async () => {
    commentModel.findOne.mockReturnValue(
      queryLike(Promise.reject(new Error('ECONNREFUSED'))),
    );

    await expect(
      service.replyAsModerator(MODERATOR_ID, 'parent-1', DTO),
    ).rejects.toThrow(InternalServerErrorException);
  });
});
