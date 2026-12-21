import { Inject, Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { appConfig, type AppConfig } from '../../../config/index.js';
import { PrismaService } from '../../../database/prisma/prisma.service.js';
import { resolveRequestUser, type AuthenticatedRequest } from '../auth-user.js';

/**
 * Never blocks: a valid Bearer token sets `req.user`; a missing or invalid one leaves
 * `req.user` undefined so guests keep working (they just get the free part of the content).
 */
@Injectable()
export class OptionalJwtAuthGuard implements CanActivate {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(appConfig.KEY) private readonly config: AppConfig,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    request.user = (await resolveRequestUser(request, this.prisma, this.config)) ?? undefined;
    return true;
  }
}
