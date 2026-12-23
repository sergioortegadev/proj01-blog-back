/**
 * backend/src/mongoose.config.ts — conexión Mongoose vía MONGODB_URI (ADR-005, DEP-01).
 * Error de conexión controlado, sin exponer detalles internos (CV-19).
 */
import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

export const MONGODB_URI_ENV = 'MONGODB_URI';

@Module({
  imports: [
    MongooseModule.forRootAsync({
      useFactory: () => ({
        uri: process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/blog',
        // Fallo claro y controlado si la BD no está disponible (US-08-01-AC-03):
        // la app arranca sin bloquearse por la BD (lazyConnection: la conexión
        // se establece en diferido); el error de conexión se gestiona en el
        // filtro global sin exponer detalles internos (CV-19).
        serverSelectionTimeoutMS: 10000,
        // No bloquear el arranque del API si la BD no responde (US-08-02-AC-02:
        // los módulos no afectados siguen sirviendo)
        lazyConnection: true,
      }),
    }),
  ],
})
export class MongooseConfigModule {}
