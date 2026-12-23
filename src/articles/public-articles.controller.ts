/**
 * backend/src/articles/public-articles.controller.ts
 * Read models públicos de artículos (slice-09, BC-05, SEC-D01): GET sin
 * @Roles (accesibles sin sesión, solo lectura — ningún handler de escritura).
 * Rutas CV-S9-02 bajo /api/v1 (ADR-006, CV-01): /articles/public/featured,
 * /articles/public/feed y /articles/public (listing paginado). Serialización
 * whitelist-only CV-S9-14 (SEC-D02): nunca email, passwordHash, likes ni
 * campos de gestión. page/limit no numéricos → 400 (patrón
 * articles.controller.ts findAll, CV-18).
 */
import {
  BadRequestException,
  Controller,
  Get,
  NotFoundException,
  Param,
  Query,
} from '@nestjs/common';

import { PublicArticlesService } from './public-articles.service';
import type { ArticleDocument } from './schemas/article.schema';

/**
 * Serialización pública whitelist-only (CV-S9-14, SEC-D02): solo los campos
 * listados; sin likes, status, isActive, content ni campos privados.
 */
function serializePublic(doc: ArticleDocument) {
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

@Controller('articles/public')
export class PublicArticlesController {
  constructor(
    private readonly publicArticlesService: PublicArticlesService,
  ) {}

  /** GET /api/v1/articles/public/featured — destacados 1/2/3 (CV-S9-05). */
  @Get('featured')
  async findFeatured() {
    const docs = await this.publicArticlesService.findFeatured();
    return { items: docs.map(serializePublic) };
  }

  /** GET /api/v1/articles/public/feed — últimos 5 publicados (CV-S9-06). */
  @Get('feed')
  async findFeed() {
    const docs = await this.publicArticlesService.findFeed();
    return { items: docs.map(serializePublic) };
  }

  /**
   * GET /api/v1/articles/public — listing paginado con filtros (CV-S9-11).
   * page/limit no numéricos → 400 (patrón articles.controller.ts:100).
   */
  @Get()
  async findPublicListing(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('category') category?: string,
    @Query('tags') tags?: string,
    @Query('q') q?: string,
  ) {
    const parsedPage = Number.parseInt(page ?? '1', 10);
    const parsedLimit = Number.parseInt(limit ?? '10', 10);
    if (Number.isNaN(parsedPage) || Number.isNaN(parsedLimit)) {
      // page/limit no numéricos → 400 por validación (CV-18)
      throw new BadRequestException(
        'Los parámetros page y limit deben ser numéricos',
      );
    }
    const tagIds = tags
      ? tags
          .split(',')
          .map((tag) => tag.trim())
          .filter((tag) => tag.length > 0)
      : undefined;
    const result = await this.publicArticlesService.findPublicListing(
      parsedPage,
      parsedLimit,
      category,
      tagIds,
      q,
    );
    return {
      items: result.items.map(serializePublic),
      total: result.total,
      page: result.page,
      limit: result.limit,
    };
  }

  /**
   * GET /api/v1/articles/public/:id — detalle público (slice-11, CV-05,
   * PI-01 [OQ-52a7007d]): GET de solo lectura SIN @Roles (SEC-D01,
   * OQ-1688cc8f). 404 fail-closed si no existe o no Published+isActive
   * (LIT-16/17, CV-12). Whitelist CV-S9-14 extendida SOLO con `content`
   * (CV-11, ya sanitizado en guardado KPI-01, OQ-cc84a87a): nunca email,
   * roles, status, isActive ni likes.
   */
  @Get(':id')
  async findPublicById(@Param('id') id: string) {
    const doc = await this.publicArticlesService.findPublicById(id);
    if (!doc) {
      // No existe o no Published/isActive → 404 en español (LIT-17, CV-12)
      throw new NotFoundException('Artículo no encontrado');
    }
    return { ...serializePublic(doc), content: doc.content };
  }
}
