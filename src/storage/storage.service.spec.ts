/**
 * backend/src/storage/storage.service.spec.ts
 * Unit (US-07-01-BE): StorageService — ruta /images/YYYY/MM/DD/<uuid>.<ext>
 * (LIT-10, CV-P03), escritura atómica temp+rename sin .tmp residual
 * (US-07-01-AC-04, SEC-D06), rechazo MIME fuera de whitelist (CV-P05/P07)
 * y magic bytes inconsistentes (FR-23-AC-03, OQ-a046c8a2).
 */
import { jest } from '@jest/globals';
import { BadRequestException } from '@nestjs/common';
import { mkdtempSync, existsSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { LocalStorageProvider } from './providers/local-storage.provider';
import { StorageService } from './storage.service';

// PNG mínimo válido (firma 89 50 4E 47 + datos)
const PNG_BYTES = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.alloc(16, 0x00),
]);

// JPEG: FF D8 FF
const JPEG_BYTES = Buffer.concat([
  Buffer.from([0xff, 0xd8, 0xff, 0xe0]),
  Buffer.alloc(16, 0x00),
]);

describe('StorageService (US-07-01-BE, NFR-05, KPI-02)', () => {
  let tempDir: string;
  let provider: LocalStorageProvider;
  let service: StorageService;

  beforeEach(() => {
    // Directorio temporal propio por test (aislamiento de escrituras)
    tempDir = mkdtempSync(join(tmpdir(), 'storage-spec-'));
    process.env.IMAGES_DIR = tempDir;
    provider = new LocalStorageProvider();
    service = new StorageService(provider);
  });

  afterEach(() => {
    // Limpieza del directorio temporal del test
    rmSync(tempDir, { recursive: true, force: true });
  });

  it('imagen PNG válida → ruta /images/YYYY/MM/DD/<uuid>.png (LIT-10, CV-P03)', async () => {
    const result = await service.saveImage(PNG_BYTES, 'image/png', 'acc-1');
    expect(result.url).toMatch(
      /^\/images\/\d{4}\/\d{2}\/\d{2}\/[0-9a-f-]{36}\.png$/,
    );
    expect(result.mimetype).toBe('image/png');
    expect(result.size).toBe(PNG_BYTES.length);
  });

  it('archivo escrito en disco en la ruta devuelta, sin .tmp residual (SEC-D06, AC-04)', async () => {
    const result = await service.saveImage(PNG_BYTES, 'image/png', 'acc-1');
    // La ruta pública /images/YYYY/... se mapea al baseDir del entorno de test
    const relativePath = result.url.replace(/^\/images\//, '');
    const absolutePath = join(tempDir, relativePath);
    expect(existsSync(absolutePath)).toBe(true);
    const dayDir = join(tempDir, relativePath.split('/').slice(0, 3).join('/'));
    const leftovers = readdirSync(dayDir).filter((f) => f.endsWith('.tmp'));
    expect(leftovers).toEqual([]);
  });

  it('mimetype fuera de whitelist → BadRequestException 400 sin escribir disco (CV-P05, CV-P07)', async () => {
    await expect(
      service.saveImage(Buffer.from('<script>'), 'text/html', 'acc-1'),
    ).rejects.toThrow(BadRequestException);
    // Nada escrito: el directorio temporal sigue vacío
    expect(readdirSync(tempDir)).toEqual([]);
  });

  it('magic bytes inconsistentes con el mimetype declarado → 400 (SEC-RSK-01, FR-23-AC-03)', async () => {
    // Texto plano disfrazado de PNG (archivo disfrazado)
    await expect(
      service.saveImage(Buffer.from('no soy una imagen'), 'image/png', 'acc-1'),
    ).rejects.toThrow(BadRequestException);
  });

  it('JPEG con firma FF D8 FF aceptado (CV-P05)', async () => {
    const jpegBytes = Buffer.concat([
      Buffer.from([0xff, 0xd8, 0xff, 0xe0]),
      Buffer.alloc(16, 0x00),
    ]);
    const result = await service.saveImage(jpegBytes, 'image/jpeg', 'acc-1');
    expect(result.url).toMatch(/\.jpg$/);
  });

  it('fallo de escritura → error propagado sin estado parcial (US-07-01-AC-04, SEC-D06)', async () => {
    const failingProvider = new LocalStorageProvider();
    jest
      .spyOn(failingProvider, 'save')
      .mockRejectedValue(new Error('volumen no disponible'));
    const failingService = new StorageService(failingProvider);
    await expect(
      failingService.saveImage(PNG_BYTES, 'image/png', 'acc-1'),
    ).rejects.toThrow('volumen no disponible');
  });
});
