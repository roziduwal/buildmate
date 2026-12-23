import type { ApiErrorDetail, ApiErrorResponse, ApiResponse } from '@buildmate/shared-types';

const DEFAULT_API_URL = 'http://localhost:4000/api/v1';

export function getApiBaseUrl(): string {
  return process.env.NEXT_PUBLIC_API_URL ?? DEFAULT_API_URL;
}

export class ApiClientError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly requestId?: string,
    public readonly details?: ApiErrorDetail[],
  ) {
    super(message);
    this.name = 'ApiClientError';
  }
}

export async function apiRequest<T>(
  path: string,
  init?: RequestInit,
): Promise<ApiResponse<T>> {
  const url = `${getApiBaseUrl()}${path.startsWith('/') ? path : `/${path}`}`;
  const headers = new Headers(init?.headers);
  if (!headers.has('Content-Type') && !(init?.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(url, {
    ...init,
    headers,
  });

  if (!response.ok) {
    let errorPayload: ApiErrorResponse | undefined;
    try {
      errorPayload = (await response.json()) as ApiErrorResponse;
    } catch {
      // Non-JSON error body; fall through to generic message.
    }

    throw new ApiClientError(
      response.status,
      errorPayload?.error.code ?? 'HTTP_ERROR',
      errorPayload?.error.message ?? `Request failed with status ${response.status}`,
      errorPayload?.error.requestId,
      errorPayload?.error.details,
    );
  }

  return (await response.json()) as ApiResponse<T>;
}
