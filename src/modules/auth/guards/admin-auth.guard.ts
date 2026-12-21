import {
  ForbiddenException,
  Inject,
  Injectable,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { ERROR_CODES } from '../../../common/constants/error-codes.js';
import { appConfig, type AppConfig } from '../../../config/index.js';
import { PrismaService } from '../../../database/prisma/prisma.service.js';
import { isValidAdminKey } from '../../admin/admin-key.guard.js';
import { resolveRequestUser, type AuthenticatedRequest } from '../auth-user.js';

/**
 * Admin API access: a Bearer token of an active ADMIN user (sets `req.user`), OR the shared
 * `x-admin-key` header when ADMIN_API_KEY is configured (for scripts; `req.user` stays unset).
 */
@Injectable()
export class AdminAuthGuard implements CanActivate {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(appConfig.KEY) private readonly config: AppConfig,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const user = await resolveRequestUser(request, this.prisma, this.config);
    if (user?.role === 'ADMIN') {
      request.user = user;
      return true;
    }
    if (isValidAdminKey(request.headers['x-admin-key'], this.config.adminApiKey)) return true;
    if (user) {
      throw new ForbiddenException({ code: ERROR_CODES.FORBIDDEN, message: 'Admin access only' });
    }
    throw new UnauthorizedException({
      code: ERROR_CODES.UNAUTHORIZED,
      message: 'Sign in as an admin or send a valid x-admin-key',
    });
  }
}
