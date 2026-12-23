/**
 * backend/src/articles/articles.service.ts
 * ArticlesService (US-03-01-BE, BC-02): CRUD /api/v1/articles con slug
 * autogenerado y editable (colisión 409 — CV-05), estados Draft/Published/
 * Archived con transiciones libres (FR-06, CV-02), alcance por rol (FR-08:
 * Author filtra lo propio — CV-15; Editor/Admin sin filtro), soft delete
 * (ADR-005) e invariante de limpieza featuredPosition (CV-17, OQ-bcf16179).
 * Patrón: backend/src/taxonomies/taxonomies.service.ts.
 */
import {
  ConflictException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';

import type { AuthenticatedUser } from '../auth/jwt.strategy';
import { Article, type ArticleDocument } from './schemas/article.schema';
import { sanitizeArticleContent } from './sanitization';
import type { CreateArticleDto } from './dto/create-article.dto';
import type { UpdateArticleDto } from './dto/update-article.dto';

/** Normaliza el slug: minúsculas, trim (patrón taxonomies, CV-P10). */
export function normalizeSlug(slug: string): string {
  return slug.toLowerCase().trim();
}

/** Genera el slug por defecto desde el título (minúsculas + trim). */
function slugFromTitle(title: string): string {
  return normalizeSlug(title);
}

@Injectable()
export class ArticlesService {
  constructor(
    @InjectModel(Article.name)
    private readonly articleModel: Model<ArticleDocument>,
  ) {}

  /** Crea un artículo; slug duplicado activo → 409 (CV-05, CV-09). */
  async create(user: AuthenticatedUser, createDto: CreateArticleDto): Promise<ArticleDocument> {
    const slug = createDto.slug
      ? normalizeSlug(createDto.slug)
      : slugFromTitle(createDto.title);
    try {
      return await this.articleModel.create({
        title: createDto.title,
        excerpt: createDto.excerpt,
        // Sanitización obligatoria antes de persistir (CV-08, KPI-01, SEC-01)
        content: sanitizeArticleContent(createDto.content),
        coverImageUrl: createDto.coverImageUrl,
        category: createDto.category,
        tags: createDto.tags ?? [],
        slug,
        status: createDto.status ?? 'Draft',
        author: user.id,
      });
    } catch (error) {
      if (
        typeof error === 'object' &&
        error !== null &&
        (error as { code?: number }).code === 11000
      ) {
        throw new ConflictException('El slug ya existe');
      }
      // BD no responde → error controlado (US-03-01-AC-04, lazyConnection)
      throw new InternalServerErrorException(
        'Ha ocurrido un error interno. Inténtelo de nuevo más tarde.',
      );
    }
  }

  /**
   * Lista paginada con alcance por rol (FR-08, CV-15, CV-18): Author filtra
   * lo propio; Editor/Admin sin filtro. Gestión ve todos los estados
   * (OQ-abbd105a): la restricción Published solo aplica a vistas públicas.
   */
  async findAll(
    user: AuthenticatedUser,
    page: number,
    limit: number,
  ): Promise<{ items: ArticleDocument[]; total: number; page: number; limit: number }> {
    const safeLimit = Math.min(Math.max(1, limit), 100); // CV-18: máximo 100
    const safePage = Math.max(1, page);
    const filter: Record<string, unknown> =
      user.role === 'Author' ? { author: user.id } : {};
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

  /** Detalle: Author solo accede a lo propio (ajeno → 404, no revela existencia). */
  async findById(user: AuthenticatedUser, id: string): Promise<ArticleDocument> {
    const doc = await this.articleModel.findOne({ _id: id, isActive: true }).exec();
    if (!doc || (user.role === 'Author' && doc.author !== user.id)) {
      throw new NotFoundException('Artículo no encontrado');
    }
    return doc;
  }

  /**
   * Actualiza un artículo. Artículo ajeno (Author) → 403 Forbidden (CV-07,
   * OQ-5e92ff83). Estado fuera de Published → featuredPosition=null (CV-17).
   */
  async update(
    user: AuthenticatedUser,
    id: string,
    updateDto: UpdateArticleDto,
  ): Promise<ArticleDocument> {
    const existing = await this.articleModel
      .findOne({ _id: id, isActive: true })
      .exec();
    if (!docExists(existing)) {
      throw new NotFoundException('Artículo no encontrado');
    }
    if (user.role === 'Author' && existing.author !== user.id) {
      throw new ForbiddenException('No tiene permisos para modificar este artículo');
    }

    const patch: Record<string, unknown> = {};
    if (updateDto.title !== undefined) patch.title = updateDto.title;
    if (updateDto.excerpt !== undefined) patch.excerpt = updateDto.excerpt;
    if (updateDto.content !== undefined)
      // Sanitización obligatoria antes de persistir (CV-08, KPI-01, SEC-01)
      patch.content = sanitizeArticleContent(updateDto.content);
    if (updateDto.coverImageUrl !== undefined)
      patch.coverImageUrl = updateDto.coverImageUrl;
    if (updateDto.category !== undefined) patch.category = updateDto.category;
    if (updateDto.tags !== undefined) patch.tags = updateDto.tags;
    if (updateDto.slug !== undefined) patch.slug = normalizeSlug(updateDto.slug);
    if (updateDto.status !== undefined) {
      patch.status = updateDto.status;
      // CV-17 (OQ-bcf16179): fuera de Published → featuredPosition=null
      if (updateDto.status !== 'Published') {
        patch.featuredPosition = null;
      }
    }

    try {
      const updated = await this.articleModel
        .findOneAndUpdate({ _id: id, isActive: true }, patch, { new: true })
        .exec();
      if (!updated) {
        throw new NotFoundException('Artículo no encontrado');
      }
      return updated;
    } catch (error) {
      if (
        typeof error === 'object' &&
        error !== null &&
        (error as { code?: number }).code === 11000
      ) {
        throw new ConflictException('El slug ya existe');
      }
      throw error;
    }
  }

  /** Soft delete (ADR-005): isActive=false + featuredPosition=null (CV-17). */
  async softDelete(user: AuthenticatedUser, id: string): Promise<{ mensaje: string }> {
    const existing = await this.articleModel
      .findOne({ _id: id, isActive: true })
      .exec();
    if (!docExists(existing)) {
      throw new NotFoundException('Artículo no encontrado');
    }
    if (user.role === 'Author' && existing.author !== user.id) {
      throw new ForbiddenException('No tiene permisos para modificar este artículo');
    }
    await this.articleModel
      .findOneAndUpdate(
        { _id: id, isActive: true },
        { isActive: false, featuredPosition: null },
      )
      .exec();
    return { mensaje: 'Artículo eliminado' };
  }
}

/** Type guard local para documentos Mongoose (evita `any` implícito). */
function docExists(doc: unknown): doc is { author: string } {
  return typeof doc === 'object' && doc !== null && 'author' in doc;
}
