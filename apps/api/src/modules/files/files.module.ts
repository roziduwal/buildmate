import { Global, Module } from '@nestjs/common';
import { CloudinaryService } from './cloudinary.service.js';
import { FilesController } from './files.controller.js';
import { StorageService } from './storage.service.js';

@Global()
@Module({
  controllers: [FilesController],
  providers: [StorageService, CloudinaryService],
  exports: [StorageService, CloudinaryService],
})
export class FilesModule {}
