import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { API_HEADERS } from '@buildmate/shared-constants';

export interface RequestWithContext extends Request {
  requestId?: string;
}

export function requestIdMiddleware(
  req: RequestWithContext,
  res: Response,
  next: NextFunction,
): void {
  const incoming = req.header(API_HEADERS.REQUEST_ID);
  const requestId =
    incoming && incoming.trim().length > 0 && incoming.length <= 128 ? incoming.trim() : randomUUID();

  req.requestId = requestId;
  res.setHeader(API_HEADERS.REQUEST_ID, requestId);
  next();
}
