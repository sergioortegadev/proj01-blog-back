/**
 * backend/src/users/public-profile.controller.ts
 * Read model de perfil público (slice-09, BC-05, SEC-D01): GET
 * /api/v1/users/public/:id sin @Roles (solo lectura). Responde SOLO para
 * Account { status: 'Active', isActive: true } (CV-S9-15, SEC-D04, REQ-SEC-05);
 * id inválido / cuenta Inactive / inexistente / sin Profile → 404 'Perfil no
 * encontrado'. Serialización whitelist-only CV-S9-13 (perfil) y CV-S9-14
 * (artículos embebidos — OQ-S9-04 resuelto: una sola llamada SSR); NUNCA
 * email/passwordHash (SEC-D02, RSK-01).
 */
import { Controller, Get, Injectable, NotFoundException, Param } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';

import { Article, type ArticleDocument } from '../articles/schemas/article.schema';
import { Account, type AccountDocument } from './schemas/account.schema';
import { Profile, type ProfileDocument } from './schemas/profile.schema';

/** Filtro de visibilidad pública de artículos (CV-S9-04, SEC-D03). */
const PUBLIC_ARTICLE_FILTER = { status: 'Published' as const, isActive: true };

/** Serialización pública de artículo — whitelist CV-S9-14 (SEC-D02). */
function serializePublicArticle(doc: ArticleDocument) {
  return {
    id: doc._id,
    title: doc.title,
    slug: doc.slug,
    excerpt: doc.excerpt,
    coverImageUrl: doc.coverImageUrl ?? '',
    author: doc.author,
    category: doc.category ?? null,
    tags: doc.tags ?? [],
    publishedAt: doc.publishedAt ?? null,
    featuredPosition: doc.featuredPosition ?? null,
  };
}

/** Serialización de perfil público — whitelist CV-S9-13 (SEC-D02). */
function serializePublicProfile(profile: ProfileDocument) {
  return {
    firstName: profile.firstName,
    lastName: profile.lastName,
    bio: profile.bio ?? '',
    avatarUrl: profile.avatarUrl ?? '',
  };
}

@Controller('users/public')
export class PublicProfileController {
  constructor(
    @InjectModel(Account.name)
    private readonly accountModel: Model<AccountDocument>,
    @InjectModel(Profile.name)
    private readonly profileModel: Model<ProfileDocument>,
    @InjectModel(Article.name)
    private readonly articleModel: Model<ArticleDocument>,
  ) {}

  /**
   * GET /api/v1/users/public/:id — perfil público + artículos Published
   * embebidos (CV-S9-03, OQ-S9-04). id = ObjectId de Account (ASM-R3).
   * ObjectId malformado → 404 (no 500; el id es público y navegable).
   */
  @Get(':id')
  async findPublicProfile(@Param('id') id: string) {
    if (!Types.ObjectId.isValid(id)) {
      throw new NotFoundException('Perfil no encontrado');
    }
    // Solo cuentas Active (CV-S9-15, SEC-D04): Inactive/inexistente → 404
    const account = await this.accountModel
      .findOne({ _id: id, status: 'Active', isActive: true })
      .exec();
    if (!account) {
      throw new NotFoundException('Perfil no encontrado');
    }
    // Cuenta Active pero sin Profile → 404 (perfil incompleto no se expone)
    const profile = await this.profileModel
      .findOne({ accountId: id })
      .exec();
    if (!profile) {
      throw new NotFoundException('Perfil no encontrado');
    }
    // Artículos Published del creador embebidos (OQ-S9-04: una sola llamada SSR)
    const articles = await this.articleModel
      .find({ author: id, ...PUBLIC_ARTICLE_FILTER })
      .sort({ createdAt: -1 })
      .exec();
    return {
      profile: serializePublicProfile(profile),
      articles: articles.map(serializePublicArticle),
    };
  }
}
