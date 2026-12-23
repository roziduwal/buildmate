import { createHash } from 'node:crypto';
import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { EnvConfig } from '../../config/env.schema.js';

export interface CloudinaryUploadResult {
  url: string;
  publicId: string;
  width: number;
  height: number;
  format: string;
  bytes: number;
}

const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MiB
const ALLOWED_FOLDERS = new Set(['products', 'categories', 'brands', 'stores']);

function detectAllowedImageMime(buffer: Buffer): 'image/jpeg' | 'image/png' | 'image/webp' | null {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'image/png';
  }
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  return null;
}

@Injectable()
export class CloudinaryService {
  private readonly cloudName: string;
  private readonly apiKey: string;
  private readonly apiSecret: string;

  constructor(private readonly configService: ConfigService<EnvConfig, true>) {
    this.cloudName = this.configService.get('CLOUDINARY_CLOUD_NAME', { infer: true })?.trim() ?? '';
    this.apiKey = this.configService.get('CLOUDINARY_API_KEY', { infer: true })?.trim() ?? '';
    this.apiSecret = this.configService.get('CLOUDINARY_API_SECRET', { infer: true })?.trim() ?? '';
  }

  private ensureConfigured(): void {
    if (!this.cloudName || !this.apiKey || !this.apiSecret) {
      throw new ServiceUnavailableException({
        code: 'CLOUDINARY_NOT_CONFIGURED',
        message:
          'Cloudinary is not configured. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET.',
      });
    }
  }

  async uploadImage(
    file: { buffer: Buffer; originalname: string },
    requestedFolder = 'products',
  ): Promise<CloudinaryUploadResult> {
    this.ensureConfigured();

    if (!file?.buffer || file.buffer.length === 0) {
      throw new BadRequestException({ code: 'EMPTY_FILE', message: 'Uploaded image is empty.' });
    }
    if (file.buffer.length > MAX_IMAGE_BYTES) {
      throw new BadRequestException({
        code: 'FILE_TOO_LARGE',
        message: 'Image exceeds maximum allowed size of 10 MB.',
      });
    }

    const mimeType = detectAllowedImageMime(file.buffer);
    if (!mimeType) {
      throw new BadRequestException({
        code: 'UNSUPPORTED_IMAGE_TYPE',
        message: 'Only valid JPEG, PNG, and WebP images are accepted.',
      });
    }

    const safeFolder = ALLOWED_FOLDERS.has(requestedFolder) ? requestedFolder : 'products';
    const folder = `buildmate/${safeFolder}`;
    const timestamp = Math.floor(Date.now() / 1000).toString();
    const signaturePayload = `folder=${folder}&timestamp=${timestamp}${this.apiSecret}`;
    const signature = createHash('sha1').update(signaturePayload).digest('hex');

    const formData = new FormData();
    const blob = new Blob([new Uint8Array(file.buffer)], { type: mimeType });
    formData.append('file', blob, file.originalname || 'upload.jpg');
    formData.append('api_key', this.apiKey);
    formData.append('timestamp', timestamp);
    formData.append('folder', folder);
    formData.append('signature', signature);

    const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(this.cloudName)}/image/upload`;
    const response = (await fetch(endpoint, { method: 'POST', body: formData })) as unknown as {
      ok: boolean;
      json: () => Promise<unknown>;
    };

    if (!response.ok) {
      let errMessage = 'Cloudinary upload failed.';
      try {
        const body = (await response.json()) as { error?: { message?: string } };
        if (body.error?.message) errMessage = body.error.message;
      } catch {
        // ignore JSON parse failure
      }
      throw new InternalServerErrorException({
        code: 'CLOUDINARY_UPLOAD_FAILED',
        message: errMessage,
      });
    }

    const payload = (await response.json()) as {
      secure_url: string;
      public_id: string;
      width: number;
      height: number;
      format: string;
      bytes: number;
    };

    return {
      url: payload.secure_url,
      publicId: payload.public_id,
      width: payload.width,
      height: payload.height,
      format: payload.format,
      bytes: payload.bytes,
    };
  }
}
