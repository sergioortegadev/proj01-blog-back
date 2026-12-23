/**
 * backend/src/articles/public-articles.controller.spec.ts
 * Unit (slice-09, TC-S9-06-BE/TC-S9-07-BE [derived]): destacados solo
 * Published+isActive posiciones 1/2/3 máx 3; feed últimos 5 createdAt desc;
 * listing paginación + filtros category/tags + 400 page/limit no numéricos;
 * serialización whitelist CV-S9-14 sin email/passwordHash/likes.
 */
import { jest } from '@jest/globals';
import { BadRequestException, NotFoundException } from '@nestjs/common';

import { PublicArticlesController } from './public-articles.controller';
import { PublicArticlesService } from './public-articles.service';

function makeModel() {
  return {
    find: jest.fn<() => any>(),
    findOne: jest.fn<(q: unknown) => any>(),
    countDocuments: jest.fn<(q: unknown) => any>(),
  };
}

function queryLike(promise: Promise<any>): { exec: () => Promise<any> } {
  return { exec: () => promise };
}

function makeDoc(overrides: Record<string, unknown> = {}) {
  return {
    _id: 'art-1',
    title: 'Título',
    slug: 'titulo',
    excerpt: 'Bajada',
    content: '<p>HTML</p>',
    coverImageUrl: '/images/a.png',
    author: 'account-1',
    category: 'cat-1',
    tags: ['tag-1'],
    status: 'Published',
    isActive: true,
    featuredPosition: null,
    likes: ['user-1'],
    publishedAt: new Date('2026-12-01T00:00:00Z'),
    ...overrides,
  };
}

describe('PublicArticlesController (read models públicos, SEC-D01/D02/D03)', () => {
  let articleModel: ReturnType<typeof makeModel>;
  let service: PublicArticlesService;
  let controller: PublicArticlesController;

  beforeEach(() => {
    articleModel = makeModel();
    service = new PublicArticlesService(articleModel as never);
    controller = new PublicArticlesController(service);
  });

  describe('GET /articles/public/featured (CV-S9-05)', () => {
    it('devuelve solo Published+isActive con featuredPosition 1/2/3, orden asc, máx 3 (CV-S9-04, TC-S9-07-BE)', async () => {
      const chain = {
        find: (filter: unknown) => {
          expect(filter).toEqual({
            status: 'Published',
            isActive: true,
            featuredPosition: { $in: [1, 2, 3] },
          });
          return {
            sort: () => ({
              limit: (n: number) => {
                expect(n).toBe(3);
                return queryLike(
                  Promise.resolve([
                    makeDoc({ _id: 'art-1', featuredPosition: 1 }),
                    makeDoc({ _id: 'art-2', featuredPosition: 2 }),
                  ]),
                );
              },
            }),
          };
        },
      };
      Object.assign(articleModel, chain);
      const result = await controller.findFeatured();
      expect(result.items).toHaveLength(2);
      // Whitelist CV-S9-14: sin likes, status, isActive, content
      expect(result.items[0]).not.toHaveProperty('likes');
      expect(result.items[0]).not.toHaveProperty('status');
      expect(result.items[0]).not.toHaveProperty('isActive');
      expect(result.items[0]).not.toHaveProperty('content');
      expect(result.items[0]).not.toHaveProperty('email');
      expect(result.items[0]).not.toHaveProperty('passwordHash');
      expect(result.items[0]).toHaveProperty('title');
      expect(result.items[0]).toHaveProperty('featuredPosition');
    });

    it('sin destacados curados → { items: [] } 200, no error (edge case)', async () => {
      Object.assign(articleModel, {
        find: () => ({
          sort: () => ({ limit: () => queryLike(Promise.resolve([])) }),
        }),
      });
      const result = await controller.findFeatured();
      expect(result.items).toEqual([]);
    });
  });

  describe('GET /articles/public/feed (CV-S9-06)', () => {
    it('devuelve los últimos 5 publicados ordenados createdAt desc (CV-S9-12)', async () => {
      const chain = {
        find: (filter: unknown) => {
          expect(filter).toEqual({ status: 'Published', isActive: true });
          return {
            sort: (sort: unknown) => {
              expect(sort).toEqual({ createdAt: -1 });
              return {
                limit: (n: number) => {
                  expect(n).toBe(5);
                  return queryLike(
                    Promise.resolve([
                      makeDoc({ _id: 'a1' }),
                      makeDoc({ _id: 'a2' }),
                      makeDoc({ _id: 'a3' }),
                      makeDoc({ _id: 'a4' }),
                      makeDoc({ _id: 'a5' }),
                    ]),
                  );
                },
              };
            },
          };
        },
      };
      Object.assign(articleModel, chain);
      const result = await controller.findFeed();
      expect(result.items).toHaveLength(5);
      expect(result.items.every((item) => !('likes' in item))).toBe(true);
    });
  });

  describe('GET /articles/public (listing, CV-S9-11)', () => {
    it('paginación page/limit con filtros category y tags ($in) (TC-S9-06-BE)', async () => {
      const chain = {
        find: (filter: unknown) => {
          expect(filter).toEqual({
            status: 'Published',
            isActive: true,
            category: 'cat-1',
            tags: { $in: ['tag-1', 'tag-2'] },
          });
          return {
            sort: () => ({
              skip: (n: number) => {
                expect(n).toBe(10); // page 2, limit 10
                return {
                  limit: (n2: number) => {
                    expect(n2).toBe(10);
                    return queryLike(Promise.resolve([makeDoc({ _id: 'a1' })]));
                  },
                };
              },
            }),
          };
        },
        countDocuments: (filter: unknown) => {
          expect(filter).toEqual({
            status: 'Published',
            isActive: true,
            category: 'cat-1',
            tags: { $in: ['tag-1', 'tag-2'] },
          });
          return queryLike(Promise.resolve(11));
        },
      };
      Object.assign(articleModel, chain);
      const result = await controller.findPublicListing('2', '10', 'cat-1', 'tag-1,tag-2');
      expect(result.items).toHaveLength(1);
      expect(result.total).toBe(11);
      expect(result.page).toBe(2);
      expect(result.limit).toBe(10);
    });

    it('limit > 100 → clamp a 100; page < 1 → 1 (CV-18, edge case)', async () => {
      let capturedLimit = 0;
      Object.assign(articleModel, {
        find: () => ({
          sort: () => ({
            skip: (n: number) => {
              expect(n).toBe(0);
              return {
                limit: (n2: number) => {
                  capturedLimit = n2;
                  return queryLike(Promise.resolve([]));
                },
              };
            },
          }),
        }),
        countDocuments: () => queryLike(Promise.resolve(0)),
      });
      await controller.findPublicListing('0', '500');
      expect(capturedLimit).toBe(100);
    });

    it('page/limit no numéricos → 400 (patrón articles.controller.ts:100)', async () => {
      await expect(
        controller.findPublicListing('abc', '10'),
      ).rejects.toThrow(BadRequestException);
      await expect(
        controller.findPublicListing('1', 'xyz'),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('GET /articles/public/:id (detalle público, slice-11 CV-05)', () => {
    const VALID_ID = '507f1f77bcf86cd799439011';

    it('200 con content presente y whitelist sin campos privados (CV-11, CV-S9-14)', async () => {
      Object.assign(articleModel, {
        findOne: (filter: unknown) => {
          // findPublicById SIEMPRE aplica PUBLIC_VISIBILITY_FILTER (CV-03)
          expect(filter).toEqual({
            _id: VALID_ID,
            status: 'Published',
            isActive: true,
          });
          return queryLike(Promise.resolve(makeDoc({ _id: VALID_ID })));
        },
      });
      const result = await controller.findPublicById(VALID_ID);
      expect(result).toHaveProperty('content', '<p>HTML</p>');
      expect(result).toHaveProperty('title', 'Título');
      // Whitelist extendida SOLO con content (CV-11): sin campos privados
      expect(result).not.toHaveProperty('likes');
      expect(result).not.toHaveProperty('status');
      expect(result).not.toHaveProperty('isActive');
      expect(result).not.toHaveProperty('email');
      expect(result).not.toHaveProperty('passwordHash');
    });

    it('artículo inexistente → 404 NotFoundException en español (LIT-17, CV-12)', async () => {
      Object.assign(articleModel, {
        findOne: () => queryLike(Promise.resolve(null)),
      });
      await expect(
        controller.findPublicById(VALID_ID),
      ).rejects.toThrow(NotFoundException);
      await expect(
        controller.findPublicById(VALID_ID),
      ).rejects.toThrow('Artículo no encontrado');
    });

    it('id inválido (no ObjectId) → 404 sin tocar la BD (edge case)', async () => {
      const findOneSpy = jest.fn();
      Object.assign(articleModel, { findOne: findOneSpy });
      await expect(controller.findPublicById('zzz')).rejects.toThrow(
        NotFoundException,
      );
      expect(findOneSpy).not.toHaveBeenCalled();
    });

    it('artículo no Published (Draft) → 404 (LIT-16/17, CV-12)', async () => {
      // El filtro CV-03 excluye Draft: findOne no encuentra match → null
      Object.assign(articleModel, {
        findOne: () => queryLike(Promise.resolve(null)),
      });
      await expect(controller.findPublicById(VALID_ID)).rejects.toThrow(
        NotFoundException,
      );
    });
  });
});
