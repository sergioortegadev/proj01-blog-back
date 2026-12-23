/**
 * backend/src/articles/featured.controller.ts
 * PUT /api/v1/featured (US-04-03-BE, CV-16, ADR-006 BC-03). Solo Editor/Admin
 * (CV-11 — jerarquía inclusiva LIT-01 permite Admin, US-04-03-AC-03).
 * serialize() explícito; delega en FeaturedService.assign (OQ-d1662275).
 */
import { Body, Controller, Put } from '@nestjs/common';

import { Roles } from '../common/decorators/roles.decorator';
import { AssignFeaturedDto } from './dto/assign-featured.dto';
import { FeaturedService } from './featured.service';

@Controller('featured')
export class FeaturedController {
  constructor(private readonly featuredService: FeaturedService) {}

  /** PUT /api/v1/featured — reemplazo del conjunto completo (CV-11, CV-16). */
  @Roles('Editor')
  @Put()
  async assign(@Body() dto: AssignFeaturedDto) {
    const result = await this.featuredService.assign(dto);
    return { assignments: result };
  }
}
