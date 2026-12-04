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
 * Protects the content admin API with a shared key in the `x-admin-key` header.
 * A stopgap until the auth module lands (then: EDITOR/ADMIN roles on User).
 * Comparison is constant-time on hashes, so neither content nor length leaks through timing.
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
    const provided = Array.isArray(header) ? header[0] : header;
    if (!provided || !timingSafeEqual(digest(provided), digest(expected))) {
      throw new UnauthorizedException({ code: ERROR_CODES.UNAUTHORIZED, message: 'Invalid admin key' });
    }
    return true;
  }
}
