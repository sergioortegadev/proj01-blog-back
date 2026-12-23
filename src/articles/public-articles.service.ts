/**
 * backend/src/articles/public-articles.service.ts
 * Read models públicos (slice-09, BC-05): queries GET sin sesión para
 * destacados (posiciones 1/2/3, LIT-21/CV-03), feed (últimos 5, LIT-14) y
 * listing paginado con filtros category/tags (CV-S9-11). TODA query aplica
 * el filtro de visibilidad pública CV-S9-04 ({ status: 'Published',
 * isActive: true } — LIT-16, ADR-005) y orden createdAt desc (CV-S9-12)
 * salvo destacados (featuredPosition asc). Paginación con safeLimit máx 100
 * (CV-18) — patrón articles.service.ts findAll.
 */
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Model } from 'mongoose';

import { Article, type ArticleDocument } from './schemas/article.schema';

/** Filtro de visibilidad pública obligatorio (CV-S9-04, SEC-D03). */
export const PUBLIC_VISIBILITY_FILTER = {
  status: 'Published' as const,
  isActive: true,
};

@Injectable()
export class PublicArticlesService {
  constructor(
    @InjectModel(Article.name)
    private readonly articleModel: Model<ArticleDocument>,
  ) {}

  /**
   * Destacados públicos (CV-S9-05): featuredPosition 1/2/3, orden asc,
   * máximo 3. Sin destacados curados → lista vacía (200, no error).
   */
  async findFeatured(): Promise<ArticleDocument[]> {
    return this.articleModel
      .find({ ...PUBLIC_VISIBILITY_FILTER, featuredPosition: { $in: [1, 2, 3] } })
      .sort({ featuredPosition: 1 })
      .limit(3)
      .exec();
  }

  /** Feed público (CV-S9-06): últimos 5 publicados, createdAt desc (CV-S9-12). */
  async findFeed(): Promise<ArticleDocument[]> {
    return this.articleModel
      .find({ ...PUBLIC_VISIBILITY_FILTER })
      .sort({ createdAt: -1 })
      .limit(5)
      .exec();
  }

  /**
   * Listing público paginado (CV-S9-11): page (default 1), limit (default 10,
   * máx 100 — CV-18), filtros opcionales category (id) y tags (ids $in).
   * Orden createdAt desc (CV-S9-12). countDocuments en paralelo — patrón
   * articles.service.ts findAll.
   */
  async findPublicListing(
    page: number,
    limit: number,
    category?: string,
    tags?: string[],
    q?: string,
  ): Promise<{ items: ArticleDocument[]; total: number; page: number; limit: number }> {
    const safeLimit = Math.min(Math.max(1, limit), 100); // CV-18: máximo 100
    const safePage = Math.max(1, page);
    const filter: Record<string, unknown> = { ...PUBLIC_VISIBILITY_FILTER };
    if (category) {
      filter.category = category;
    }
    if (tags && tags.length > 0) {
      filter.tags = { $in: tags };
    }
    if (q && q.trim().length > 0) {
      // Búsqueda por título, case-insensitive (slice-10, CV-S10-03, PI-S10-01
      // [OQ-0a4a9562]). Regex escapada: q con caracteres especiales (p. ej.
      // `(`, `*`) no rompe la consulta (edge case del plan).
      const escaped = q.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.title = { $regex: new RegExp(escaped, 'i') };
    }
    const [docs, total] = await Promise.all([
      this.articleModel
        .find(filter)
        .sort({ createdAt: -1 })
        .skip((safePage - 1) * safeLimit)
        .limit(safeLimit)
        .exec(),
      this.articleModel.countDocuments(filter).exec(),
    ]);
    return { items: docs, total, page: safePage, limit: safeLimit };
  }

  /**
   * Detalle público por id (slice-11, CV-05, PI-01 [OQ-52a7007d]): findOne
   * con PUBLIC_VISIBILITY_FILTER (CV-03) — nunca reutiliza findOne sin filtro.
   * id inválido (no ObjectId) o sin match → null (el controller lanza 404,
   * LIT-17/CV-12); nunca lanza por visibilidad.
   */
  async findPublicById(id: string): Promise<ArticleDocument | null> {
    if (!isValidObjectId(id)) {
      return null;
    }
    return this.articleModel
      .findOne({ _id: id, ...PUBLIC_VISIBILITY_FILTER })
      .exec();
  }
}
