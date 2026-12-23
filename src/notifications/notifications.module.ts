/**
 * backend/src/notifications/notifications.module.ts
 * NotificationsModule (BC-04, US-05-04-BE, LIT-19): handler in-process de
 * CommentCreated + API campanita (CV-10). Desacoplado: sin imports de otros
 * módulos de negocio (CV-19b, FR-24-AC-01) — Article/Account vía
 * MongooseModule.forFeature directo.
 */
import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { Article, ArticleSchema } from '../articles/schemas/article.schema';
import { Account, AccountSchema } from '../users/schemas/account.schema';
import {
  Notification,
  NotificationSchema,
} from './schemas/notification.schema';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Notification.name, schema: NotificationSchema },
      { name: Article.name, schema: ArticleSchema },
      { name: Account.name, schema: AccountSchema },
    ]),
  ],
  controllers: [NotificationsController],
  providers: [NotificationsService],
})
export class NotificationsModule {}
