/**
 * backend/src/storage/storage.constants.ts
 * Constantes compartidas de Storage (BC-06): whitelist MIME (CV-P05,
 * OQ-168e5421), límite 2 MB (CV-P04, LIT-08) y firmas de magic bytes
 * (FR-23-AC-03, REC-04, OQ-a046c8a2).
 */
export const MIME_WHITELIST = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
] as const;

export type AllowedMimetype = (typeof MIME_WHITELIST)[number];

/** Límite de tamaño 2 MB en bytes exactos (LIT-08, CV-P04). */
export const MAX_IMAGE_BYTES = 2_097_152;

/** Extensiones derivadas del mimetype de la whitelist (CV-P05). */
export const MIME_EXTENSIONS: Record<AllowedMimetype, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

/**
 * Verificación de magic bytes (FR-23-AC-03, SEC-RSK-01): el contenido del
 * buffer debe coincidir con la firma del mimetype declarado.
 * - JPEG: FF D8 FF
 * - PNG: 89 50 4E 47
 * - GIF: 47 49 46 38 (GIF87a/GIF89a)
 * - WEBP: RIFF....WEBP
 */
export function verifyMagicBytes(buffer: Buffer, mimetype: string): boolean {
  if (!buffer || buffer.length < 12) return false;
  switch (mimetype) {
    case 'image/jpeg':
      return (
        buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff
      );
    case 'image/png':
      return (
        buffer[0] === 0x89 &&
        buffer[1] === 0x50 &&
        buffer[2] === 0x4e &&
        buffer[3] === 0x47
      );
    case 'image/gif':
      return (
        buffer[0] === 0x47 &&
        buffer[1] === 0x49 &&
        buffer[2] === 0x46 &&
        buffer[3] === 0x38
      );
    case 'image/webp':
      return (
        buffer.toString('ascii', 0, 4) === 'RIFF' &&
        buffer.toString('ascii', 8, 12) === 'WEBP'
      );
    default:
      return false;
  }
}
