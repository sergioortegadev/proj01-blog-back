/**
 * backend/src/users/users.service.ts
 * UsersService (US-01-02-BE): registro público con rol Reader (CV-14) y
 * estado Active (CV-13), hashing argon2id CV-03, unicidad de email vía índice
 * único (LIT-22). Errores sin exponer datos de la cuenta existente
 * (US-01-02-AC-03); sin registros parciales si la BD falla (US-01-02-AC-04).
 */
import {
  BadRequestException,
  ConflictException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import argon2 from 'argon2';

import { Account } from './schemas/account.schema';
import { Profile } from './schemas/profile.schema';
import { StoredImage } from '../storage/schemas/stored-image.schema';
import { ARGON2_PARAMS } from '../common/argon2.constants';
import type { RegisterDto } from './dto/register.dto';
import type { UpdateProfileDto } from './dto/update-profile.dto';
import type { ChangePasswordDto } from './dto/change-password.dto';

/**
 * Política de contraseñas LIT-04/05 (CV-10): min 8 chars + al menos un
 * símbolo de ! @ # - _ á é í ó ú ñ Ñ ? ¿. Validada en backend (REQ-SEC-05)
 * además de en el DTO (doble capa con FE fuera de alcance).
 */
export function validatePasswordPolicy(password: string): boolean {
  return password.length >= 8 && /[!@#\-_áéíóúñÑ?¿]/.test(password);
}

@Injectable()
export class UsersService {
  constructor(
    @InjectModel(Account.name) private readonly accountModel: Model<Account>,
    @InjectModel(Profile.name) private readonly profileModel: Model<Profile>,
    @InjectModel(StoredImage.name)
    private readonly storedImageModel: Model<StoredImage>,
  ) {}

  async register(registerDto: RegisterDto): Promise<{
    account: Account;
    profile: Profile;
  }> {
    // Política de contraseñas LIT-04/05 (CV-10, FR-02-AC-01)
    if (!validatePasswordPolicy(registerDto.password)) {
      throw new BadRequestException(
        'La contraseña debe tener al menos 8 caracteres y un símbolo permitido (! @ # - _ á é í ó ú ñ Ñ ? ¿)',
      );
    }

    const passwordHash = await argon2.hash(registerDto.password, ARGON2_PARAMS);

    let account: Account;
    try {
      // Unicidad de email por índice único (LIT-22); error 409 sin exponer
      // datos de la cuenta existente (US-01-02-AC-03)
      account = await this.accountModel.create({
        email: registerDto.email,
        passwordHash,
        role: 'Reader', // CV-14: registro público crea rol Reader (FR-03)
        status: 'Active', // CV-13
        isActive: true, // LIT-22 soft delete
      });
    } catch (error) {
      if (
        typeof error === 'object' &&
        error !== null &&
        (error as { code?: number }).code === 11000
      ) {
        throw new ConflictException('El email ya está registrado');
      }
      // BD no responde → error controlado sin registros parciales (US-01-02-AC-04)
      throw new InternalServerErrorException(
        'Ha ocurrido un error interno. Inténtelo de nuevo más tarde.',
      );
    }

    try {
      const profile = await this.profileModel.create({
        accountId: String(account._id),
        firstName: registerDto.firstName,
        lastName: registerDto.lastName,
      });
      return { account, profile };
    } catch {
      // US-01-02-AC-04: sin registros parciales — si Profile falla, se elimina
      // la Account creada para no dejar estado inconsistente
      await this.accountModel.deleteOne({ _id: account._id }).exec();
      throw new InternalServerErrorException(
        'Ha ocurrido un error interno. Inténtelo de nuevo más tarde.',
      );
    }
  }

  /**
   * GET /api/v1/users/profile (US-01-05-BE, CV-P12): perfil propio del
   * usuario autenticado (request.user.sub, US-01-05-AC-03).
   */
  async getProfile(accountId: string): Promise<Profile> {
    const profile = await this.profileModel
      .findOne({ accountId })
      .exec()
      .catch(() => {
        throw new InternalServerErrorException(
          'Ha ocurrido un error interno. Inténtelo de nuevo más tarde.',
        );
      });
    if (!profile) {
      throw new NotFoundException('Perfil no encontrado');
    }
    return profile;
  }

  /**
   * PUT /api/v1/users/profile (US-01-05-BE, CV-P13): actualiza solo los
   * campos LIT-22 del perfil propio (US-01-05-AC-01).
   */
  async updateProfile(
    accountId: string,
    updateDto: UpdateProfileDto,
  ): Promise<Profile> {
    try {
      const updated = await this.profileModel
        .findOneAndUpdate({ accountId }, updateDto, {
          new: true,
          runValidators: true,
        })
        .exec();
      if (!updated) {
        throw new NotFoundException('Perfil no encontrado');
      }
      return updated;
    } catch (error) {
      if (error instanceof NotFoundException) throw error;
      throw new InternalServerErrorException(
        'Ha ocurrido un error interno. Inténtelo de nuevo más tarde.',
      );
    }
  }

  /**
   * PUT /api/v1/users/profile/password (US-01-05-BE, CV-P17): verifica la
   * contraseña actual con argon2.verify, valida la política FR-02 (CV-P14)
   * y re-hashea con ARGON2_PARAMS (OQ-f7962195). Nunca loguea contraseñas
   * (SEC-D04); error genérico sin enumeración de cuentas (SEC-D05, CV-09).
   */
  async changePassword(
    accountId: string,
    changePasswordDto: ChangePasswordDto,
  ): Promise<void> {
    // Política FR-02 (CV-P14) reutilizando validatePasswordPolicy (no duplicar)
    if (!validatePasswordPolicy(changePasswordDto.newPassword)) {
      throw new BadRequestException(
        'La contraseña debe tener al menos 8 caracteres y un símbolo permitido (! @ # - _ á é í ó ú ñ Ñ ? ¿)',
      );
    }

    const account = await this.accountModel
      .findOne({ _id: accountId, isActive: true })
      .exec()
      .catch(() => {
        throw new InternalServerErrorException(
          'Ha ocurrido un error interno. Inténtelo de nuevo más tarde.',
        );
      });
    if (!account) {
      throw new NotFoundException('Cuenta no encontrada');
    }

    // Verificación de la contraseña actual (CV-P17, OQ-3fc8b66c); error
    // genérico 400 sin enumeración de cuentas (SEC-D05, OQ-48535a51)
    const currentValid = await argon2
      .verify(account.passwordHash, changePasswordDto.currentPassword)
      .catch(() => false);
    if (!currentValid) {
      throw new BadRequestException('La contraseña actual es incorrecta');
    }

    // Re-hasheo con argon2id parámetros OWASP (OQ-f7962195, CV-03)
    const passwordHash = await argon2.hash(
      changePasswordDto.newPassword,
      ARGON2_PARAMS,
    );
    await this.accountModel
      .updateOne({ _id: accountId }, { passwordHash })
      .exec();
  }

  /**
   * avatarUrl del perfil (CV-P16, OQ-6292f98a): valida que la URL apunte a
   * una imagen registrada en la colección images (subida previa vía
   * POST /api/v1/images) y actualiza Profile.avatarUrl. Eliminar foto =
   * avatarUrl: '' (US-01-05-AC-01).
   */
  async updateAvatar(accountId: string, avatarUrl: string): Promise<Profile> {
    if (avatarUrl !== '') {
      const image = await this.storedImageModel
        .findOne({ url: avatarUrl, isActive: true })
        .exec()
        .catch(() => {
          throw new InternalServerErrorException(
            'Ha ocurrido un error interno. Inténtelo de nuevo más tarde.',
          );
        });
      if (!image) {
        throw new BadRequestException(
          'La imagen indicada no existe o no ha sido subida previamente',
        );
      }
    }
    const updated = await this.profileModel
      .findOneAndUpdate({ accountId }, { avatarUrl }, { new: true })
      .exec();
    if (!updated) {
      throw new NotFoundException('Perfil no encontrado');
    }
    return updated;
  }

  /**
   * Listado admin de cuentas (US-02-01-BE, CV-12, FR-05-AC-01): filtro
   * dinámico {isActive: true} + role/status exactos (LIT-01/LIT-02) +
   * búsqueda por email con regex case-insensitive escapado; paginación
   * skip/limit con clamp CV-07 (page>=1, 1<=limit<=100) y countDocuments
   * paralelo (patrón listFavorites, CV-18). Campos de respuesta: CV-14
   * (OQ-314ad372) — sin passwordHash, bio ni avatarUrl (CV-16).
   */
  async listUsers(query: {
    search?: string;
    role?: string;
    status?: string;
    page?: number;
    limit?: number;
  }): Promise<{ items: Account[]; total: number; page: number; limit: number }> {
    const page = Math.max(1, Math.trunc(query.page ?? 1));
    const limit = Math.min(100, Math.max(1, Math.trunc(query.limit ?? 10)));

    const filter: Record<string, unknown> = { isActive: true };
    if (query.role) {
      filter.role = query.role;
    }
    if (query.status) {
      filter.status = query.status;
    }
    if (query.search) {
      // Escapar caracteres especiales de regex antes de construir el filtro
      const escaped = query.search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.email = { $regex: escaped, $options: 'i' };
    }

    try {
      const [items, total] = await Promise.all([
        this.accountModel
          .find(filter)
          .sort({ createdAt: 1 })
          .skip((page - 1) * limit)
          .limit(limit)
          .exec(),
        this.accountModel.countDocuments(filter).exec(),
      ]);
      // Nombres del Profile (CV-14 incluye firstName/lastName — OQ-314ad372)
      const accountIds = items.map((account) => String(account._id));
      const profiles = await this.profileModel
        .find({ accountId: { $in: accountIds } })
        .exec();
      const namesByAccount = new Map(
        profiles.map((profile) => [
          profile.accountId,
          { firstName: profile.firstName, lastName: profile.lastName },
        ]),
      );
      return {
        items: items.map((account) => {
          const names = namesByAccount.get(String(account._id));
          return Object.assign(account, {
            firstName: names?.firstName ?? '',
            lastName: names?.lastName ?? '',
          });
        }),
        total,
        page,
        limit,
      };
    } catch {
      // BD no responde → error controlado (US-02-01-AC-05, CV-06)
      throw new InternalServerErrorException(
        'Ha ocurrido un error interno. Inténtelo de nuevo más tarde.',
      );
    }
  }

  /**
   * Cambio de rol (US-02-01-BE, CV-12, FR-05-AC-02): role ∈ LIT-01 validado
   * por DTO. Auto-cambio de rol del propio Admin rechazado (SEC-07,
   * OQ-16f0b30f). Cuenta inexistente o ya desactivada → 404.
   */
  async updateRole(
    id: string,
    role: string,
    requesterId: string,
  ): Promise<{ id: string; role: string; status: string }> {
    if (id === requesterId) {
      // SEC-07 (OQ-16f0b30f, RSK-S6-02): sin auto-cambio de rol propio
      throw new BadRequestException('No puedes cambiar tu propio rol');
    }
    try {
      const updated = await this.accountModel
        .findOneAndUpdate({ _id: id, isActive: true }, { role }, { new: true })
        .exec();
      if (!updated) {
        throw new NotFoundException('Cuenta no encontrada');
      }
      return { id: String(updated._id), role: updated.role, status: updated.status };
    } catch (error) {
      if (error instanceof NotFoundException) throw error;
      throw new InternalServerErrorException(
        'Ha ocurrido un error interno. Inténtelo de nuevo más tarde.',
      );
    }
  }

  /**
   * Activación/desactivación (US-02-01-BE, CV-12): status ∈ LIT-02;
   * desactivación = status 'Inactive' (soft delete, BR-02 — el login S2 ya
   * valida el estado). Auto-desactivación del propio Admin rechazada
   * (SEC-07, OQ-16f0b30f). Cuenta inexistente o ya desactivada → 404.
   */
  async updateStatus(
    id: string,
    status: 'Active' | 'Inactive',
    requesterId: string,
  ): Promise<{ id: string; role: string; status: string }> {
    if (id === requesterId) {
      // SEC-07 (OQ-16f0b30f, RSK-S6-02): un Admin no se desactiva a sí mismo
      throw new BadRequestException('No puedes cambiar el estado de tu propia cuenta');
    }
    try {
      const updated = await this.accountModel
        .findOneAndUpdate({ _id: id, isActive: true }, { status }, { new: true })
        .exec();
      if (!updated) {
        throw new NotFoundException('Cuenta no encontrada');
      }
      return { id: String(updated._id), role: updated.role, status: updated.status };
    } catch (error) {
      if (error instanceof NotFoundException) throw error;
      throw new InternalServerErrorException(
        'Ha ocurrido un error interno. Inténtelo de nuevo más tarde.',
      );
    }
  }
}
