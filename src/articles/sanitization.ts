/**
 * backend/src/articles/sanitization.ts
 * Wrapper de sanitize-html (US-03-02-BE, CV-08, ADR-008): whitelist estándar
 * (p, br, strong, em, u, a[href], ul, ol, li, img[src,alt], h1-h6,
 * blockquote, code, pre). 100% del contenido se sanitiza antes de persistir
 * (KPI-01, NFR-05, RSK-02). Fallo de sanitización → error controlado sin
 * persistir (US-03-02-AC-03, SEC-01 fail closed).
 */
import { InternalServerErrorException } from '@nestjs/common';
import sanitizeHtml from 'sanitize-html';

/** Whitelist estándar del editor enriquecido (CV-08, OQ-289a868f/OQ-52dc6792). */
const SANITIZE_OPTIONS = {
  allowedTags: [
    'p', 'br', 'strong', 'em', 'u', 'a', 'ul', 'ol', 'li',
    'img', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote', 'code', 'pre',
  ],
  allowedAttributes: {
    a: ['href'],
    img: ['src', 'alt'],
  },
  allowedSchemes: ['http', 'https'],
};

/**
 * Sanitiza el contenido HTML del editor enriquecido con la whitelist CV-08.
 * Si la sanitización no está disponible (dependencia corrupta), lanza
 * InternalServerErrorException (CV-06) — el guardado falla controlado y
 * NUNCA se persiste contenido sin sanitizar (SEC-01, KPI-01).
 */
export function sanitizeArticleContent(content: string): string {
  try {
    // Fail closed (SEC-01): entrada no-string → la sanitización no puede
    // garantizar un resultado seguro → error controlado sin persistir.
    if (typeof content !== 'string') {
      throw new Error('contenido no sanitizable');
    }
    return sanitizeHtml(content, {
      allowedTags: SANITIZE_OPTIONS.allowedTags,
      allowedAttributes: SANITIZE_OPTIONS.allowedAttributes,
      allowedSchemes: SANITIZE_OPTIONS.allowedSchemes,
    });
  } catch {
    throw new InternalServerErrorException(
      'Ha ocurrido un error interno. Inténtelo de nuevo más tarde.',
    );
  }
}
