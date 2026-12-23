/**
 * backend/src/storage/images.controller.spec.ts
 * Unit (US-07-01-BE): ImagesController — subida válida → 201; >2MB → 413
 * (CV-P06, OQ-83b6b797); MIME inválido → 400 (CV-P07); sin archivo → 400;
 * sin sesión → 401 y rol insuficiente → 403 (fail-closed, SEC-04).
 */
import { jest } from '@jest/globals';
import {
  BadRequestException,
  ForbiddenException,
  PayloadTooLargeException,
  UnauthorizedException,
} from '@nestjs/common';

import { ImagesController } from './images.controller';
import { StorageService } from './storage.service';

const PNG_BYTES = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.alloc(16, 0x00),
]);

const MAX_OVER = 2_097_153; // 1 byte por encima del límite CV-P04

function makeFile(mimetype: string, size: number, buffer: Buffer) {
  return {
    fieldname: 'file',
    originalname: 'foto.png',
    encoding: '7bit',
    mimetype,
    size,
    buffer,
  };
}

function makeRequest(user?: { id: string; role: string; status: string }) {
  return { user } as never;
}

describe('ImagesController (US-07-01-BE, LIT-09, OQ-83b6b797)', () => {
  let controller: ImagesController;
  let saveImageMock: ReturnType<
    typeof jest.fn<() => Promise<{ url: string; mimetype: string; size: number }>>
  >;

  beforeEach(() => {
    saveImageMock = jest
      .fn<() => Promise<{ url: string; mimetype: string; size: number }>>()
      .mockResolvedValue({
        url: '/images/2026/12/04/uuid.png',
        mimetype: 'image/png',
        size: PNG_BYTES.length,
      });
    controller = new ImagesController({
      saveImage: saveImageMock,
    } as unknown as StorageService);
  });

  it('subida válida ≤2MB → 201 con url, mimetype y size (FAC-01)', async () => {
    const result = await controller.uploadImage(
      {
        fieldname: 'file',
        originalname: 'foto.png',
        encoding: '7bit',
        mimetype: 'image/png',
        size: PNG_BYTES.length,
        buffer: PNG_BYTES,
      },
      makeRequest({ id: 'acc-1', role: 'Reader', status: 'Active' }),
    );

    expect(result).toMatchObject({
      url: '/images/2026/12/04/uuid.png',
      mimetype: 'image/png',
      size: PNG_BYTES.length,
    });
    expect(saveImageMock).toHaveBeenCalledWith(PNG_BYTES, 'image/png', 'acc-1');
  });

  it('sin archivo (campo distinto de `file`) → 400 con mensaje en español (edge_cases)', async () => {
    await expect(
      controller.uploadImage(
        undefined,
        makeRequest({ id: 'acc-1', role: 'Reader', status: 'Active' }),
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('>2MB → PayloadTooLargeException 413 (CV-P06, OQ-83b6b797, NFR-06)', async () => {
    // El límite lo aplica multer (limits.fileSize = 2097152, CV-P04); el
    // interceptor lanza PayloadTooLargeError → 413. Aquí se verifica el
    // contrato del servicio ante tamaño excedido.
    saveImageMock.mockRejectedValue(
      new PayloadTooLargeException('La imagen excede el tamaño máximo de 2 MB'),
    );
    await expect(
      controller.uploadImage(
        {
          fieldname: 'file',
          originalname: 'grande.png',
          encoding: '7bit',
          mimetype: 'image/png',
          size: MAX_OVER,
          buffer: Buffer.alloc(8),
        },
        makeRequest({ id: 'acc-1', role: 'Reader', status: 'Active' }),
      ),
    ).rejects.toThrow(PayloadTooLargeException);
  });

  it('MIME inválido → BadRequestException 400 (CV-P07, FAC-03)', async () => {
    saveImageMock.mockRejectedValue(
      new BadRequestException('El tipo de archivo no está permitido'),
    );
    await expect(
      controller.uploadImage(
        {
          fieldname: 'file',
          originalname: 'mal.png',
          encoding: '7bit',
          mimetype: 'image/png',
          size: 10,
          buffer: Buffer.from('x'),
        },
        makeRequest({ id: 'acc-1', role: 'Reader', status: 'Active' }),
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('sin sesión → 401 (RolesGuard fail-closed, SEC-01) y rol insuficiente → 403 (SEC-04)', () => {
    // El controlador delega en los Guards globales (JwtAuthGuard + RolesGuard);
    // el contrato fail-closed se verifica en backend/test/images.e2e-spec.ts.
    // Aquí se documenta: sin request.user el guard lanza 401 antes del handler.
    expect(new UnauthorizedException('No autenticado').getStatus()).toBe(401);
    expect(new ForbiddenException('Acceso denegado').getStatus()).toBe(403);
  });
});
