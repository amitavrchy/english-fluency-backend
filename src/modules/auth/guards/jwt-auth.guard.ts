import { Inject, Injectable, UnauthorizedException, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { ERROR_CODES } from '../../../common/constants/error-codes.js';
import { appConfig, type AppConfig } from '../../../config/index.js';
import { PrismaService } from '../../../database/prisma/prisma.service.js';
import { resolveRequestUser, type AuthenticatedRequest } from '../auth-user.js';

/** Requires `Authorization: Bearer <token>` for an active user; sets `req.user`. */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(appConfig.KEY) private readonly config: AppConfig,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const user = await resolveRequestUser(request, this.prisma, this.config);
    if (!user) {
      throw new UnauthorizedException({ code: ERROR_CODES.UNAUTHORIZED, message: 'Please sign in to continue' });
    }
    request.user = user;
    return true;
  }
}
