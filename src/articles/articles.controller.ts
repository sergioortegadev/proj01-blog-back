/**
 * backend/src/articles/articles.controller.ts
 * CRUD /api/v1/articles (US-03-01-BE, CV-01, ADR-006). Escritura Author+
 * (CV-10 — jerarquía inclusiva LIT-01 permite Editor/Admin); lectura GET
 * requiere sesión válida fail-closed (SEC-04, CV-12). DELETE = soft delete
 * (ADR-005) con @HttpCode(200) y CV-09. serialize() explícito sin exponer
 * documentos crudos. Patrón: backend/src/taxonomies/taxonomies.controller.ts.
 */
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import type { Request } from 'express';

import { Roles } from '../common/decorators/roles.decorator';
import type { AuthenticatedUser } from '../auth/jwt.strategy';
import { CreateArticleDto } from './dto/create-article.dto';
import { UpdateArticleDto } from './dto/update-article.dto';
import { ArticlesService } from './articles.service';

function serialize(doc: {
  _id?: string;
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  coverImageUrl?: string;
  author: string;
  category?: string;
  tags?: string[];
  status: string;
  isActive?: boolean;
  featuredPosition?: number | null;
  likes?: string[];
  publishedAt?: Date;
  createdAt?: Date;
  updatedAt?: Date;
}) {
  return {
    id: doc._id,
    title: doc.title,
    slug: doc.slug,
    excerpt: doc.excerpt,
    content: doc.content,
    coverImageUrl: doc.coverImageUrl ?? '',
    author: doc.author,
    category: doc.category ?? null,
    tags: doc.tags ?? [],
    status: doc.status,
    isActive: doc.isActive ?? true,
    featuredPosition: doc.featuredPosition ?? null,
    likes: doc.likes ?? [],
    publishedAt: doc.publishedAt ?? null,
    createdAt: doc.createdAt ?? null,
    updatedAt: doc.updatedAt ?? null,
  };
}

@Controller('articles')
export class ArticlesController {
  constructor(private readonly articlesService: ArticlesService) {}

  /** POST /api/v1/articles — 201 (Author+, CV-10). */
  @Roles('Author')
  @Post()
  async create(
    @Req() request: Request & { user: AuthenticatedUser },
    @Body() createDto: CreateArticleDto,
  ) {
    const doc = await this.articlesService.create(request.user, createDto);
  
    return serialize(doc);
  }

  /** GET /api/v1/articles — lista paginada con alcance por rol (CV-15, CV-18). */
  @Roles('Reader')
  @Get()
  async findAll(
    @Req() request: Request & { user: AuthenticatedUser },
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const parsedPage = Number.parseInt(page ?? '1', 10);
    const parsedLimit = Number.parseInt(limit ?? '10', 10);
    if (Number.isNaN(parsedPage) || Number.isNaN(parsedLimit)) {
      // page/limit no numéricos → 400 por validación (CV-18)
      throw new BadRequestException(
        'Los parámetros page y limit deben ser numéricos',
      );
    }
    const result = await this.articlesService.findAll(
      request.user,
      parsedPage,
      parsedLimit,
    );
    return {
      items: result.items.map(serialize),
      total: result.total,
      page: result.page,
      limit: result.limit,
    };
  }

  @Roles('Reader')
  @Get(':id')
  async findById(
    @Req() request: Request & { user: AuthenticatedUser },
    @Param('id') id: string,
  ) {
    const doc = await this.articlesService.findById(request.user, id);
    return serialize(doc);
  }

  /** PATCH — actualización (Author+; ajeno → 403 en el servicio, CV-07). */
  @Roles('Author')
  @Patch(':id')
  async update(
    @Req() request: Request & { user: AuthenticatedUser },
    @Param('id') id: string,
    @Body() updateDto: UpdateArticleDto,
  ) {
    const doc = await this.articlesService.update(request.user, id, updateDto);
    return serialize(doc);
  }

  /** DELETE — soft delete isActive=false (ADR-005, CV-09, CV-17). */
  @Roles('Author')
  @Delete(':id')
  @HttpCode(200)
  async softDelete(
    @Req() request: Request & { user: AuthenticatedUser },
    @Param('id') id: string,
  ) {
    return this.articlesService.softDelete(request.user, id);
  }
}
