/**
 * backend/src/articles/articles.module.ts
 * ArticlesModule (BC-02, LIT-19): CRUD de artículos (US-03-01-BE).
 * Desacoplado: sin imports de otros módulos de negocio (CV-19b, FR-24-AC-01).
 * Las referencias a category/tags son por id (S3); StorageModule no se
 * importa (CV-19b — coverImageUrl guarda URL de POST /api/v1/images).
 */
import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { Article, ArticleSchema } from './schemas/article.schema';
import { ArticlesController } from './articles.controller';
import { ArticlesService } from './articles.service';
import { FeaturedController } from './featured.controller';
import { FeaturedService } from './featured.service';
import { PublicArticlesController } from './public-articles.controller';
import { PublicArticlesService } from './public-articles.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Article.name, schema: ArticleSchema },
    ]),
  ],
  controllers: [ArticlesController, FeaturedController, PublicArticlesController],
  providers: [ArticlesService, FeaturedService, PublicArticlesService],
})
export class ArticlesModule {}
