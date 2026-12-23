/**
 * backend/src/common/filters/http-exception.filter.ts
 * Filtro de excepciones global: errores RFC 7807-style en español (CV-09),
 * sin detalles internos (stack, queries) (SEC-06, ADR-006).
 */
import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    const status =
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;

    // Nunca exponer stack, queries ni detalles internos (CV-09, CV-19, SEC-06)
    const body = {
      type: `https://blog.proj01.example/errors/${status}`,
      title: tituloPorEstado(status),
      status,
      detail: detallePorExcepcion(exception, status),
      instance: request?.url,
      timestamp: new Date().toISOString(),
    };

    if (status >= 500) {
      this.logger.error(
        `Error interno en ${request?.method} ${request?.url}: ${exception instanceof Error ? exception.message : 'desconocido'}`,
      );
    }

    response.status(status).json(body);
  }
}

function tituloPorEstado(status: number): string {
  switch (status) {
    case 400:
      return 'Solicitud inválida';
    case 401:
      return 'No autenticado';
    case 403:
      return 'Acceso denegado';
    case 404:
      return 'Recurso no encontrado';
    case 413:
      return 'Contenido demasiado grande';
    default:
      return 'Error interno del servidor';
  }
}

function detallePorExcepcion(exception: unknown, status: number): string {
  if (exception instanceof HttpException) {
    const respuesta = exception.getResponse();
    if (typeof respuesta === 'string') return respuesta;
    if (typeof respuesta === 'object' && respuesta !== null && 'message' in respuesta) {
      const mensaje = (respuesta as { message: string | string[] }).message;
      return Array.isArray(mensaje) ? mensaje.join('; ') : mensaje;
    }
  }
  // Sin detalles internos para errores 5xx (SEC-06)
  return status >= 500
    ? 'Ha ocurrido un error interno. Inténtelo de nuevo más tarde.'
    : 'Solicitud no válida.';
}
