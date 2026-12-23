import {
  BadRequestException,
  Controller,
  Get,
  Post,
  Query,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { Public } from '../../common/decorators/auth.decorators.js';
import { CloudinaryService } from './cloudinary.service.js';
import { StorageService } from './storage.service.js';

@Controller('files')
export class FilesController {
  constructor(
    private readonly storageService: StorageService,
    private readonly cloudinaryService: CloudinaryService,
  ) {}

  @Post('images')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 10 * 1024 * 1024 } }))
  uploadImage(
    @UploadedFile() file: { buffer: Buffer; originalname: string } | undefined,
    @Query('folder') folder?: string,
  ) {
    if (!file) {
      throw new BadRequestException({ code: 'FILE_REQUIRED', message: 'An image file is required.' });
    }
    return this.cloudinaryService.uploadImage(file, folder ?? 'products');
  }

  @Public()
  @Get('private')
  async downloadPrivate(
    @Query('key') key: string,
    @Query('exp') exp: string,
    @Query('sig') sig: string,
    @Res() res: Response,
  ) {
    const { buffer, mimeType } = await this.storageService.readSignedPrivateFile(
      key ?? '',
      exp ?? '',
      sig ?? '',
    );
    res.setHeader('Content-Type', mimeType);
    res.setHeader('Content-Disposition', 'attachment');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(buffer);
  }
}
