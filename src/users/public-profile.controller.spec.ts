/**
 * backend/src/users/public-profile.controller.spec.ts
 * Unit (slice-09, TC-S9-06-BE/TC-S9-07-BE [derived]): perfil Active responde
 * whitelist CV-S9-13; Inactive/inexistente/id inválido → 404; artículos
 * Published embebidos orden createdAt desc; nunca email/passwordHash.
 */
import { jest } from '@jest/globals';
import { NotFoundException } from '@nestjs/common';

import { PublicProfileController } from './public-profile.controller';

function makeModel() {
  return {
    find: jest.fn<() => any>(),
    findOne: jest.fn<(q: unknown) => any>(),
  };
}

function queryLike(promise: Promise<any>): { exec: () => Promise<any> } {
  return { exec: () => promise };
}

const ACCOUNT_ID = '507f1f77bcf86cd799439011';

function makeArticleDoc(overrides: Record<string, unknown> = {}) {
  return {
    _id: 'art-1',
    title: 'Título',
    slug: 'titulo',
    excerpt: 'Bajada',
    content: '<p>HTML</p>',
    coverImageUrl: '',
    author: ACCOUNT_ID,
    category: 'cat-1',
    tags: [],
    status: 'Published',
    isActive: true,
    featuredPosition: null,
    likes: ['user-1'],
    publishedAt: new Date('2026-12-01T00:00:00Z'),
    ...overrides,
  };
}

describe('PublicProfileController (read model perfil público, CV-S9-03/13/15)', () => {
  let accountModel: ReturnType<typeof makeModel>;
  let profileModel: ReturnType<typeof makeModel>;
  let articleModel: ReturnType<typeof makeModel>;
  let controller: PublicProfileController;

  beforeEach(() => {
    accountModel = makeModel();
    profileModel = makeModel();
    articleModel = makeModel();
    controller = new PublicProfileController(
      accountModel as never,
      profileModel as never,
      articleModel as never,
    );
  });

  it('cuenta Active con Profile → whitelist CV-S9-13 + artículos Published embebidos (TC-S9-06-BE, OQ-S9-04)', async () => {
    accountModel.findOne.mockImplementation((q: unknown) => {
      expect(q).toEqual({ _id: ACCOUNT_ID, status: 'Active', isActive: true });
      return queryLike(Promise.resolve({ _id: ACCOUNT_ID, status: 'Active', isActive: true }));
    });
    profileModel.findOne.mockReturnValue(
      queryLike(
        Promise.resolve({
          accountId: ACCOUNT_ID,
          firstName: 'Ana',
          lastName: 'García',
          bio: 'Bio pública',
          avatarUrl: '/images/avatar.png',
          email: 'no-debe-salir@test.invalid',
        }),
      ),
    );
    articleModel.find.mockImplementation(((filter: unknown) => {
      expect(filter).toEqual({
        author: ACCOUNT_ID,
        status: 'Published',
        isActive: true,
      });
      return {
        sort: () => queryLike(Promise.resolve([makeArticleDoc()])),
      };
    }) as never);

    const result = await controller.findPublicProfile(ACCOUNT_ID);
    // Whitelist CV-S9-13: solo firstName, lastName, bio, avatarUrl
    expect(result.profile).toEqual({
      firstName: 'Ana',
      lastName: 'García',
      bio: 'Bio pública',
      avatarUrl: '/images/avatar.png',
    });
    expect(result.profile).not.toHaveProperty('email');
    expect(result.profile).not.toHaveProperty('passwordHash');
    // Artículos embebidos solo Published, whitelist CV-S9-14
    expect(result.articles).toHaveLength(1);
    expect(result.articles[0]).not.toHaveProperty('likes');
    expect(result.articles[0]).not.toHaveProperty('content');
    expect(result.articles[0]).not.toHaveProperty('status');
  });

  it('cuenta Inactive → 404 (CV-S9-15, SEC-D04, TC-S9-07-BE)', async () => {
    accountModel.findOne.mockReturnValue(queryLike(Promise.resolve(null)));
    await expect(controller.findPublicProfile(ACCOUNT_ID)).rejects.toThrow(
      NotFoundException,
    );
  });

  it('cuenta inexistente → 404 (CV-S9-15)', async () => {
    accountModel.findOne.mockReturnValue(queryLike(Promise.resolve(null)));
    await expect(controller.findPublicProfile(ACCOUNT_ID)).rejects.toThrow(
      NotFoundException,
    );
  });

  it('ObjectId malformado → 404, no 500 (edge case navegable)', async () => {
    await expect(controller.findPublicProfile('no-es-un-objectid')).rejects.toThrow(
      NotFoundException,
    );
  });

  it('cuenta Active sin Profile → 404 (perfil incompleto no se expone)', async () => {
    accountModel.findOne.mockReturnValue(
      queryLike(Promise.resolve({ _id: ACCOUNT_ID, status: 'Active', isActive: true })),
    );
    profileModel.findOne.mockReturnValue(queryLike(Promise.resolve(null)));
    await expect(controller.findPublicProfile(ACCOUNT_ID)).rejects.toThrow(
      NotFoundException,
    );
  });

  it('cuenta Active sin artículos Published → articles vacío (edge case CV-S9-17)', async () => {
    accountModel.findOne.mockReturnValue(
      queryLike(Promise.resolve({ _id: ACCOUNT_ID, status: 'Active', isActive: true })),
    );
    profileModel.findOne.mockReturnValue(
      queryLike(
        Promise.resolve({
          accountId: ACCOUNT_ID,
          firstName: 'Ana',
          lastName: 'García',
          bio: '',
          avatarUrl: '',
        }),
      ),
    );
    articleModel.find.mockImplementation(() => ({
      sort: () => queryLike(Promise.resolve([])),
    }));
    const result = await controller.findPublicProfile(ACCOUNT_ID);
    expect(result.articles).toEqual([]);
  });
});
