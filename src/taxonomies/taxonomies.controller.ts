/**
 * backend/src/taxonomies/taxonomies.controller.ts
 * CRUD /api/v1/taxonomies/categories y /api/v1/taxonomies/tags (CV-P09,
 * ADR-006). Escritura solo Editor/Admin (CV-P08 — Admin hereda por jerarquía
 * inclusiva LIT-01); lectura GET requiere sesión válida fail-closed (SEC-04).
 * DELETE = soft delete isActive=false (ADR-005, TERM-08), no borrado físico.
 */
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
} from '@nestjs/common';

import { Roles } from '../common/decorators/roles.decorator';
import { CreateTaxonomyDto } from './dto/create-taxonomy.dto';
import { UpdateTaxonomyDto } from './dto/update-taxonomy.dto';
import { TaxonomiesService } from './taxonomies.service';

function serialize(doc: {
  _id?: string;
  name: string;
  slug: string;
  description?: string;
  isActive?: boolean;
}) {
  return {
    id: doc._id,
    name: doc.name,
    slug: doc.slug,
    description: doc.description ?? '',
    isActive: doc.isActive ?? true,
  };
}

@Controller('taxonomies/categories')
export class CategoriesController {
  constructor(private readonly taxonomiesService: TaxonomiesService) {}

  /** POST /api/v1/taxonomies/categories — 201 (Editor/Admin, CV-P08). */
  @Roles('Editor')
  @Post()
  async create(@Body() createDto: CreateTaxonomyDto) {
    const doc = await this.taxonomiesService.create('category', createDto);
    return serialize(doc);
  }

  /** GET — lista activas (lectura con sesión válida, SEC-04). */
  @Roles('Reader')
  @Get()
  async findAll() {
    const docs = await this.taxonomiesService.findAll('category');
    return docs.map(serialize);
  }

  @Roles('Reader')
  @Get(':id')
  async findById(@Param('id') id: string) {
    const doc = await this.taxonomiesService.findById('category', id);
    return serialize(doc);
  }

  /** PATCH — actualización (Editor/Admin, CV-P08). */
  @Roles('Editor')
  @Patch(':id')
  async update(
    @Param('id') id: string,
    @Body() updateDto: UpdateTaxonomyDto,
  ) {
    const doc = await this.taxonomiesService.update('category', id, updateDto);
    return serialize(doc);
  }

  /** DELETE — soft delete isActive=false (ADR-005, TERM-08). */
  @Roles('Editor')
  @Delete(':id')
  @HttpCode(200)
  async softDelete(@Param('id') id: string) {
    await this.taxonomiesService.softDelete('category', id);
    return { message: 'Taxonomía desactivada' };
  }
}

@Controller('taxonomies/tags')
export class TagsController {
  constructor(private readonly taxonomiesService: TaxonomiesService) {}

  /** POST /api/v1/taxonomies/tags — 201 (Editor/Admin, CV-P08). */
  @Roles('Editor')
  @Post()
  async create(@Body() createDto: CreateTaxonomyDto) {
    const doc = await this.taxonomiesService.create('tag', createDto);
    return serialize(doc);
  }

  @Roles('Reader')
  @Get()
  async findAll() {
    const docs = await this.taxonomiesService.findAll('tag');
    return docs.map(serialize);
  }

  @Roles('Reader')
  @Get(':id')
  async findById(@Param('id') id: string) {
    const doc = await this.taxonomiesService.findById('tag', id);
    return serialize(doc);
  }

  @Roles('Editor')
  @Patch(':id')
  async update(@Param('id') id: string, @Body() updateDto: UpdateTaxonomyDto) {
    const doc = await this.taxonomiesService.update('tag', id, updateDto);
    return serialize(doc);
  }

  @Roles('Editor')
  @Delete(':id')
  @HttpCode(200)
  async softDelete(@Param('id') id: string) {
    await this.taxonomiesService.softDelete('tag', id);
    return { message: 'Taxonomía desactivada' };
  }
}
