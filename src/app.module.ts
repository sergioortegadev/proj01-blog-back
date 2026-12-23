/**
 * backend/src/app.module.ts — módulo raíz (US-08-02-BE).
 * Importa los 7 módulos LIT-19 (CV-11) sin dependencias circulares (CV-19b).
 */
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { EventEmitterModule } from '@nestjs/event-emitter';

import { ArticlesModule } from './articles/articles.module';
import { AuthModule } from './auth/auth.module';
import { CommentsModule } from './comments/comments.module';
import { NotificationsModule } from './notifications/notifications.module';
import { StorageModule } from './storage/storage.module';
import { TaxonomiesModule } from './taxonomies/taxonomies.module';
import { UsersModule } from './users/users.module';
import { MongooseConfigModule } from './mongoose.config';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    // Eventos in-process (ADR-004, CV-08): CommentCreated → NotificationCreated
    // (handler en US-05-04-BE). OQ-f8e11838: @nestjs/event-emitter 12.0.3
    // verificado compatible con NestJS 12 ESM.
    EventEmitterModule.forRoot(),
    MongooseConfigModule,
    AuthModule,
    UsersModule,
    ArticlesModule,
    TaxonomiesModule,
    CommentsModule,
    NotificationsModule,
    StorageModule,
  ],
})
export class AppModule {}
