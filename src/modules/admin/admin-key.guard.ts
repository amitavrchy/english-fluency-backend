import { createHash, timingSafeEqual } from 'node:crypto';
import {
  Inject,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import type { Request } from 'express';
import { ERROR_CODES } from '../../common/constants/error-codes.js';
import { appConfig, type AppConfig } from '../../config/index.js';

const digest = (value: string) => createHash('sha256').update(value).digest();

/**
 * Constant-time comparison on hashes, so neither content nor length leaks through timing.
 * False when no key is configured.
 */
export function isValidAdminKey(header: string | string[] | undefined, expected: string | undefined): boolean {
  const provided = Array.isArray(header) ? header[0] : header;
  return Boolean(expected && provided && timingSafeEqual(digest(provided), digest(expected)));
}

/**
 * Protects the content admin API with a shared key in the `x-admin-key` header.
 * Key-only variant; the admin API now uses AdminAuthGuard (ADMIN sign-in or this key).
 */
@Injectable()
export class AdminKeyGuard implements CanActivate {
  constructor(@Inject(appConfig.KEY) private readonly config: AppConfig) {}

  canActivate(context: ExecutionContext): boolean {
    const expected = this.config.adminApiKey;
    if (!expected) {
      throw new ServiceUnavailableException({
        code: ERROR_CODES.SERVICE_UNAVAILABLE,
        message: 'The admin API is disabled. Set ADMIN_API_KEY on the server to enable it.',
      });
    }
    const header = context.switchToHttp().getRequest<Request>().headers['x-admin-key'];
    if (!isValidAdminKey(header, expected)) {
      throw new UnauthorizedException({ code: ERROR_CODES.UNAUTHORIZED, message: 'Invalid admin key' });
    }
    return true;
  }
}
