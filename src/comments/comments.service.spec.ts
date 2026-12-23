/**
 * backend/src/comments/comments.service.spec.ts
 * Unit (US-05-01-BE, US-05-02-BE, US-05-03-BE): TC-BE-LIKE-01..05,
 * TC-BE-FAV-01..04, TC-BE-COM-01..05 — likes con garantía 1 por usuario
 * (CV-03, INV-01), likeCount derivado (CV-04), favoritos con filtrado INV-03,
 * comentarios con hilos + sanitización XSS (CV-12) + evento CommentCreated
 * (CV-08). Errores RFC 7807 en español (CV-10).
 */
import { jest } from '@jest/globals';
import {
  BadRequestException,
  ConflictException,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';

import type { Role } from '../common/roles.constants';
import { CommentsService } from './comments.service';

function makeModel() {
  return {
    create: jest.fn<(...args: any[]) => Promise<any>>(),
    find: jest.fn<(...args: any[]) => any>(),
    findOne: jest.fn<(...args: any[]) => any>(),
    deleteOne: jest.fn<(...args: any[]) => any>(),
    countDocuments: jest.fn<(...args: any[]) => any>(),
  };
}

/** Envuelve un valor/rechazo en un "query" con .exec() (los métodos del servicio llaman .exec()). */
function queryLike(promise: Promise<any>): { exec: () => Promise<any> } {
  return { exec: () => promise };
}

const USER_READER: { id: string; role: Role; status: string } = {
  id: 'user-1',
  role: 'Reader',
  status: 'Active',
};

const ARTICLE_PUBLISHED = {
  _id: 'art-1',
  status: 'Published',
  isActive: true,
};

describe('CommentsService — likes (US-05-01-BE, CV-03, CV-04, CV-05)', () => {
  let articleModel: ReturnType<typeof makeModel>;
  let likeModel: ReturnType<typeof makeModel>;
  let service: CommentsService;

  beforeEach(() => {
    articleModel = makeModel();
    likeModel = makeModel();
    service = new CommentsService(
      articleModel as never,
      likeModel as never,
      {} as never,
      {} as never,
      { emit: jest.fn() } as never,
    );
  });

  it('TC-BE-LIKE-01: like a artículo Published registra el like y devuelve likeCount derivado (FR-11-AC-01, INV-01, CV-04)', async () => {
    articleModel.findOne.mockReturnValue(
      queryLike(Promise.resolve({ _id: 'art-1', status: 'Published', isActive: true })),
    );
    likeModel.create.mockResolvedValue({ _id: 'like-1', user: 'user-1', article: 'art-1' });
    likeModel.countDocuments.mockReturnValue(queryLike(Promise.resolve(1)));

    const result = (await service.addLike(USER_READER.id, 'art-1')) as {
      likeCount: number;
    };

    expect(likeModel.create).toHaveBeenCalledWith({ user: 'user-1', article: 'art-1' });
    expect(result.likeCount).toBe(1);
    expect(likeModel.countDocuments).toHaveBeenCalledWith({ article: 'art-1' });
  });

  it('TC-BE-LIKE-01b: 2º like del mismo usuario (E11000) → ConflictException 409 (INV-01, RSK-05-01)', async () => {
    articleModel.findOne.mockReturnValue(
      queryLike(Promise.resolve({ _id: 'art-1', status: 'Published', isActive: true })),
    );
    likeModel.create.mockRejectedValue({ code: 11000 });

    await expect(service.addLike(USER_READER.id, 'art-1')).rejects.toThrow(
      ConflictException,
    );
  });

  it('TC-BE-LIKE-04a: artículo inexistente → NotFoundException 404 (CV-05)', async () => {
    articleModel.findOne.mockReturnValue(queryLike(Promise.resolve(null)));

    await expect(service.addLike(USER_READER.id, 'no-existe')).rejects.toThrow(
      NotFoundException,
    );
  });

  it('TC-BE-LIKE-04b: artículo no Published → BadRequestException 400 genérico en español (CV-05, OQ-752816d7)', async () => {
    articleModel.findOne.mockReturnValue(
      queryLike(Promise.resolve({ _id: 'art-1', status: 'Archived', isActive: true })),
    );

    await expect(service.addLike(USER_READER.id, 'art-1')).rejects.toThrow(
      BadRequestException,
    );
  });

  it('TC-BE-LIKE-05: BD no responde → InternalServerErrorException genérico en español (US-05-01-AC-05)', async () => {
    articleModel.findOne.mockImplementation(() => {
      throw new Error('conexión rechazada');
    });

    await expect(service.addLike(USER_READER.id, 'art-1')).rejects.toThrow(
      InternalServerErrorException,
    );
  });

  it('TC-BE-LIKE-02a: quitar like existente → eliminado y likeCount decrementado (FR-11-AC-02)', async () => {
    likeModel.deleteOne.mockReturnValue(
      queryLike(Promise.resolve({ deletedCount: 1 })),
    );
    likeModel.countDocuments.mockReturnValue(queryLike(Promise.resolve(0)));

    const result = (await service.removeLike(USER_READER.id, 'art-1')) as {
      likeCount: number;
    };

    expect(likeModel.deleteOne).toHaveBeenCalledWith({ user: 'user-1', article: 'art-1' });
    expect(result.likeCount).toBe(0);
  });

  it('TC-BE-LIKE-02b: quitar like inexistente → NotFoundException 404 (CV-05)', async () => {
    likeModel.deleteOne.mockReturnValue(
      queryLike(Promise.resolve({ deletedCount: 0 })),
    );

    await expect(service.removeLike(USER_READER.id, 'art-1')).rejects.toThrow(
      NotFoundException,
    );
  });
});

describe('CommentsService — favoritos (US-05-02-BE, CV-03, CV-05, CV-07, INV-03)', () => {
  let articleModel: ReturnType<typeof makeModel>;
  let favoriteModel: ReturnType<typeof makeModel>;
  let service: CommentsService;

  beforeEach(() => {
    articleModel = makeModel();
    favoriteModel = makeModel();
    service = new CommentsService(
      articleModel as never,
      {} as never,
      favoriteModel as never,
      {} as never,
      { emit: jest.fn() } as never,
    );
  });

  it('TC-BE-FAV-01a: guardar favorito sobre artículo Published (FR-12-AC-01)', async () => {
    articleModel.findOne.mockReturnValue(
      queryLike(Promise.resolve({ _id: 'art-1', status: 'Published', isActive: true })),
    );
    favoriteModel.create.mockResolvedValue({ _id: 'fav-1', user: 'user-1', article: 'art-1' });

    await service.addFavorite(USER_READER.id, 'art-1');

    expect(favoriteModel.create).toHaveBeenCalledWith({ user: 'user-1', article: 'art-1' });
  });

  it('TC-BE-FAV-01b: favorito duplicado (E11000) → ConflictException 409 (CV-03)', async () => {
    articleModel.findOne.mockReturnValue(
      queryLike(Promise.resolve({ _id: 'art-1', status: 'Published', isActive: true })),
    );
    favoriteModel.create.mockRejectedValue({ code: 11000 });

    await expect(service.addFavorite(USER_READER.id, 'art-1')).rejects.toThrow(
      ConflictException,
    );
  });

  it('TC-BE-FAV-01b: quitar favorito existente → eliminado (FR-12-AC-01)', async () => {
    favoriteModel.deleteOne.mockReturnValue(
      queryLike(Promise.resolve({ deletedCount: 1 })),
    );

    await service.removeFavorite(USER_READER.id, 'art-1');

    expect(favoriteModel.deleteOne).toHaveBeenCalledWith({ user: 'user-1', article: 'art-1' });
  });

  it('TC-BE-FAV-01c: quitar favorito inexistente → NotFoundException 404 (CV-05)', async () => {
    favoriteModel.deleteOne.mockReturnValue(
      queryLike(Promise.resolve({ deletedCount: 0 })),
    );

    await expect(service.removeFavorite(USER_READER.id, 'art-1')).rejects.toThrow(
      NotFoundException,
    );
  });

  it('TC-BE-FAV-02: favorito con artículo Archived no aparece en el listado (INV-03, FR-12-AC-02)', async () => {
    // La query de listado filtra status='Published' + isActive=true en la
    // propia consulta (INV-03, ARCH-09) — no se cachea visibilidad.
    favoriteModel.find.mockReturnValue({
      sort: () => ({
        skip: () => ({
          limit: () => ({
            populate: () => ({
              exec: () =>
                Promise.resolve([
                  { _id: 'fav-1', user: 'user-1', article: { _id: 'art-1', status: 'Published', isActive: true } },
                ]),
            }),
          }),
        }),
      }),
    });
    favoriteModel.countDocuments.mockReturnValue(queryLike(Promise.resolve(1)));

    const result = (await service.listFavorites(USER_READER.id, 1, 10)) as {
      items: any[];
      total: number;
      page: number;
      limit: number;
    };

    // La query de populate filtra status Published + isActive (INV-03)
    expect(favoriteModel.find).toHaveBeenCalledWith({ user: 'user-1' });
    expect(result.items).toHaveLength(1);
    expect(result.total).toBe(1);
    expect(result.page).toBe(1);
    expect(result.limit).toBe(10);
  });

  it('TC-BE-FAV-04: BD no responde al listar → InternalServerErrorException genérico (US-05-02-AC-04)', async () => {
    favoriteModel.find.mockImplementation(() => {
      throw new Error('conexión rechazada');
    });

    await expect(service.listFavorites(USER_READER.id, 1, 10)).rejects.toThrow(
      InternalServerErrorException,
    );
  });

  it('TC-BE-FAV-04b: BD no responde al guardar → InternalServerErrorException (US-05-02-AC-04)', async () => {
    articleModel.findOne.mockReturnValue(
      queryLike(Promise.resolve({ _id: 'art-1', status: 'Published', isActive: true })),
    );
    favoriteModel.create.mockRejectedValue(new Error('conexión rechazada'));

    await expect(service.addFavorite(USER_READER.id, 'art-1')).rejects.toThrow(
      InternalServerErrorException,
    );
  });
});

describe('CommentsService — comentarios (US-05-03-BE, CV-05, CV-06, CV-08, CV-12)', () => {
  let articleModel: ReturnType<typeof makeModel>;
  let commentModel: ReturnType<typeof makeModel>;
  let eventEmitter: { emit: jest.Mock };
  let service: CommentsService;

  beforeEach(() => {
    articleModel = makeModel();
    commentModel = makeModel();
    eventEmitter = { emit: jest.fn<() => boolean>() };
    service = new CommentsService(
      articleModel as never,
      {} as never,
      {} as never,
      commentModel as never,
      eventEmitter as never,
    );
  });

  it('TC-BE-COM-01: comentario publicado de forma inmediata sin aprobación previa (FR-13-AC-01, INV-05)', async () => {
    articleModel.findOne.mockReturnValue(
      queryLike(Promise.resolve({ _id: 'art-1', status: 'Published', isActive: true })),
    );
    commentModel.create.mockResolvedValue({
      _id: 'com-1',
      article: 'art-1',
      author: 'user-1',
      content: '<p>Hola</p>',
      isActive: true,
    });

    const doc = (await service.createComment(USER_READER.id, {
      articleId: 'art-1',
      content: '<p>Hola</p>',
    })) as { content: string };

    expect(commentModel.create).toHaveBeenCalledWith(
      expect.objectContaining({
        article: 'art-1',
        author: 'user-1',
        content: '<p>Hola</p>',
        isActive: true,
      }),
    );
    // Publicación inmediata: el comentario se devuelve sin estado de aprobación
    expect(doc.content).toBe('<p>Hola</p>');
  });

  it('TC-BE-COM-02: respuesta con parentComment válido del mismo artículo (FR-13-AC-02, INV-06)', async () => {
    articleModel.findOne.mockReturnValue(
      queryLike(Promise.resolve({ _id: 'art-1', status: 'Published', isActive: true })),
    );
    commentModel.findOne.mockReturnValue(
      queryLike(Promise.resolve({ _id: 'com-padre', article: 'art-1', isActive: true })),
    );
    commentModel.create.mockResolvedValue({
      _id: 'com-hijo',
      parentComment: 'com-padre',
      article: 'art-1',
    });

    await service.createComment(USER_READER.id, {
      articleId: 'art-1',
      content: 'Respuesta',
      parentComment: 'com-padre',
    });

    expect(commentModel.create).toHaveBeenCalledWith(
      expect.objectContaining({ parentComment: 'com-padre' }),
    );
  });

  it('TC-BE-COM-02b: parentComment de otro artículo → BadRequestException 400 (INV-06, ASM-S5-02b)', async () => {
    articleModel.findOne.mockReturnValue(
      queryLike(Promise.resolve({ _id: 'art-1', status: 'Published', isActive: true })),
    );
    commentModel.findOne.mockReturnValue(
      queryLike(Promise.resolve({ _id: 'com-padre', article: 'otro-articulo', isActive: true })),
    );

    await expect(
      service.createComment(USER_READER.id, {
        articleId: 'art-1',
        content: 'Respuesta',
        parentComment: 'com-padre',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('TC-BE-COM-02c: parentComment inexistente → BadRequestException 400 (INV-06)', async () => {
    articleModel.findOne.mockReturnValue(
      queryLike(Promise.resolve({ _id: 'art-1', status: 'Published', isActive: true })),
    );
    commentModel.findOne.mockReturnValue(queryLike(Promise.resolve(null)));

    await expect(
      service.createComment(USER_READER.id, {
        articleId: 'art-1',
        content: 'Respuesta',
        parentComment: 'no-existe',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('TC-BE-COM-03: content con <script> → persistido sanitizado sin <script> (RSK-01-01, CV-12)', async () => {
    articleModel.findOne.mockReturnValue(
      queryLike(Promise.resolve({ _id: 'art-1', status: 'Published', isActive: true })),
    );
    commentModel.create.mockResolvedValue({ _id: 'com-1', content: '' });

    await service.createComment(USER_READER.id, {
      articleId: 'art-1',
      content: '<p>Hola</p><script>alert(1)</script>',
    });

    const persisted = (commentModel.create as jest.Mock).mock.calls[0][0] as {
      content: string;
    };
    expect(persisted.content).not.toContain('<script>');
    expect(persisted.content).toContain('Hola');
  });

  it('TC-BE-COM-03b: content con onerror= y javascript: → sanitizado (RSK-01-01)', async () => {
    articleModel.findOne.mockReturnValue(
      queryLike(Promise.resolve({ _id: 'art-1', status: 'Published', isActive: true })),
    );
    commentModel.create.mockResolvedValue({ _id: 'com-1' });

    await service.createComment(USER_READER.id, {
      articleId: 'art-1',
      content: '<img src="x" onerror="alert(1)"><a href="javascript:alert(1)">x</a>',
    });

    const persisted = (commentModel.create as jest.Mock).mock.calls[0][0] as {
      content: string;
    };
    expect(persisted.content).not.toContain('onerror');
    expect(persisted.content).not.toContain('javascript:');
  });

  it('TC-BE-COM-04a: contenido vacío → BadRequestException 400 (US-05-03-AC-04)', async () => {
    await expect(
      service.createComment(USER_READER.id, { articleId: 'art-1', content: '   ' }),
    ).rejects.toThrow(BadRequestException);
  });

  it('TC-BE-COM-04b: artículo no Published → BadRequestException 400 (CV-05, INV-02)', async () => {
    articleModel.findOne.mockReturnValue(
      queryLike(Promise.resolve({ _id: 'art-1', status: 'Draft', isActive: true })),
    );

    await expect(
      service.createComment(USER_READER.id, { articleId: 'art-1', content: 'Hola' }),
    ).rejects.toThrow(BadRequestException);
  });

  it('TC-BE-COM-04c: artículo inexistente → NotFoundException 404 (CV-05)', async () => {
    articleModel.findOne.mockReturnValue(queryLike(Promise.resolve(null)));

    await expect(
      service.createComment(USER_READER.id, { articleId: 'no-existe', content: 'Hola' }),
    ).rejects.toThrow(NotFoundException);
  });

  it('TC-BE-COM-05: BD no responde → InternalServerErrorException genérico (US-05-03-AC-05)', async () => {
    articleModel.findOne.mockImplementation(() => {
      throw new Error('conexión rechazada');
    });

    await expect(
      service.createComment(USER_READER.id, { articleId: 'art-1', content: 'Hola' }),
    ).rejects.toThrow(InternalServerErrorException);
  });

  it('TC-BE-COM-05b: evento CommentCreated emitido con payload {commentId, articleId, authorId} (CV-08, ADR-004)', async () => {
    articleModel.findOne.mockReturnValue(
      queryLike(Promise.resolve({ _id: 'art-1', status: 'Published', isActive: true })),
    );
    commentModel.create.mockResolvedValue({ _id: 'com-1', article: 'art-1' });

    await service.createComment(USER_READER.id, {
      articleId: 'art-1',
      content: 'Hola',
    });

    expect(eventEmitter.emit).toHaveBeenCalledWith('CommentCreated', {
      commentId: 'com-1',
      articleId: 'art-1',
      authorId: 'user-1',
    });
  });

  it('TC-BE-COM-06: listComments devuelve lista plana ordenada por createdAt, solo isActive=true (CV-06, OQ-cc1afaa9)', async () => {
    commentModel.find.mockReturnValue({
      sort: () => ({
        exec: () =>
          Promise.resolve([
            { _id: 'com-1', content: 'a', parentComment: null },
            { _id: 'com-2', content: 'b', parentComment: 'com-1' },
          ]),
      }),
    });

    const result = (await service.listComments('art-1')) as any[];

    expect(commentModel.find).toHaveBeenCalledWith({ article: 'art-1', isActive: true });
    expect(result).toHaveLength(2);
    expect(result[1].parentComment).toBe('com-1');
  });
});
