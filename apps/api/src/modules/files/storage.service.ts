import { createHash, createHmac, randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { constantTimeEqualHex } from '../../common/security/crypto.utils.js';
import type { EnvConfig } from '../../config/env.schema.js';

export interface StoredFileResult {
  storageKey: string;
  mimeType: string;
  sizeBytes: number;
  checksumSha256: string;
}

const MAX_PRIVATE_FILE_BYTES = 10 * 1024 * 1024; // 10 MiB

/**
 * Validates file signature (magic bytes) so renamed executables or SVG/XSS scripts are rejected.
 */
function detectAllowedMime(buffer: Buffer): 'application/pdf' | 'image/jpeg' | 'image/png' | 'image/webp' | null {
  if (buffer.length >= 5 && buffer.subarray(0, 5).toString('ascii') === '%PDF-') {
    return 'application/pdf';
  }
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
export class StorageService {
  private readonly privateRoot: string;
  private readonly signingSecret: string;

  constructor(private readonly configService: ConfigService<EnvConfig, true>) {
    // Kept outside public web root; S3/MinIO adapter can replace this behind the same interface.
    // On serverless platforms (e.g., Vercel), the deployment directory is read-only so use /tmp.
    this.privateRoot = process.env.VERCEL
      ? resolve('/tmp', 'buildmate-storage', 'private')
      : resolve(process.cwd(), 'storage', 'private');
    this.signingSecret = this.configService.get('JWT_ACCESS_SECRET', { infer: true });
  }

  private safeResolve(storageKey: string): string {
    const cleaned = storageKey.replace(/\\/g, '/').replace(/^\/+/, '');
    if (cleaned.includes('..') || !/^[a-zA-Z0-9/_.-]+$/.test(cleaned)) {
      throw new BadRequestException({ code: 'INVALID_STORAGE_KEY', message: 'Invalid storage key.' });
    }
    const target = resolve(this.privateRoot, cleaned);
    if (!target.startsWith(this.privateRoot)) {
      throw new BadRequestException({ code: 'INVALID_STORAGE_KEY', message: 'Invalid storage key.' });
    }
    return target;
  }

  async savePrivateFile(folder: string, buffer: Buffer): Promise<StoredFileResult> {
    if (!buffer || buffer.length === 0) {
      throw new BadRequestException({ code: 'EMPTY_FILE', message: 'Uploaded file is empty.' });
    }
    if (buffer.length > MAX_PRIVATE_FILE_BYTES) {
      throw new BadRequestException({
        code: 'FILE_TOO_LARGE',
        message: 'File exceeds the 10 MB limit.',
      });
    }

    const detectedMime = detectAllowedMime(buffer);
    if (!detectedMime) {
      throw new BadRequestException({
        code: 'UNSUPPORTED_FILE_TYPE',
        message: 'Only valid PDF, JPEG, PNG, or WebP files are allowed.',
      });
    }

    const ext =
      detectedMime === 'application/pdf'
        ? 'pdf'
        : detectedMime === 'image/jpeg'
          ? 'jpg'
          : detectedMime === 'image/png'
            ? 'png'
            : 'webp';

    const safeFolder = folder.replace(/[^a-zA-Z0-9/_-]/g, '');
    const storageKey = join(safeFolder, `${randomUUID()}.${ext}`).replace(/\\/g, '/');
    const diskPath = this.safeResolve(storageKey);

    await mkdir(dirname(diskPath), { recursive: true });
    await writeFile(diskPath, buffer);

    const checksumSha256 = createHash('sha256').update(buffer).digest('hex');
    return {
      storageKey,
      mimeType: detectedMime,
      sizeBytes: buffer.length,
      checksumSha256,
    };
  }

  createSignedDownloadUrl(storageKey: string, ttlSeconds = 300): { url: string; expiresAt: string } {
    const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
    const sig = createHmac('sha256', this.signingSecret)
      .update(`${storageKey}:${exp}`, 'utf8')
      .digest('hex');

    const encodedKey = encodeURIComponent(storageKey);
    return {
      url: `/api/v1/files/private?key=${encodedKey}&exp=${exp}&sig=${sig}`,
      expiresAt: new Date(exp * 1000).toISOString(),
    };
  }

  async readSignedPrivateFile(
    storageKey: string,
    expRaw: string,
    sig: string,
  ): Promise<{ buffer: Buffer; mimeType: string }> {
    const exp = Number(expRaw);
    if (!Number.isInteger(exp) || exp < Math.floor(Date.now() / 1000)) {
      throw new ForbiddenException({
        code: 'SIGNED_URL_EXPIRED',
        message: 'Download link has expired.',
      });
    }

    const expectedSig = createHmac('sha256', this.signingSecret)
      .update(`${storageKey}:${exp}`, 'utf8')
      .digest('hex');
    if (!constantTimeEqualHex(expectedSig, sig)) {
      throw new ForbiddenException({
        code: 'INVALID_SIGNATURE',
        message: 'Invalid download signature.',
      });
    }

    const diskPath = this.safeResolve(storageKey);
    let buffer: Buffer;
    try {
      buffer = await readFile(diskPath);
    } catch {
      throw new NotFoundException({ code: 'FILE_NOT_FOUND', message: 'File not found.' });
    }

    const mimeType = detectAllowedMime(buffer) ?? 'application/octet-stream';
    return { buffer, mimeType };
  }
}
