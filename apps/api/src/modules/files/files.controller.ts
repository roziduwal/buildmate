import { Controller, Get, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { Public } from '../../common/decorators/auth.decorators.js';
import { StorageService } from './storage.service.js';

@Controller('files')
export class FilesController {
  constructor(private readonly storageService: StorageService) {}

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
