/**
 * backend/src/notifications/notifications.controller.ts
 * API campanita (US-05-04-BE, CV-10): GET /api/v1/notifications/unread-count,
 * PUT /api/v1/notifications/:id/read, PUT /api/v1/notifications/read-all —
 * todas @Roles('Reader') fail-closed (CV-09, SEC-01). El destinatario SIEMPRE
 * es request.user.id del JWT; nunca se acepta recipient del cliente (SEC-02).
 * Patrón: backend/src/comments/comments.controller.ts.
 */
import {
  Controller,
  Get,
  HttpCode,
  Param,
  Put,
  Req,
} from '@nestjs/common';
import type { Request } from 'express';

import { Roles } from '../common/decorators/roles.decorator';
import type { AuthenticatedUser } from '../auth/jwt.strategy';
import { NotificationsService } from './notifications.service';

@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  /** GET /api/v1/notifications/unread-count — 200 {unreadCount} (US-05-04-AC-02). */
  @Roles('Reader')
  @Get('unread-count')
  async getUnreadCount(
    @Req() request: Request & { user: AuthenticatedUser },
  ) {
    return this.notificationsService.getUnreadCount(request.user.id);
  }

  /** PUT /api/v1/notifications/:id/read — 200 {marked:true} (OQ-738fc512). */
  @Roles('Reader')
  @Put(':id/read')
  @HttpCode(200)
  async markAsRead(
    @Req() request: Request & { user: AuthenticatedUser },
    @Param('id') notificationId: string,
  ) {
    return this.notificationsService.markAsRead(request.user.id, notificationId);
  }

  /** PUT /api/v1/notifications/read-all — 200 {markedCount} (OQ-738fc512). */
  @Roles('Reader')
  @Put('read-all')
  @HttpCode(200)
  async markAllAsRead(
    @Req() request: Request & { user: AuthenticatedUser },
  ) {
    return this.notificationsService.markAllAsRead(request.user.id);
  }
}
