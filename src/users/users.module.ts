/**
 * backend/src/users/users.module.ts — módulo Users (US-01-02-BE, US-01-05-BE).
 * Registra schemas Account/Profile (ADR-005) y StoredImage (validación de
 * avatarUrl contra la colección images, CV-P16), UsersService y
 * UsersController. Importa StorageModule como OHS (ADR-012, BD-04,
 * OQ-6292f98a): el perfil guarda solo avatarUrl, no gestiona archivos.
 */
import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { StorageModule } from '../storage/storage.module';
import { StoredImage, StoredImageSchema } from '../storage/schemas/stored-image.schema';
import { Article, ArticleSchema } from '../articles/schemas/article.schema';
import { Account, AccountSchema } from './schemas/account.schema';
import { Profile, ProfileSchema } from './schemas/profile.schema';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';
import { PublicProfileController } from './public-profile.controller';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Account.name, schema: AccountSchema },
      { name: Profile.name, schema: ProfileSchema },
      { name: StoredImage.name, schema: StoredImageSchema },
      // ASM-P3: el read model de perfil público consulta Article vía forFeature
      { name: Article.name, schema: ArticleSchema },
    ]),
    StorageModule, // OHS (ADR-012, BD-04, CV-P16, OQ-6292f98a)
  ],
  controllers: [UsersController, PublicProfileController],
  providers: [UsersService],
  exports: [],
})
export class UsersModule {}
