import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { map, type Observable } from 'rxjs';
import type { ApiResponse } from '@buildmate/shared-types';
import type { RequestWithContext } from '../middleware/request-id.middleware.js';

function isAlreadyEnveloped(value: unknown): value is ApiResponse<unknown> {
  return (
    typeof value === 'object' &&
    value !== null &&
    'data' in value &&
    'meta' in value &&
    typeof (value as { meta?: unknown }).meta === 'object'
  );
}

@Injectable()
export class ResponseEnvelopeInterceptor<T>
  implements NestInterceptor<T, ApiResponse<T> | ApiResponse<unknown>>
{
  intercept(
    context: ExecutionContext,
    next: CallHandler<T>,
  ): Observable<ApiResponse<T> | ApiResponse<unknown>> {
    const req = context.switchToHttp().getRequest<RequestWithContext>();
    const requestId = req.requestId ?? 'unknown';

    return next.handle().pipe(
      map((payload) => {
        if (isAlreadyEnveloped(payload)) {
          return {
            ...payload,
            meta: {
              ...payload.meta,
              requestId,
            },
          };
        }

        return {
          data: payload,
          meta: { requestId },
        };
      }),
    );
  }
}
