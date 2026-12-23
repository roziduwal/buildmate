import { BadRequestException, Injectable, type PipeTransform } from '@nestjs/common';
import type { z } from '@buildmate/validation';

@Injectable()
export class ZodValidationPipe<T> implements PipeTransform<unknown, T> {
  constructor(private readonly schema: z.ZodType<T>) {}

  transform(value: unknown): T {
    const result = this.schema.safeParse(value);
    if (!result.success) {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: 'Request validation failed.',
        details: result.error.issues.map((issue) => ({
          field: issue.path.join('.') || undefined,
          code: issue.code,
          message: issue.message,
        })),
      });
    }
    return result.data;
  }
}
