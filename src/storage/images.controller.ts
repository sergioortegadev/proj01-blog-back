/**
 * backend/src/storage/images.controller.ts
 * POST /api/v1/images (US-07-01-BE, CV-P02): subida multipart de un solo
 * archivo, campo `file` (OQ-ac49ebfd). Validación en 100% de subidas
 * (NFR-05, KPI-02): límite 2 MB (CV-P04) y whitelist MIME (CV-P05) en
 * multer; >2MB → 413 (CV-P06, OQ-83b6b797), MIME inválido → 400 (CV-P07).
 * Fail-closed: @Roles('Reader') — cualquier rol autenticado puede subir
 * (jerarquía inclusiva LIT-01, OQ-f4ad36dc); sin sesión → 401.
 */
import {
  BadRequestException,
  Controller,
  Get,
  Header,
  NotFoundException,
  Param,
  Post,
  Req,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Request, Response } from 'express';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';

import { Roles } from '../common/decorators/roles.decorator';
import { AuthenticatedUser } from '../auth/jwt.strategy';

import { StorageService } from './storage.service';
import { MAX_IMAGE_BYTES, MIME_WHITELIST } from './storage.constants';

interface MulterFile {
  fieldname: string;
  originalname: string;
  encoding: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

/**
 * fileFilter de multer: rechaza MIME fuera de la whitelist con 400
 * (CV-P07) antes de escribir en disco.
 */
function mimeFileFilter(
  _req: Request,
  file: { mimetype: string },
  callback: (error: Error | null, acceptFile: boolean) => void,
): void {
  if (!MIME_WHITELIST.includes(file.mimetype as (typeof MIME_WHITELIST)[number])) {
    callback(
      new BadRequestException(
        'El tipo de archivo no está permitido. Formatos aceptados: JPEG, PNG, WEBP, GIF',
      ),
      false,
    );
    return;
  }
  callback(null, true);
}

@Controller('images')
@UseInterceptors(
  FileInterceptor('file', {
    limits: { fileSize: MAX_IMAGE_BYTES },
    fileFilter: mimeFileFilter,
  }),
)
export class ImagesController {
  constructor(private readonly storageService: StorageService) {}

  /**
   * POST /api/v1/images — subida de imagen (US-07-01-BE). 201 con la ruta
   * servida; >2MB → 413 (CV-P06); MIME inválido → 400 (CV-P07); sin
   * sesión → 401; rol insuficiente → 403 (fail-closed SEC-04).
   */
  @Roles('Reader')
  @Post()
  async uploadImage(
    @UploadedFile() file: MulterFile | undefined,
    @Req() request: Request & { user?: AuthenticatedUser },
  ) {
    // Sin archivo o campo distinto de `file` → 400 en español (edge_cases)
    if (!file) {
      throw new BadRequestException(
        'Debe enviar un archivo en el campo "file" del formulario multipart',
      );
    }

    // Multer aborta >2MB con MulterError LIMIT_FILE_SIZE → 413 (CV-P06,
    // OQ-83b6b797): FileInterceptor lanza PayloadTooLargeError, que NestJS
    // mapea a 413 Payload Too Large.
    const stored = await this.storageService.saveImage(
      file.buffer,
      file.mimetype,
      request.user?.id ?? '',
    );

    return {
      url: stored.url,
      mimetype: stored.mimetype,
      size: stored.size,
    };
  }

  /**
   * GET /images/* — servido estático de imágenes (AJUSTE MÍNIMO, phase_2 del
   * slice-07; PI-01/ARCH-RSK-02/EG-02, OQ-e4081107 y OQ-ad527dae): hace
   * descargables las urls devueltas por POST /api/v1/images para que el
   * avatar de Mi Perfil se visualice (US-01-06-AC-01). Ruta FUERA de /api/v1
   * (el prefijo global no aplica a rutas con expresión comodín fuera de
   * controllers con prefijo; se declara ruta absoluta). Sin autenticación:
   * las imágenes son públicas de lectura (LIT-10); fail-closed ante rutas
   * fuera del directorio base (path traversal, SEC-D03).
   */
  @Get('*')
  @Header('Cache-Control', 'public, max-age=3600')
  serveImage(
    @Param() params: { '0'?: string[] | string },
    @Res() response: Response,
  ): void {
    const relativeParts = params['0'] ?? [];
    const rawRelativePath = Array.isArray(relativeParts)
      ? relativeParts.join('/')
      : relativeParts;

    const baseDir = resolve(process.env.IMAGES_DIR ?? '/images');
    const absolutePath = resolve(join(baseDir, relativePath(rawRelativePath)));

    // Fail-closed: la ruta resuelta DEBE quedar dentro del directorio base
    // (SEC-D03: el nombre del cliente nunca toca el filesystem)
    if (!absolutePath.startsWith(baseDir + '/')) {
      response.status(404).json({ message: 'Imagen no encontrada' });
      return;
    }

    if (!existsSync(absolutePath) || !statSync(absolutePath).isFile()) {
      response.status(404).json({ message: 'Imagen no encontrada' });
      return;
    }

    const mimeByExtension: Record<string, string> = {
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.png': 'image/png',
      '.webp': 'image/webp',
      '.gif': 'image/gif',
    };
    const mime = mimeByExtension[extname(absolutePath).toLowerCase()];
    if (!mime) {
      response.status(404).json({ message: 'Imagen no encontrada' });
      return;
    }

    response.setHeader('Content-Type', mime);
    response.setHeader('Content-Length', statSync(absolutePath).size);
    createReadStream(absolutePath).pipe(response);
  }
}

/** Normaliza la ruta relativa y rechaza segmentos de traversal. */
function relativePath(raw: string): string {
  const segments = raw.split('/').filter((segment) => segment.length > 0);
  if (segments.some((segment) => segment === '..' || segment.includes('\\'))) {
    throw new NotFoundException('Imagen no encontrada');
  }
  return segments.join('/');
}
