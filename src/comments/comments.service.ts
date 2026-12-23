/**
 * backend/src/comments/comments.service.ts
 * CommentsService (BC-04, US-05-01-BE): API de likes sobre artículos
 * Published con garantía 1 like por usuario (colección intermedia + índice
 * único {user, article} — CV-03, INV-01, ASM-04/OQ-2367b845) y contador
 * likeCount derivado por countDocuments (CV-04, OQ-b24f21e4 — sin campo
 * persistido en Article). Validación de artículo: 404 inexistente / 400 no
 * Published con mensaje genérico en español (CV-05, OQ-752816d7). Errores
 * RFC 7807 en español sin stack/queries (CV-10).
 * Patrón: backend/src/taxonomies/taxonomies.service.ts (E11000 → 409).
 */
import {
  BadRequestException,
  ConflictException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Model } from 'mongoose';

import { Article, type ArticleDocument } from '../articles/schemas/article.schema';
import { sanitizeArticleContent } from '../articles/sanitization';
import { Comment, type CommentDocument } from './schemas/comment.schema';
import { Favorite, type FavoriteDocument } from './schemas/favorite.schema';
import { Like, type LikeDocument } from './schemas/like.schema';
import type { CreateCommentDto } from './dto/create-comment.dto';
import type { ReplyAsModeratorDto } from './dto/moderate-comment.dto';

/** Literal de estado Published (LIT-03, CV-02): interacciones solo sobre Published (INV-02). */
const STATUS_PUBLISHED = 'Published' as const;

/** Nombre del evento in-process de comentario creado (CV-08, ADR-004). */
export const COMMENT_CREATED_EVENT = 'CommentCreated' as const;

@Injectable()
export class CommentsService {
  constructor(
    @InjectModel(Article.name)
    private readonly articleModel: Model<ArticleDocument>,
    @InjectModel(Like.name)
    private readonly likeModel: Model<LikeDocument>,
    @InjectModel(Favorite.name)
    private readonly favoriteModel: Model<FavoriteDocument>,
    @InjectModel(Comment.name)
    private readonly commentModel: Model<CommentDocument>,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  /**
   * Valida que el artículo exista (isActive=true) y esté Published (INV-02).
   * 404 si no existe (no revela estados internos); 400 BadRequestException
   * genérico en español si no Published (CV-05, OQ-752816d7). Helper privado
   * reutilizable por favoritos (phase_2) y comentarios (phase_3).
   */
  private async assertArticlePublished(articleId: string): Promise<void> {
    try {
      const article = await this.articleModel
        .findOne({ _id: articleId, isActive: true })
        .exec();
      if (!article) {
        throw new NotFoundException('Artículo no encontrado');
      }
      if (article.status !== STATUS_PUBLISHED) {
        // Mensaje genérico: no revela estados internos (CV-05, OQ-752816d7)
        throw new BadRequestException(
          'La operación no está permitida sobre este artículo',
        );
      }
    } catch (error) {
      if (
        error instanceof NotFoundException ||
        error instanceof BadRequestException
      ) {
        throw error;
      }
      // BD no responde (lazyConnection) → error controlado (US-05-01-AC-05)
      throw new InternalServerErrorException(
        'Ha ocurrido un error interno. Inténtelo de nuevo más tarde.',
      );
    }
  }

  /**
   * Registra el like del usuario sobre un artículo Published (US-05-01-BE).
   * Duplicado (E11000 del índice único CV-03) → 409 en español (RSK-05-01).
   * Devuelve likeCount derivado por countDocuments (CV-04) — nunca campo
   * persistido (sin contador inconsistente, US-05-01-AC-05).
   */
  async addLike(userId: string, articleId: string): Promise<{ likeCount: number }> {
    await this.assertArticlePublished(articleId);
    try {
      await this.likeModel.create({ user: userId, article: articleId });
    } catch (error) {
      if (
        typeof error === 'object' &&
        error !== null &&
        (error as { code?: number }).code === 11000
      ) {
        throw new ConflictException('Ya has dado like a este artículo');
      }
      // BD no responde → error controlado sin contador parcial (US-05-01-AC-05)
      throw new InternalServerErrorException(
        'Ha ocurrido un error interno. Inténtelo de nuevo más tarde.',
      );
    }
    const likeCount = await this.likeModel
      .countDocuments({ article: articleId })
      .exec();
    return { likeCount };
  }

  /**
   * Elimina el like del usuario sobre un artículo. Sin like previo → 404
   * (CV-05). Devuelve likeCount derivado tras la eliminación (FR-11-AC-02).
   */
  async removeLike(userId: string, articleId: string): Promise<{ likeCount: number }> {
    try {
      const result = await this.likeModel
        .deleteOne({ user: userId, article: articleId })
        .exec();
      if (result.deletedCount === 0) {
        throw new NotFoundException('No has dado like a este artículo');
      }
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw error;
      }
      throw new InternalServerErrorException(
        'Ha ocurrido un error interno. Inténtelo de nuevo más tarde.',
      );
    }
    const likeCount = await this.likeModel
      .countDocuments({ article: articleId })
      .exec();
    return { likeCount };
  }

  /**
   * Guarda el favorito del usuario sobre un artículo Published
   * (US-05-02-BE). Duplicado (E11000, CV-03) → 409 en español.
   */
  async addFavorite(userId: string, articleId: string): Promise<{ favoritoCreado: boolean }> {
    await this.assertArticlePublished(articleId);
    try {
      await this.favoriteModel.create({ user: userId, article: articleId });
    } catch (error) {
      if (
        typeof error === 'object' &&
        error !== null &&
        (error as { code?: number }).code === 11000
      ) {
        throw new ConflictException('Ya está en tus favoritos');
      }
      // BD no responde → error controlado (US-05-02-AC-04)
      throw new InternalServerErrorException(
        'Ha ocurrido un error interno. Inténtelo de nuevo más tarde.',
      );
    }
    return { favoritoCreado: true };
  }

  /**
   * Elimina el favorito del usuario. Sin favorito previo → 404 (CV-05).
   * El documento favorito persiste aunque el artículo cambie de estado
   * (FR-12-AC-02): el filtrado INV-03 se aplica en la lectura.
   */
  async removeFavorite(userId: string, articleId: string): Promise<{ favoritoEliminado: boolean }> {
    try {
      const result = await this.favoriteModel
        .deleteOne({ user: userId, article: articleId })
        .exec();
      if (result.deletedCount === 0) {
        throw new NotFoundException('No está en tus favoritos');
      }
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw error;
      }
      throw new InternalServerErrorException(
        'Ha ocurrido un error interno. Inténtelo de nuevo más tarde.',
      );
    }
    return { favoritoEliminado: true };
  }

  /**
   * Lista paginada de favoritos del usuario (US-05-02-BE, CV-07,
   * OQ-f309278c): artículos completos con populate de Article filtrando
   * status='Published' + isActive=true EN LA QUERY (INV-03, ARCH-09) — el
   * filtrado por estado se evalúa en CADA lectura, no se cachea visibilidad.
   * Un favorito cuyo artículo pasa a Archived deja de mostrarse pero el
   * documento favorito persiste (FR-12-AC-02). Paginación page/limit
   * (patrón ADR-006, CV-07).
   */
  async listFavorites(
    userId: string,
    page: number,
    limit: number,
  ): Promise<{ items: any[]; total: number; page: number; limit: number }> {
    try {
      const safeLimit = Math.min(Math.max(1, limit), 100); // CV-18: máximo 100
      const safePage = Math.max(1, page);
      const filter = { user: userId };
      const [docs, total] = await Promise.all([
        this.favoriteModel
          .find(filter)
          .sort({ createdAt: -1 })
          .skip((safePage - 1) * safeLimit)
          .limit(safeLimit)
          .populate({
            path: 'article',
            match: { status: STATUS_PUBLISHED, isActive: true },
          })
          .exec(),
        this.favoriteModel.countDocuments(filter).exec(),
      ]);
      // INV-03: favoritos cuyo populate no pasó el filtro (Archived/eliminado)
      // se excluyen del listado; el documento favorito persiste (FR-12-AC-02).
      const items = docs
        .map((fav: { article: unknown }) => fav.article)
        .filter((article: unknown) => article !== null);
      return { items, total, page: safePage, limit: safeLimit };
    } catch {
      // BD no responde → error controlado sin lista inconsistente (US-05-02-AC-04)
      throw new InternalServerErrorException(
        'Ha ocurrido un error interno. Inténtelo de nuevo más tarde.',
      );
    }
  }

  /**
   * Crea un comentario de forma inmediata sin aprobación previa
   * (US-05-03-BE, FR-13-AC-01, INV-05). Sanitización XSS OBLIGATORIA de
   * content antes de persistir (SEC-03, CV-12, ADR-008) reutilizando
   * sanitizeArticleContent como función pura importada — CommentsModule NO
   * importa ArticlesModule (CV-19b, ASM-01/OQ-17bef53b). parentComment: solo
   * comentarios activos del mismo artículo (ASM-S5-02b, INV-06). Emite el
   * evento in-process CommentCreated (CV-08, ADR-004, OQ-673eb53e); el
   * handler de notificaciones llega en US-05-04-BE.
   */
  async createComment(userId: string, dto: CreateCommentDto): Promise<CommentDocument> {
    // Contenido vacío o solo espacios → 400 (US-05-03-AC-04)
    if (!dto.content || dto.content.trim().length === 0) {
      throw new BadRequestException('El contenido del comentario no puede estar vacío');
    }
    await this.assertArticlePublished(dto.articleId);
    let parentCommentId: string | null = null;
    if (dto.parentComment) {
      try {
        const parent = await this.commentModel
          .findOne({ _id: dto.parentComment, isActive: true })
          .exec();
        // parentComment inexistente, inactivo o de otro artículo → 400 (INV-06)
        if (!parent || parent.article !== dto.articleId) {
          throw new BadRequestException('El comentario padre no es válido');
        }
        parentCommentId = dto.parentComment;
      } catch (error) {
        if (error instanceof BadRequestException) {
          throw error;
        }
        throw new InternalServerErrorException(
          'Ha ocurrido un error interno. Inténtelo de nuevo más tarde.',
        );
      }
    }
    let doc: CommentDocument;
    try {
      // Sanitización XSS OBLIGATORIA antes de persistir (SEC-03, CV-12, RSK-01-01)
      doc = await this.commentModel.create({
        article: dto.articleId,
        author: userId,
        content: sanitizeArticleContent(dto.content),
        parentComment: parentCommentId ?? null,
        isActive: true,
      });
    } catch {
      // BD no responde → error controlado sin comentarios parciales (US-05-03-AC-05)
      throw new InternalServerErrorException(
        'Ha ocurrido un error interno. Inténtelo de nuevo más tarde.',
      );
    }
    // Evento in-process CommentCreated (CV-08, ADR-004): payload mínimo sin
    // contenido del comentario (SEC-05 — no loggear payloads, CV-16).
    this.eventEmitter.emit(COMMENT_CREATED_EVENT, {
      commentId: String(doc._id),
      articleId: dto.articleId,
      authorId: userId,
    });
    return doc;
  }

  /**
   * Lista plana de comentarios activos de un artículo ordenada por createdAt
   * ascendente con parentComment incluido (US-05-03-BE, CV-06,
   * OQ-cc1afaa9): solo isActive=true; el árbol lo compone el FE.
   */
  async listComments(articleId: string): Promise<CommentDocument[]> {
    try {
      return await this.commentModel
        .find({ article: articleId, isActive: true })
        .sort({ createdAt: 1 })
        .exec();
    } catch {
      // BD no responde → error controlado sin comentarios parciales (US-05-03-AC-05)
      throw new InternalServerErrorException(
        'Ha ocurrido un error interno. Inténtelo de nuevo más tarde.',
      );
    }
  }

  /**
   * Responde como moderador (US-04-04-BE, CV-11): Author/Editor/Admin
   * responde a un comentario de CUALQUIER artículo (US-04-04-AC-01) — la
   * respuesta es un comentario normal del agregado Comment con parentComment
   * (ASM-S6-04), no una entidad ModerationAction persistida. Reutiliza la
   * validación de hilo de createComment (parentComment activo del mismo
   * artículo — INV-06) y la sanitización XSS obligatoria (SEC-06, CV-12).
   * Emite CommentCreated (CV-05) con el payload mínimo: el handler de
   * notificaciones de US-05-04-BE notifica según INV-08 — no se notifica al
   * autor del comentario respondido (OQ-64457448).
   */
  async replyAsModerator(
    moderatorId: string,
    commentId: string,
    dto: ReplyAsModeratorDto,
  ): Promise<CommentDocument> {
    // Contenido vacío o solo espacios → 400 (US-04-04-AC-03)
    if (!dto.content || dto.content.trim().length === 0) {
      throw new BadRequestException('El contenido del comentario no puede estar vacío');
    }
    let parent: CommentDocument | null;
    try {
      parent = await this.commentModel
        .findOne({ _id: commentId, isActive: true })
        .exec();
    } catch {
      // BD no responde → error controlado (US-04-04-AC-04)
      throw new InternalServerErrorException(
        'Ha ocurrido un error interno. Inténtelo de nuevo más tarde.',
      );
    }
    // Comentario padre inexistente, inactivo o de otro artículo → 400 (INV-06)
    if (!parent || parent.article !== dto.articleId) {
      throw new BadRequestException('El comentario padre no es válido');
    }
    let doc: CommentDocument;
    try {
      // Sanitización XSS OBLIGATORIA antes de persistir (SEC-06, CV-12)
      doc = await this.commentModel.create({
        article: dto.articleId,
        author: moderatorId,
        content: sanitizeArticleContent(dto.content),
        parentComment: commentId,
        isActive: true,
      });
    } catch {
      // BD no responde → error controlado sin comentarios parciales (US-04-04-AC-04)
      throw new InternalServerErrorException(
        'Ha ocurrido un error interno. Inténtelo de nuevo más tarde.',
      );
    }
    // Evento in-process CommentCreated (CV-05): payload mínimo sin contenido
    // del comentario (CV-16); el handler de phase_1 notifica según INV-08
    // (OQ-64457448 — sin notificación al autor del comentario respondido).
    this.eventEmitter.emit(COMMENT_CREATED_EVENT, {
      commentId: String(doc._id),
      articleId: dto.articleId,
      authorId: moderatorId,
    });
    return doc;
  }

  /**
   * Soft delete de un comentario (US-04-04-BE, INV-07): isActive=false,
   * NUNCA deleteOne — el hilo se preserva (las respuestas mantienen
   * parentComment). Idempotente en fallo: matched 0 (inexistente o ya
   * eliminado) → 404, sin doble eliminación.
   */
  async softDelete(commentId: string): Promise<{ deleted: true }> {
    try {
      const result = await this.commentModel
        .updateOne(
          { _id: commentId, isActive: true },
          { isActive: false },
        )
        .exec();
      if (result.matchedCount === 0) {
        throw new NotFoundException('Comentario no encontrado');
      }
      return { deleted: true };
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw error;
      }
      // BD no responde → error controlado sin estado inconsistente (US-04-04-AC-04)
      throw new InternalServerErrorException(
        'Ha ocurrido un error interno. Inténtelo de nuevo más tarde.',
      );
    }
  }
}
