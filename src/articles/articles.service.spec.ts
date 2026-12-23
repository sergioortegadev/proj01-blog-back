/**
 * backend/src/articles/articles.service.spec.ts
 * Unit (US-03-01-BE): TC-BE-ART-01..04 — creación con slug autogenerado,
 * colisión 409 (CV-05), transiciones de estado libres (FR-06), alcance por
 * rol (CV-15, OQ-abbd105a), ownership 403 (CV-07, OQ-5e92ff83), soft delete
 * (CV-09) y limpieza featuredPosition (CV-17, OQ-bcf16179).
 */
import { jest } from '@jest/globals';
import {
  ConflictException,
  ForbiddenException,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';

import type { Role } from '../common/roles.constants';
import { ArticlesService } from './articles.service';

function makeModel() {
  return {
    create: jest.fn<() => Promise<any>>(),
    find: jest.fn<() => any>(),
    findOne: jest.fn<(q: unknown) => any>(),
    findOneAndUpdate: jest.fn<(q: unknown, p?: unknown, o?: unknown) => any>(),
    countDocuments: jest.fn<() => any>(),
  };
}

/** Envuelve un valor/rechazo en un "query" con .exec() (los métodos del servicio llaman .exec()). */
function queryLike(promise: Promise<any>): { exec: () => Promise<any> } {
  return { exec: () => promise };
}

const USER_AUTHOR: { id: string; role: Role; status: string } = {
  id: 'user-1',
  role: 'Author',
  status: 'Active',
};
const USER_EDITOR: { id: string; role: Role; status: string } = {
  id: 'user-2',
  role: 'Editor',
  status: 'Active',
};

describe('ArticlesService (US-03-01-BE, CV-02, CV-15, CV-17)', () => {
  let articleModel: ReturnType<typeof makeModel>;
  let service: ArticlesService;

  beforeEach(() => {
    articleModel = makeModel();
    service = new ArticlesService(articleModel as never);
  });

  it('TC-BE-ART-01a: create genera slug desde title cuando no viene (minúsculas+trim, patrón normalizeSlug)', async () => {
    articleModel.create.mockResolvedValue({
      _id: 'art-1',
      title: 'Mi Artículo',
      slug: 'mi artículo',
      status: 'Draft',
      isActive: true,
    });
    const doc = (await service.create(USER_AUTHOR, {
      title: 'Mi Artículo',
      excerpt: 'Resumen',
      content: '<p>Hola</p>',
    })) as { slug: string };
    expect(doc.slug).toBe('mi artículo');
    expect(articleModel.create).toHaveBeenCalledWith(
      expect.objectContaining({ slug: 'mi artículo' }),
    );
  });

  it('TC-BE-ART-01b: create respeta el slug proporcionado (normalizado)', async () => {
    articleModel.create.mockResolvedValue({ _id: 'art-1', slug: 'mi-slug' });
    await service.create(USER_AUTHOR, {
      title: 'T',
      excerpt: 'R',
      content: '<p>x</p>',
      slug: 'Mi-Slug',
    });
    expect(articleModel.create).toHaveBeenCalledWith(
      expect.objectContaining({ slug: 'mi-slug' }),
    );
  });

  it('TC-BE-ART-03a: slug duplicado activo (error 11000) → ConflictException 409 (CV-05)', async () => {
    articleModel.create.mockRejectedValue({ code: 11000 });
    await expect(
      service.create(USER_AUTHOR, {
        title: 'X',
        excerpt: 'R',
        content: '<p>x</p>',
        slug: 'duplicado',
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('TC-BE-ART-04a: fallo BD distinto de duplicado → InternalServerErrorException genérico (CV-06, US-03-01-AC-04)', async () => {
    articleModel.create.mockRejectedValue(new Error('conexión rechazada'));
    await expect(
      service.create(USER_AUTHOR, {
        title: 'X',
        excerpt: 'R',
        content: '<p>x</p>',
      }),
    ).rejects.toThrow(InternalServerErrorException);
  });

  it('TC-BE-ART-01c: transición de estado libre Draft→Published→Archived (FR-06-AC-01, CV-02)', async () => {
    const existing = {
      _id: 'art-1',
      author: 'user-1',
      status: 'Draft',
      featuredPosition: null,
    };
    articleModel.findOne.mockReturnValue(queryLike(Promise.resolve(existing)));
    articleModel.findOneAndUpdate.mockReturnValue(
      queryLike(
        Promise.resolve({ ...existing, status: 'Published', featuredPosition: null }),
      ),
    );
    const doc = (await service.update(USER_AUTHOR, 'art-1', {
      status: 'Published',
    })) as { status: string };
    expect(doc.status).toBe('Published');
    expect(articleModel.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: 'art-1', isActive: true },
      expect.objectContaining({ status: 'Published' }),
      { new: true },
    );
  });

  it('TC-BE-ART-02a: Author modifica artículo ajeno → ForbiddenException 403 (CV-07, OQ-5e92ff83)', async () => {
    articleModel.findOne.mockReturnValue(
      queryLike(Promise.resolve({ _id: 'art-1', author: 'otro-user' })),
    );
    await expect(
      service.update(USER_AUTHOR, 'art-1', { title: 'X' }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('TC-BE-ART-02b: Editor/Admin actualiza sin filtro de autor (FR-08-AC-02)', async () => {
    articleModel.findOne.mockReturnValue(
      queryLike(
        Promise.resolve({ _id: 'art-1', author: 'otro-user', status: 'Draft' }),
      ),
    );
    articleModel.findOneAndUpdate.mockReturnValue(
      queryLike(Promise.resolve({ _id: 'art-1', title: 'X' })),
    );
    await service.update(USER_EDITOR, 'art-1', { title: 'X' });
    expect(articleModel.findOne).toHaveBeenCalledWith({
      _id: 'art-1',
      isActive: true,
    });
  });

  it('TC-BE-ART-02c: Author consulta artículo ajeno por id → NotFoundException 404 (no revela existencia)', async () => {
    articleModel.findOne.mockReturnValue(
      queryLike(Promise.resolve({ _id: 'art-1', author: 'otro-user' })),
    );
    await expect(service.findById(USER_AUTHOR, 'art-1')).rejects.toThrow(
      NotFoundException,
    );
  });

  it('TC-BE-ART-02d: Author lista solo lo propio (CV-15, FR-08-AC-01, OQ-abbd105a)', async () => {
    articleModel.find.mockReturnValue({
      sort: () => ({
        skip: () => ({
          limit: () => queryLike(Promise.resolve([])),
        }),
      }),
    });
    articleModel.countDocuments.mockReturnValue(
      queryLike(Promise.resolve(0)),
    );
    await service.findAll(USER_AUTHOR, 1, 10);
    expect(articleModel.find).toHaveBeenCalledWith({ author: 'user-1' });
  });

  it('TC-BE-ART-02e: Editor/Admin lista sin filtro de autor (FR-08-AC-02)', async () => {
    articleModel.find.mockReturnValue({
      sort: () => ({
        skip: () => ({
          limit: () => queryLike(Promise.resolve([])),
        }),
      }),
    });
    articleModel.countDocuments.mockReturnValue(
      queryLike(Promise.resolve(0)),
    );
    await service.findAll(USER_EDITOR, 1, 10);
    expect(articleModel.find).toHaveBeenCalledWith({});
  });

  it('TC-BE-ART-03b: limit > 100 se acota a 100 (CV-18)', async () => {
    let capturedLimit = 0;
    articleModel.find.mockReturnValue({
      sort: () => ({
        skip: () => ({
          limit: (n: number) => {
            capturedLimit = n;
            return queryLike(Promise.resolve([]));
          },
        }),
      }),
    });
    articleModel.countDocuments.mockReturnValue(queryLike(Promise.resolve(0)));
    await service.findAll(USER_EDITOR, 1, 500);
    expect(capturedLimit).toBe(100);
  });

  it('TC-BE-ART-01d: update pasa fuera de Published → featuredPosition=null (CV-17, OQ-bcf16179)', async () => {
    const existing = {
      _id: 'art-1',
      author: 'user-1',
      status: 'Published',
      featuredPosition: 2,
    };
    articleModel.findOne.mockReturnValue(queryLike(Promise.resolve(existing)));
    articleModel.findOneAndUpdate.mockReturnValue(
      queryLike(
        Promise.resolve({ ...existing, status: 'Draft', featuredPosition: null }),
      ),
    );
    await service.update(USER_AUTHOR, 'art-1', { status: 'Draft' });
    expect(articleModel.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: 'art-1', isActive: true },
      expect.objectContaining({ status: 'Draft', featuredPosition: null }),
      { new: true },
    );
  });

  it('TC-BE-ART-01e: update mantiene featuredPosition si sigue Published', async () => {
    const existing = {
      _id: 'art-1',
      author: 'user-1',
      status: 'Published',
      featuredPosition: 1,
    };
    articleModel.findOne.mockReturnValue(queryLike(Promise.resolve(existing)));
    articleModel.findOneAndUpdate.mockReturnValue(
      queryLike(Promise.resolve({ ...existing, title: 'Nuevo' })),
    );
    await service.update(USER_AUTHOR, 'art-1', { title: 'Nuevo' });
    expect(articleModel.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: 'art-1', isActive: true },
      expect.not.objectContaining({ featuredPosition: expect.anything() }),
      { new: true },
    );
  });

  it('TC-BE-ART-01f: soft delete → isActive=false + featuredPosition=null (CV-17, CV-09)', async () => {
    articleModel.findOne.mockReturnValue(
      queryLike(Promise.resolve({ _id: 'art-1', author: 'user-1' })),
    );
    articleModel.findOneAndUpdate.mockReturnValue(
      queryLike(Promise.resolve({ _id: 'art-1', isActive: false })),
    );
    const result = await service.softDelete(USER_AUTHOR, 'art-1');
    expect(articleModel.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: 'art-1', isActive: true },
      { isActive: false, featuredPosition: null },
    );
    expect(result).toEqual({ mensaje: 'Artículo eliminado' });
  });

  it('TC-BE-ART-02f: Author hace soft delete de artículo ajeno → ForbiddenException (CV-07)', async () => {
    articleModel.findOne.mockReturnValue(
      queryLike(Promise.resolve({ _id: 'art-1', author: 'otro-user' })),
    );
    await expect(service.softDelete(USER_AUTHOR, 'art-1')).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('TC-BE-ART-03c: update de artículo inexistente → NotFoundException 404', async () => {
    articleModel.findOne.mockReturnValue(queryLike(Promise.resolve(null)));
    await expect(
      service.update(USER_EDITOR, 'no-existe', { title: 'X' }),
    ).rejects.toThrow(NotFoundException);
  });

  it('TC-BE-ART-03d: slug duplicado en update (11000) → ConflictException 409 (CV-05)', async () => {
    articleModel.findOne.mockReturnValue(
      queryLike(Promise.resolve({ _id: 'art-1', author: 'user-1' })),
    );
    articleModel.findOneAndUpdate.mockReturnValue(
      queryLike(Promise.reject({ code: 11000 })),
    );
    await expect(
      service.update(USER_AUTHOR, 'art-1', { slug: 'duplicado' }),
    ).rejects.toThrow(ConflictException);
  });
});

describe('ArticlesService sanitización XSS (US-03-02-BE, CV-08, KPI-01)', () => {
  let articleModel: ReturnType<typeof makeModel>;
  let service: ArticlesService;

  beforeEach(() => {
    articleModel = makeModel();
    service = new ArticlesService(articleModel as never);
  });

  it('TC-BE-SAN-01: contenido legítimo (negrita, enlace, lista, imagen) se persiste preservando formato (US-03-02-AC-01, EA-04)', async () => {
    articleModel.create.mockImplementation(
      (async (payload: any) => payload) as never,
    );
    const legit =
      '<p>Texto con <strong>negrita</strong>, <a href="https://ejemplo.com">enlace</a>, ' +
      '<ul><li>ítem</li></ul> e <img src="https://cdn.ejemplo.com/foto.png" alt="foto">.</p>';
    const doc = (await service.create(USER_AUTHOR, {
      title: 'T',
      excerpt: 'R',
      content: legit,
    })) as { content: string };
    // Regresión de formato (EA-04): todas las etiquetas legítimas sobreviven
    // (la normalización de whitespace/etiquetas de sanitize-html es aceptable)
    expect(doc.content).toContain('<strong>negrita</strong>');
    expect(doc.content).toContain('<a href="https://ejemplo.com">enlace</a>');
    expect(doc.content).toContain('<ul><li>ítem</li></ul>');
    expect(doc.content).toContain('src="https://cdn.ejemplo.com/foto.png"');
    expect(doc.content).toContain('alt="foto"');
  });

  it('TC-BE-SAN-02a: <script> eliminado por completo antes de persistir (US-03-02-AC-02, KPI-01)', async () => {
    articleModel.create.mockImplementation(
      (async (payload: any) => payload) as never,
    );
    const doc = (await service.create(USER_AUTHOR, {
      title: 'T',
      excerpt: 'R',
      content: '<p>Hola</p><script>alert(1)</script>',
    })) as { content: string };
    expect(doc.content).not.toContain('<script>');
    expect(doc.content).not.toContain('alert(1)');
  });

  it('TC-BE-SAN-02b: atributo onerror eliminado, img[src,alt] permitido (US-03-02-AC-02)', async () => {
    articleModel.create.mockImplementation(
      (async (payload: any) => payload) as never,
    );
    const doc = (await service.create(USER_AUTHOR, {
      title: 'T',
      excerpt: 'R',
      content: '<img src="x.png" onerror="alert(1)" alt="foto">',
    })) as { content: string };
    expect(doc.content).not.toContain('onerror');
    expect(doc.content).toContain('src="x.png"');
  });

  it('TC-BE-SAN-02c: href javascript: eliminado (US-03-02-AC-02)', async () => {
    articleModel.create.mockImplementation(
      (async (payload: any) => payload) as never,
    );
    const doc = (await service.create(USER_AUTHOR, {
      title: 'T',
      excerpt: 'R',
      content: '<a href="javascript:alert(1)">enlace</a>',
    })) as { content: string };
    expect(doc.content).not.toContain('javascript:');
  });

  it('TC-BE-SAN-02d: <iframe> eliminado (US-03-02-AC-02)', async () => {
    articleModel.create.mockImplementation(
      (async (payload: any) => payload) as never,
    );
    const doc = (await service.create(USER_AUTHOR, {
      title: 'T',
      excerpt: 'R',
      content: '<iframe src="https://malicioso.com"></iframe><p>ok</p>',
    })) as { content: string };
    expect(doc.content).not.toContain('<iframe');
  });

  it('TC-BE-SAN-03: sanitización no disponible → error controlado SIN persistir (US-03-02-AC-03, SEC-01 fail closed)', async () => {
    // Simula sanitize-html corrupto: el contenido llega como valor no-string
    // que hace fallar la sanitización; el guardado debe fallar controlado y
    // model.create NO debe llamarse.
    articleModel.create.mockResolvedValue({});
    await expect(
      service.create(USER_AUTHOR, {
        title: 'T',
        excerpt: 'R',
        content: null as unknown as string,
      }),
    ).rejects.toThrow(InternalServerErrorException);
    expect(articleModel.create).not.toHaveBeenCalled();
  });
});
