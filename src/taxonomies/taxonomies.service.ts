/**
 * backend/src/taxonomies/taxonomies.service.ts
 * TaxonomiesService (US-04-01-BE, BC-03): CRUD parametrizado por tipo
 * ('category' | 'tag') con slug normalizado a minúsculas, índice único
 * parcial (CV-P11, OQ-9b776452) y soft delete (isActive=false, ADR-005).
 * Error 11000 del índice único → ConflictException 409 en español (CV-09).
 */
import {
  ConflictException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';

import { Category, type CategoryDocument } from './schemas/category.schema';
import { Tag, type TagDocument } from './schemas/tag.schema';
import type { CreateTaxonomyDto } from './dto/create-taxonomy.dto';
import type { UpdateTaxonomyDto } from './dto/update-taxonomy.dto';

export type TaxonomyType = 'category' | 'tag';

/** Normaliza el slug: minúsculas, trim (CV-P10). */
export function normalizeSlug(slug: string): string {
  return slug.toLowerCase().trim();
}

@Injectable()
export class TaxonomiesService {
  constructor(
    @InjectModel(Category.name)
    private readonly categoryModel: Model<CategoryDocument>,
    @InjectModel(Tag.name) private readonly tagModel: Model<TagDocument>,
  ) {}

  private modelFor(tipo: TaxonomyType): Model<CategoryDocument | TagDocument> {
    return tipo === 'category' ? this.categoryModel : this.tagModel;
  }

  /** Crea una taxonomía; slug duplicado activo → 409 (CV-P11, CV-09). */
  async create(
    tipo: TaxonomyType,
    createDto: CreateTaxonomyDto,
  ): Promise<CategoryDocument | TagDocument> {
    const model = this.modelFor(tipo);
    try {
      return await model.create({
        name: createDto.name,
        slug: normalizeSlug(createDto.slug),
        description: createDto.description ?? '',
      });
    } catch (error) {
      if (
        typeof error === 'object' &&
        error !== null &&
        (error as { code?: number }).code === 11000
      ) {
        throw new ConflictException('El slug ya existe');
      }
      // BD no responde → error controlado (US-04-01-AC-04, lazyConnection)
      throw new InternalServerErrorException(
        'Ha ocurrido un error interno. Inténtelo de nuevo más tarde.',
      );
    }
  }

  /** Lista taxonomías activas (soft delete filtra inactivas). */
  async findAll(tipo: TaxonomyType): Promise<CategoryDocument[] | TagDocument[]> {
    const model = this.modelFor(tipo);
    return model.find({ isActive: true }).sort({ name: 1 }).exec();
  }

  async findById(
    tipo: TaxonomyType,
    id: string,
  ): Promise<CategoryDocument | TagDocument> {
    const model = this.modelFor(tipo);
    const doc = await model.findOne({ _id: id, isActive: true }).exec();
    if (!doc) {
      throw new NotFoundException('Taxonomía no encontrada');
    }
    return doc;
  }

  /** Actualiza name/description/slug; slug duplicado activo → 409. */
  async update(
    tipo: TaxonomyType,
    id: string,
    updateDto: UpdateTaxonomyDto,
  ): Promise<CategoryDocument | TagDocument> {
    const model = this.modelFor(tipo);
    const patch: Record<string, string> = {};
    if (updateDto.name !== undefined) patch.name = updateDto.name;
    if (updateDto.slug !== undefined) patch.slug = normalizeSlug(updateDto.slug);
    if (updateDto.description !== undefined)
      patch.description = updateDto.description;

    try {
      const updated = await model
        .findOneAndUpdate({ _id: id, isActive: true }, patch, { new: true })
        .exec();
      if (!updated) {
        throw new NotFoundException('Taxonomía no encontrada');
      }
      return updated;
    } catch (error) {
      if (
        typeof error === 'object' &&
        error !== null &&
        (error as { code?: number }).code === 11000
      ) {
        throw new ConflictException('El slug ya existe');
      }
      throw error;
    }
  }

  /** Soft delete: isActive=false, sin borrado físico (ADR-005, TERM-08). */
  async softDelete(tipo: TaxonomyType, id: string): Promise<void> {
    const model = this.modelFor(tipo);
    const result = await model
      .findOneAndUpdate({ _id: id, isActive: true }, { isActive: false })
      .exec();
    if (!result) {
      throw new NotFoundException('Taxonomía no encontrada');
    }
  }
}
