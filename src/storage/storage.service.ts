/**
 * backend/src/storage/storage.service.ts
 * StorageService (ADR-012 Adapter/Strategy, FR-21): abstracción de
 * almacenamiento de imágenes. Valida mimetype contra la whitelist (CV-P05)
 * y los magic bytes del contenido (FR-23-AC-03, OQ-a046c8a2) antes de
 * delegar en el adaptador local; rechazo antes de escribir disco (NFR-05,
 * KPI-02, SEC-D02).
 */
import { BadRequestException, Injectable } from '@nestjs/common';

import { LocalStorageProvider } from './providers/local-storage.provider';
import {
  MIME_WHITELIST,
  verifyMagicBytes,
  type AllowedMimetype,
} from './storage.constants';

export interface SavedImage {
  url: string;
  mimetype: string;
  size: number;
}

@Injectable()
export class StorageService {
  constructor(private readonly localStorageProvider: LocalStorageProvider) {}

  /**
   * Valida y almacena una imagen. Rechazo con 400 antes de escribir disco
   * (CV-P07): mimetype fuera de whitelist o magic bytes inconsistentes
   * (archivo disfrazado, SEC-RSK-01).
   */
  async saveImage(
    buffer: Buffer,
    mimetype: string,
    uploadedBy: string,
  ): Promise<SavedImage> {
    if (!MIME_WHITELIST.includes(mimetype as AllowedMimetype)) {
      throw new BadRequestException(
        'El tipo de archivo no está permitido. Formatos aceptados: JPEG, PNG, WEBP, GIF',
      );
    }

    // Verificación de contenido real (FR-23-AC-03, REC-04): el mimetype
    // declarado puede estar falsificado (SEC-RSK-01)
    if (!verifyMagicBytes(buffer, mimetype)) {
      throw new BadRequestException(
        'El contenido del archivo no corresponde a una imagen válida',
      );
    }

    const url = await this.localStorageProvider.save(
      buffer,
      mimetype as AllowedMimetype,
    );
    return { url, mimetype, size: buffer.length };
  }
}
