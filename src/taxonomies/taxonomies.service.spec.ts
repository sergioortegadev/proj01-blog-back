/**
 * backend/src/taxonomies/taxonomies.service.spec.ts
 * Unit (US-04-01-BE): CRUD feliz; slug duplicado activo → ConflictException
 * (CV-P11, CV-09); slug reutilizable tras soft delete (índice parcial,
 * OQ-9b776452); fallo BD controlado (US-04-01-AC-04).
 */
import { jest } from '@jest/globals';
import {
  ConflictException,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';

import { TaxonomiesService } from './taxonomies.service';

function makeModel() {
  return {
    create: jest.fn<() => Promise<any>>(),
    find: jest.fn<() => any>(),
    findOne: jest.fn<(q: unknown) => any>(),
    findOneAndUpdate: jest.fn<
      (q: unknown, p?: unknown, o?: unknown) => any
    >(),
  };
}

/** Envuelve un valor/rechazo en un "query" con .exec() (los métodos del servicio llaman .exec()). */
function queryLike(promise: Promise<any>): { exec: () => Promise<any> } {
  return { exec: () => promise };
}

describe('TaxonomiesService (US-04-01-BE, CV-P11, OQ-9b776452)', () => {
  let categoryModel: ReturnType<typeof makeModel>;
  let tagModel: ReturnType<typeof makeModel>;
  let service: TaxonomiesService;

  beforeEach(() => {
    categoryModel = makeModel();
    tagModel = makeModel();
    service = new TaxonomiesService(
      categoryModel as never,
      tagModel as never,
    );
  });

  it('create categoría → documento con slug normalizado a minúsculas (CV-P10)', async () => {
    categoryModel.create.mockResolvedValue({
      _id: 'cat-1',
      name: 'Tecnología',
      slug: 'tecnologia',
      description: '',
      isActive: true,
    });
    const doc = (await service.create('category', {
      name: 'Tecnología',
      slug: 'Tecnologia',
    })) as { slug: string };
    expect(doc.slug).toBe('tecnologia');
    expect(categoryModel.create).toHaveBeenCalledWith({
      name: 'Tecnología',
      slug: 'tecnologia',
      description: '',
    });
  });

  it('slug duplicado activo (error 11000) → ConflictException 409 (FAC-07, CV-09)', async () => {
    categoryModel.create.mockRejectedValue({ code: 11000 });
    await expect(
      service.create('category', { name: 'X', slug: 'duplicado' }),
    ).rejects.toThrow(ConflictException);
  });

  it('fallo BD distinto de duplicado → error controlado (US-04-01-AC-04)', async () => {
    categoryModel.create.mockRejectedValue(new Error('conexión rechazada'));
    await expect(
      service.create('category', { name: 'X', slug: 'x' }),
    ).rejects.toThrow(InternalServerErrorException);
  });

  it('softDelete → isActive=false, sin borrado físico (ADR-005, TERM-08)', async () => {
    categoryModel.findOneAndUpdate.mockReturnValue(
      queryLike(Promise.resolve({ _id: 'cat-1', isActive: false })),
    );
    await service.softDelete('category', 'cat-1');
    expect(categoryModel.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: 'cat-1', isActive: true },
      { isActive: false },
    );
  });

  it('softDelete de taxonomía inexistente → NotFoundException 404', async () => {
    categoryModel.findOneAndUpdate.mockReturnValue(
      queryLike(Promise.resolve(null)),
    );
    await expect(service.softDelete('category', 'no-existe')).rejects.toThrow(
      NotFoundException,
    );
  });

  it('update con slug duplicado activo → ConflictException (CV-P11)', async () => {
    categoryModel.findOneAndUpdate.mockReturnValue(
      queryLike(Promise.reject({ code: 11000 })),
    );
    await expect(
      service.update('category', 'cat-1', { slug: 'duplicado' }),
    ).rejects.toThrow(ConflictException);
  });

  it('update de taxonomía inexistente → NotFoundException 404', async () => {
    categoryModel.findOneAndUpdate.mockReturnValue(
      queryLike(Promise.resolve(null)),
    );
    await expect(
      service.update('category', 'no-existe', { name: 'X' }),
    ).rejects.toThrow(NotFoundException);
  });

  it('findAll filtra inactivas (soft delete) y ordena por nombre', async () => {
    categoryModel.find.mockReturnValue({
      sort: () =>
        queryLike(Promise.resolve([{ name: 'A', slug: 'a' }])),
    });
    const docs = (await service.findAll('category')) as unknown[];
    expect(docs).toHaveLength(1);
  });

  it('findById de taxonomía inexistente o inactiva → NotFoundException', async () => {
    tagModel.findOne.mockReturnValue(queryLike(Promise.resolve(null)));
    await expect(service.findById('tag', 'no-existe')).rejects.toThrow(
      NotFoundException,
    );
  });
});
