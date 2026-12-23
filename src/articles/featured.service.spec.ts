/**
 * backend/src/articles/featured.service.spec.ts
 * Unit (US-04-03-BE, CV-16, OQ-d1662275): TC-BE-FEA-01..04 — asignación
 * válida de 3 Published a posiciones 1/2/3 (AC-01); rechazo de no-Published,
 * posición fuera de 1/2/3, posición/artículo duplicado (AC-02); BD caída →
 * error controlado sin posiciones inconsistentes (AC-04, atomicidad).
 * El Guard fail-closed (AC-03) se cubre en e2e (test/guards.e2e-spec.ts).
 */
import { jest } from '@jest/globals';
import {
  BadRequestException,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';

import type { Role } from '../common/roles.constants';
import { FeaturedService } from './featured.service';

function makeModel() {
  return {
    find: jest.fn<() => any>(),
    findOne: jest.fn<(q: unknown) => any>(),
    findOneAndUpdate: jest.fn<(q: unknown, p?: unknown, o?: unknown) => any>(),
    updateMany: jest.fn<(q: unknown, p: unknown) => any>(),
  };
}

function queryLike(promise: Promise<any>): { exec: () => Promise<any> } {
  return { exec: () => promise };
}

const USER_EDITOR: { id: string; role: Role; status: string } = {
  id: 'editor-1',
  role: 'Editor',
  status: 'Active',
};

const VALID_ASSIGNMENTS = [
  { articleId: 'art-1', position: 1 },
  { articleId: 'art-2', position: 2 },
  { articleId: 'art-3', position: 3 },
];

describe('FeaturedService (US-04-03-BE, CV-16, OQ-d1662275)', () => {
  let articleModel: ReturnType<typeof makeModel>;
  let service: FeaturedService;

  beforeEach(() => {
    articleModel = makeModel();
    service = new FeaturedService(articleModel as never);
  });

  it('TC-BE-FEA-01: asignación válida de 3 Published a posiciones 1/2/3 (US-04-03-AC-01, FR-09-AC-01)', async () => {
    // Los 3 artículos existen, activos y Published
    articleModel.find.mockReturnValue(
      queryLike(
        Promise.resolve([
          { _id: 'art-1', status: 'Published', isActive: true },
          { _id: 'art-2', status: 'Published', isActive: true },
          { articleId: 'art-3', _id: 'art-3', status: 'Published', isActive: true },
        ]),
      ),
    );
    articleModel.updateMany.mockResolvedValue({ modifiedCount: 1 });
    const result = await service.assign({ assignments: VALID_ASSIGNMENTS });
    // Reemplazo del conjunto completo (OQ-d1662275): primero limpia, luego asigna
    expect(articleModel.updateMany).toHaveBeenCalledWith(
      { featuredPosition: { $ne: null } },
      { $set: { featuredPosition: null } },
    );
    expect(articleModel.updateMany).toHaveBeenCalledWith(
      { _id: 'art-1', isActive: true, status: 'Published' },
      { featuredPosition: 1 },
    );
    expect(articleModel.updateMany).toHaveBeenCalledWith(
      { _id: 'art-3', isActive: true, status: 'Published' },
      { featuredPosition: 3 },
    );
    expect(result).toHaveLength(3);
  });

  it('TC-BE-FEA-02a: artículo no-Published (Draft) → rechazo sin cambios (US-04-03-AC-02)', async () => {
    articleModel.find.mockReturnValue(
      queryLike(
        Promise.resolve([
          { _id: 'art-1', status: 'Published', isActive: true },
          { _id: 'art-2', status: 'Draft', isActive: true },
          { _id: 'art-3', status: 'Published', isActive: true },
        ]),
      ),
    );
    await expect(
      service.assign({ assignments: VALID_ASSIGNMENTS }),
    ).rejects.toThrow(BadRequestException);
    expect(articleModel.updateMany).not.toHaveBeenCalled();
  });

  it('TC-BE-FEA-02b: posición fuera de 1/2/3 → rechazo (CV-03)', async () => {
    await expect(
      service.assign({
        assignments: [
          { articleId: 'art-1', position: 0 },
          { articleId: 'art-2', position: 2 },
          { articleId: 'art-3', position: 3 },
        ],
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('TC-BE-FEA-02c: posición duplicada → rechazo (US-04-03-AC-02)', async () => {
    await expect(
      service.assign({
        assignments: [
          { articleId: 'art-1', position: 1 },
          { articleId: 'art-2', position: 1 },
          { articleId: 'art-3', position: 3 },
        ],
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('TC-BE-FEA-02d: artículo duplicado en dos posiciones → rechazo (US-04-03-AC-02)', async () => {
    await expect(
      service.assign({
        assignments: [
          { articleId: 'art-1', position: 1 },
          { articleId: 'art-1', position: 2 },
          { articleId: 'art-3', position: 3 },
        ],
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('TC-BE-FEA-02e: número de pares distinto de 3 → rechazo (CV-04, FR-09-AC-01)', async () => {
    await expect(
      service.assign({
        assignments: [
          { articleId: 'art-1', position: 1 },
          { articleId: 'art-2', position: 2 },
        ],
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('TC-BE-FEA-02f: artículo inexistente o desactivado → rechazo (US-04-03-AC-02)', async () => {
    articleModel.find.mockReturnValue(
      queryLike(Promise.resolve([{ _id: 'art-1', status: 'Published', isActive: true }])),
    );
    await expect(
      service.assign({ assignments: VALID_ASSIGNMENTS }),
    ).rejects.toThrow(NotFoundException);
    expect(articleModel.updateMany).not.toHaveBeenCalled();
  });

  it('TC-BE-FEA-04: BD caída a mitad de reemplazo → error controlado sin posiciones inconsistentes (US-04-03-AC-04)', async () => {
    articleModel.find.mockReturnValue(
      queryLike(
        Promise.resolve([
          { _id: 'art-1', status: 'Published', isActive: true },
          { _id: 'art-2', status: 'Published', isActive: true },
          { _id: 'art-3', status: 'Published', isActive: true },
        ]),
      ),
    );
    // La limpieza inicial (updateMany) falla → ningún cambio parcial
    articleModel.updateMany.mockRejectedValue(new Error('conexión rechazada'));
    await expect(
      service.assign({ assignments: VALID_ASSIGNMENTS }),
    ).rejects.toThrow(InternalServerErrorException);
    // Solo se llamó a la limpieza (primera operación); ningún artículo quedó asignado
    expect(articleModel.updateMany).toHaveBeenCalledTimes(1);
  });
});
