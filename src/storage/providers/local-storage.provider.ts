/**
 * backend/src/storage/providers/local-storage.provider.ts
 * Adaptador filesystem local (ADR-012 Adapter/Strategy): escribe la imagen en
 * /images/YYYY/MM/DD/<uuid>.<ext> (LIT-10, CV-P03) con escritura atómica
 * temp+rename (SEC-D06, REC-05). El nombre del cliente nunca toca el
 * filesystem (SEC-D03): uuid generado por el servidor (crypto.randomUUID).
 * Preparado para sustituir por un adaptador S3 (FR-21, out of scope).
 */
import { randomUUID } from 'node:crypto';
import { mkdir, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';

import { Injectable } from '@nestjs/common';

import { MIME_EXTENSIONS, type AllowedMimetype } from '../storage.constants';

@Injectable()
export class LocalStorageProvider {
  /**
   * Escribe el buffer de forma atómica en /images/YYYY/MM/DD/<uuid>.<ext>
   * y devuelve la ruta pública. Ante fallo elimina el .tmp residual
   * (US-07-01-AC-04, SEC-D06). La ruta base se lee por petición
   * (IMAGES_DIR, env_vars del plan; default /images).
   */
  async save(buffer: Buffer, mimetype: AllowedMimetype): Promise<string> {
    const baseDir = process.env.IMAGES_DIR ?? '/images';
    const now = new Date();
    const year = String(now.getUTCFullYear());
    const month = String(now.getUTCMonth() + 1).padStart(2, '0');
    const day = String(now.getUTCDate()).padStart(2, '0');

    const extension = MIME_EXTENSIONS[mimetype];
    const fileName = `${randomUUID()}.${extension}`;
    const publicUrl = `/images/${year}/${month}/${day}/${fileName}`;
    const absolutePath = resolve(join(baseDir, year, month, day, fileName));

    // Creación recursiva del directorio de fecha (edge_cases del plan)
    await mkdir(dirname(absolutePath), { recursive: true });

    // Escritura atómica: temp + rename (SEC-D06); sin archivos parciales
    const tempPath = `${absolutePath}.tmp`;
    try {
      await writeFile(tempPath, buffer);
      await rename(tempPath, absolutePath);
    } catch (error) {
      await rm(tempPath, { force: true }).catch(() => undefined);
      throw error;
    }

    return publicUrl;
  }
}
