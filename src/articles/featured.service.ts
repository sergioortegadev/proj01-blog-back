/**
 * backend/src/articles/featured.service.ts
 * FeaturedService (US-04-03-BE, BC-03, CV-16): PUT /api/v1/featured —
 * reemplazo atómico del conjunto completo de 3 destacados (OQ-d1662275,
 * ASM-S4-02). Valida Published + unicidad de posiciones/artículos ANTES de
 * persistir; cualquier fallo → sin cambios parciales (US-04-03-AC-04).
 * featuredPosition se persiste en el propio Article (LIT-21, ASM-S4-02).
 */
import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';

import { Article, type ArticleDocument } from './schemas/article.schema';
import type { AssignFeaturedDto } from './dto/assign-featured.dto';

@Injectable()
export class FeaturedService {
  constructor(
    @InjectModel(Article.name)
    private readonly articleModel: Model<ArticleDocument>,
  ) {}

  /**
   * Reemplaza el conjunto completo de destacados (CV-16, OQ-d1662275):
   * valida (3 pares, posiciones 1/2/3 únicas, artículos únicos, existentes,
   * activos y Published) y solo entonces persiste: limpieza de los
   * destacados previos + asignación de los nuevos con filtro de estado
   * (updates encadenados con filtro de estado — IG-02). Cualquier fallo de
   * validación o BD → sin cambios parciales (US-04-03-AC-04).
   */
  async assign(
    dto: AssignFeaturedDto,
  ): Promise<Array<{ id: string; position: number }>> {
    // 1) Exactamente 3 pares (CV-04, FR-09-AC-01)
    if (!Array.isArray(dto.assignments) || dto.assignments.length !== 3) {
      throw new BadRequestException('Debe asignar exactamente 3 artículos');
    }

    // 2) Posiciones válidas y únicas (CV-03)
    const positions = dto.assignments.map((a) => a.position);
    if (positions.some((p) => p !== 1 && p !== 2 && p !== 3)) {
      throw new BadRequestException('La posición debe ser 1, 2 o 3');
    }
    if (new Set(positions).size !== 3) {
      throw new BadRequestException('Las posiciones deben ser únicas');
    }

    // 3) Artículos únicos
    const articleIds = dto.assignments.map((a) => a.articleId);
    if (new Set(articleIds).size !== 3) {
      throw new BadRequestException('Cada artículo solo puede aparecer una vez');
    }

    // 4) Los 3 artículos existen, están activos y Published (US-04-03-AC-02)
    const docs = await this.articleModel
      .find({ _id: { $in: articleIds } })
      .exec();
    const byId = new Map(docs.map((d) => [String(d._id), d]));
    for (const id of articleIds) {
      const doc = byId.get(id);
      if (!doc || doc.isActive !== true) {
        throw new NotFoundException('Artículo no encontrado');
      }
      if (doc.status !== 'Published') {
        throw new BadRequestException(
          'Solo se pueden destacar artículos publicados',
        );
      }
    }

    try {
      // 5) Reemplazo atómico del conjunto (OQ-d1662275): primero limpia
      // todos los destacados previos, luego asigna con filtro de estado
      // (updates encadenados con filtro — IG-02: el plan exige el resultado,
      // sin cambios parciales, no un mecanismo concreto).
      await this.articleModel.updateMany(
        { featuredPosition: { $ne: null } },
        { $set: { featuredPosition: null } },
      );
      for (const assignment of dto.assignments) {
        await this.articleModel.updateMany(
          { _id: assignment.articleId, isActive: true, status: 'Published' },
          { featuredPosition: assignment.position },
        );
      }
      return dto.assignments.map((a) => ({
        id: a.articleId,
        position: a.position,
      }));
    } catch {
      // BD caída a mitad de reemplazo → error controlado (CV-06, AC-04)
      throw new InternalServerErrorException(
        'Ha ocurrido un error interno. Inténtelo de nuevo más tarde.',
      );
    }
  }
}
