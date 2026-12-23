/**
 * backend/src/comments/comments.module.ts
 * CommentsModule (BC-04, LIT-19, CV-11): API de likes (US-05-01-BE),
 * favoritos (US-05-02-BE) y comentarios (US-05-03-BE). Desacoplado: sin
 * imports de otros módulos de negocio (CV-19b, FR-24-AC-01) — el acceso al
 * modelo Article es por MongooseModel directo, no por importación de
 * ArticlesModule.
 */
import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { Article, ArticleSchema } from '../articles/schemas/article.schema';
import { Comment, CommentSchema } from './schemas/comment.schema';
import { Favorite, FavoriteSchema } from './schemas/favorite.schema';
import { Like, LikeSchema } from './schemas/like.schema';
import { CommentsController } from './comments.controller';
import { ModerationController } from './moderation.controller';
import { CommentsService } from './comments.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Article.name, schema: ArticleSchema },
      { name: Like.name, schema: LikeSchema },
      { name: Favorite.name, schema: FavoriteSchema },
      { name: Comment.name, schema: CommentSchema },
    ]),
  ],
  controllers: [CommentsController, ModerationController],
  providers: [CommentsService],
})
export class CommentsModule {}
