/**
 * backend/src/taxonomies/taxonomies.module.ts — módulo Taxonomies
 * (US-04-01-BE, BC-03). Registra schemas Category/Tag (ADR-005),
 * TaxonomiesService y los controladores Categories/Tags.
 * Desacoplado: sin imports de otros módulos de negocio (CV-19b, FR-24-AC-01).
 */
import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { Category, CategorySchema } from './schemas/category.schema';
import { Tag, TagSchema } from './schemas/tag.schema';
import { CategoriesController, TagsController } from './taxonomies.controller';
import { TaxonomiesService } from './taxonomies.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Category.name, schema: CategorySchema },
      { name: Tag.name, schema: TagSchema },
    ]),
  ],
  controllers: [CategoriesController, TagsController],
  providers: [TaxonomiesService],
  exports: [],
})
export class TaxonomiesModule {}
