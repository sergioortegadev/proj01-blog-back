/**
 * backend/src/notifications/dto/mark-read.dto.ts
 * DTO de las rutas de marcar leídas (US-05-04-BE, CV-10). Vacío por diseño:
 * las rutas NO aceptan body con recipient (SEC-02) — el destinatario SIEMPRE
 * es request.user.id del JWT; el id de notificación va en el path.
 */
export class MarkReadDto {}
