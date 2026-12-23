/**
 * backend/src/comments/moderation.controller.ts
 * API de moderación (US-04-04-BE, CV-11): POST
 * /api/v1/moderation/comments/:commentId/reply y DELETE
 * /api/v1/moderation/comments/:commentId con @Roles('Author') (CV-08 —
 * jerarquía inclusiva LIT-01: Author/Editor/Admin moderan; Reader o sin
 * sesión → 403/401, SEC-03). Moderación en CUALQUIER artículo sin
 * restricción de propiedad (US-04-04-AC-01). serialize() explícito sin
 * documentos crudos. Patrón: backend/src/comments/comments.controller.ts.
 */
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Req,
} from '@nestjs/common';
import type { Request } from 'express';

import { Roles } from '../common/decorators/roles.decorator';
import type { AuthenticatedUser } from '../auth/jwt.strategy';
import { ReplyAsModeratorDto } from './dto/moderate-comment.dto';
import { CommentsService } from './comments.service';

/** Serialización explícita sin exponer documentos crudos (patrón comments.controller). */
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

@Controller('moderation')
export class ModerationController {
  constructor(private readonly commentsService: CommentsService) {}

  /**
   * POST /api/v1/moderation/comments/:commentId/reply — 201 con la respuesta
   * creada (comentario con parentComment, US-04-04-AC-01).
   */
  @Roles('Author')
  @Post('comments/:commentId/reply')
  async reply(
    @Req() request: Request & { user: AuthenticatedUser },
    @Param('commentId') commentId: string,
    @Body() dto: ReplyAsModeratorDto,
  ) {
    const doc = await this.commentsService.replyAsModerator(
      request.user.id,
      commentId,
      dto,
    );
    return serializeComment(doc);
  }

  /** DELETE /api/v1/moderation/comments/:commentId — 200 {deleted:true} (soft delete INV-07). */
  @Roles('Author')
  @Delete('comments/:commentId')
  @HttpCode(200)
  async remove(@Param('commentId') commentId: string) {
    return this.commentsService.softDelete(commentId);
  }
}
