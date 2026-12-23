/**
 * backend/src/users/users.controller.ts
 * POST /api/v1/users (CV-11): registro público con @Public explícito
 * (REQ-SEC-03). Perfil propio (US-01-05-BE, CV-P12): GET/PUT
 * /api/v1/users/profile y PUT /api/v1/users/profile/password — todas
 * fail-closed sin @Public (SEC-D01); cada usuario edita SOLO su propio
 * perfil (request.user.id del JWT, US-01-05-AC-03).
 */
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
  Query,
  Req,
} from '@nestjs/common';
import type { Request } from 'express';

import { Public } from '../common/decorators/public.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { AuthenticatedUser } from '../auth/jwt.strategy';
import { RegisterDto } from './dto/register.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import {
  ListUsersQueryDto,
  UpdateUserRoleDto,
  UpdateUserStatusDto,
} from './dto/admin-user.dto';
import { UsersService } from './users.service';

function serializeProfile(profile: {
  firstName: string;
  lastName: string;
  bio?: string;
  avatarUrl?: string;
}) {
  return {
    firstName: profile.firstName,
    lastName: profile.lastName,
    bio: profile.bio ?? '',
    avatarUrl: profile.avatarUrl ?? '',
  };
}

@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  /**
   * POST /api/v1/users — registro público (CV-11, @Public). 201; crea
   * Account { role: Reader, status: Active } + Profile.
   */
  @Public()
  @Post()
  async register(@Body() registerDto: RegisterDto) {
    const { account, profile } = await this.usersService.register(registerDto);
    return {
      email: account.email,
      role: account.role,
      status: account.status,
      profile: { firstName: profile.firstName, lastName: profile.lastName },
    };
  }

  /** GET /api/v1/users/profile — perfil propio (US-01-05-BE, CV-P12). */
  @Roles('Reader')
  @Get('profile')
  async getProfile(@Req() request: Request & { user?: AuthenticatedUser }) {
    const profile = await this.usersService.getProfile(request.user!.id);
    return serializeProfile(profile);
  }

  /** PUT /api/v1/users/profile — edición de perfil propio (US-01-05-AC-01). */
  @Roles('Reader')
  @Put('profile')
  async updateProfile(
    @Req() request: Request & { user?: AuthenticatedUser },
    @Body() updateDto: UpdateProfileDto,
  ) {
    const profile = await this.usersService.updateProfile(
      request.user!.id,
      updateDto,
    );
    return serializeProfile(profile);
  }

  /**
   * PUT /api/v1/users/profile/password — cambio de contraseña (CV-P17,
   * OQ-3fc8b66c). Contraseña actual incorrecta → 400 genérico (SEC-D05,
   * OQ-48535a51); política FR-02 → 400 (CV-P14).
   */
  @Roles('Reader')
  @Put('profile/password')
  @HttpCode(200)
  async changePassword(
    @Req() request: Request & { user?: AuthenticatedUser },
    @Body() changePasswordDto: ChangePasswordDto,
  ) {
    await this.usersService.changePassword(request.user!.id, changePasswordDto);
    return { message: 'Contraseña actualizada' };
  }

  // ------------------------------------------------------------------
  // Administración de usuarios (US-02-01-BE, CV-12) — @Roles('Admin')
  // fail-closed en TODOS los handlers (CV-09, SEC-04, US-02-01-AC-03).
  // Serialización explícita CV-14 sin passwordHash (CV-16, OQ-314ad372).
  // ------------------------------------------------------------------

  /**
   * GET /api/v1/admin/users — listado con búsqueda por email y filtro por
   * rol/estado, paginado (CV-07). page/limit no numéricos → 400 (patrón
   * listFavorites).
   */
  @Roles('Admin')
  @Get('admin/users')
  async listUsers(
    @Query() query: ListUsersQueryDto,
  ) {
    const page = query.page !== undefined ? Number.parseInt(query.page, 10) : undefined;
    const limit = query.limit !== undefined ? Number.parseInt(query.limit, 10) : undefined;
    if (
      (query.page !== undefined && Number.isNaN(page)) ||
      (query.limit !== undefined && Number.isNaN(limit))
    ) {
      throw new BadRequestException(
        'Los parámetros page y limit deben ser numéricos',
      );
    }
    const result = await this.usersService.listUsers({
      search: query.search,
      role: query.role,
      status: query.status,
      page,
      limit,
    });
    return {
      items: result.items.map(serializeAdminUser),
      total: result.total,
      page: result.page,
      limit: result.limit,
    };
  }

  /** PUT /api/v1/admin/users/:id/role — cambio de rol (LIT-01, FR-05-AC-02). */
  @Roles('Admin')
  @Put('admin/users/:id/role')
  async updateRole(
    @Req() request: Request & { user?: AuthenticatedUser },
    @Param('id') id: string,
    @Body() dto: UpdateUserRoleDto,
  ) {
    return this.usersService.updateRole(id, dto.role, request.user!.id);
  }

  /** PUT /api/v1/admin/users/:id/status — activación/desactivación (LIT-02). */
  @Roles('Admin')
  @Put('admin/users/:id/status')
  async updateStatus(
    @Req() request: Request & { user?: AuthenticatedUser },
    @Param('id') id: string,
    @Body() dto: UpdateUserStatusDto,
  ) {
    return this.usersService.updateStatus(id, dto.status, request.user!.id);
  }
}

/**
 * Serialización explícita del listado/actualización admin (CV-14 exactos,
 * OQ-314ad372): email, firstName, lastName, role, status, createdAt —
 * NUNCA passwordHash (CV-16, ASM-S6-05), sin bio ni avatarUrl.
 */
function serializeAdminUser(account: {
  _id?: string;
  email: string;
  firstName?: string;
  lastName?: string;
  role: string;
  status: string;
  createdAt?: Date;
}) {
  return {
    id: account._id,
    email: account.email,
    firstName: account.firstName ?? '',
    lastName: account.lastName ?? '',
    role: account.role,
    status: account.status,
    createdAt: account.createdAt ?? null,
  };
}
