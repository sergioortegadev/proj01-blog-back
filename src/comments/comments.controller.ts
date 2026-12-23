/**
 * backend/src/comments/comments.controller.ts
 * API de likes (US-05-01-BE, CV-01, ADR-006): POST/DELETE
 * /api/v1/articles/:id/likes con @Roles('Reader') fail-closed (CV-09,
 * SEC-01). serialize() explícito sin exponer documentos crudos. Patrón:
 * backend/src/articles/articles.controller.ts.
 */
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import type { Request } from 'express';

import { Roles } from '../common/decorators/roles.decorator';
import type { AuthenticatedUser } from '../auth/jwt.strategy';
import { AddFavoriteDto } from './dto/add-favorite.dto';
import { CreateCommentDto } from './dto/create-comment.dto';
import { CommentsService } from './comments.service';

@Controller()
export class CommentsController {
  constructor(private readonly commentsService: CommentsService) {}

  /** POST /api/v1/articles/:id/likes — 201 con likeCount derivado (CV-04). */
  @Roles('Reader')
  @Post('articles/:id/likes')
  async addLike(
    @Req() request: Request & { user: AuthenticatedUser },
    @Param('id') articleId: string,
  ) {
    return this.commentsService.addLike(request.user.id, articleId);
  }

  /** DELETE /api/v1/articles/:id/likes — 200 con likeCount decrementado (FR-11-AC-02). */
  @Roles('Reader')
  @Delete('articles/:id/likes')
  @HttpCode(200)
  async removeLike(
    @Req() request: Request & { user: AuthenticatedUser },
    @Param('id') articleId: string,
  ) {
    return this.commentsService.removeLike(request.user.id, articleId);
  }

  /** GET /api/v1/favorites — 200 lista paginada de artículos Published (CV-07, INV-03). */
  @Roles('Reader')
  @Get('favorites')
  async listFavorites(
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
    return this.commentsService.listFavorites(request.user.id, parsedPage, parsedLimit);
  }

  /** POST /api/v1/favorites — 201 favorito creado (FR-12-AC-01). */
  @Roles('Reader')
  @Post('favorites')
  async addFavorite(
    @Req() request: Request & { user: AuthenticatedUser },
    @Body() addFavoriteDto: AddFavoriteDto,
  ) {
    return this.commentsService.addFavorite(
      request.user.id,
      addFavoriteDto.articleId,
    );
  }

  /** DELETE /api/v1/favorites/:articleId — 200 favorito eliminado (FR-12-AC-01). */
  @Roles('Reader')
  @Delete('favorites/:articleId')
  @HttpCode(200)
  async removeFavorite(
    @Req() request: Request & { user: AuthenticatedUser },
    @Param('articleId') articleId: string,
  ) {
    return this.commentsService.removeFavorite(request.user.id, articleId);
  }

  /** POST /api/v1/comments — 201 comentario publicado inmediatamente (FR-13-AC-01, INV-05). */
  @Roles('Reader')
  @Post('comments')
  async createComment(
    @Req() request: Request & { user: AuthenticatedUser },
    @Body() createCommentDto: CreateCommentDto,
  ) {
    const doc = await this.commentsService.createComment(
      request.user.id,
      createCommentDto,
    );
    return serializeComment(doc);
  }

  /** GET /api/v1/articles/:id/comments — 200 lista plana de comentarios activos (CV-06). */
  @Roles('Reader')
  @Get('articles/:id/comments')
  async listComments(
    @Req() request: Request & { user: AuthenticatedUser },
    @Param('id') articleId: string,
  ) {
    const docs = await this.commentsService.listComments(articleId);
    return { items: docs.map(serializeComment) };
  }
}

/** Serialización explícita sin exponer documentos crudos (patrón articles). */
function serializeComment(doc: {
  _id?: string;
  article: string;
  author: string;
  content: string;
  parentComment?: string | null;
  isActive?: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}) {
  return {
    id: doc._id,
    article: doc.article,
    author: doc.author,
    content: doc.content,
    parentComment: doc.parentComment ?? null,
    isActive: doc.isActive ?? true,
    createdAt: doc.createdAt ?? null,
    updatedAt: doc.updatedAt ?? null,
  };
}
