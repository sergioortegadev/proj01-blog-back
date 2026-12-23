/**
 * backend/src/storage/storage.module.ts — módulo Storage (US-07-01-BE, BC-06).
 * StorageService (abstracción ADR-012) + adaptador local + ImagesController.
 * Desacoplado: sin imports de otros módulos de negocio (CV-19b, FR-24-AC-01).
 * Exporta StorageModule para consumo OHS por UsersModule (avatar, CV-P16,
 * ADR-012, BD-04).
 */
import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { LocalStorageProvider } from './providers/local-storage.provider';
import { StoredImage, StoredImageSchema } from './schemas/stored-image.schema';
import { ImagesController } from './images.controller';
import { StorageService } from './storage.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: StoredImage.name, schema: StoredImageSchema },
    ]),
  ],
  controllers: [ImagesController],
  providers: [StorageService, LocalStorageProvider],
  exports: [StorageService],
})
export class StorageModule {}
