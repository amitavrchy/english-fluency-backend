import type { Request } from 'express';
import type { AppConfig } from '../../config/index.js';
import type { PrismaService } from '../../database/prisma/prisma.service.js';
import { isProActive } from '../../common/utils/content-gating.js';
import { bearerToken, verifyAccessToken } from './jwt.js';

/** Columns loaded for the signed-in user on every authenticated request. */
export const AUTH_USER_SELECT = {
  id: true,
  email: true,
  name: true,
  role: true,
  membershipTier: true,
  membershipExpiresAt: true,
  isActive: true,
} as const;

export interface AuthUser {
  id: string;
  email: string | null;
  name: string;
  role: 'LEARNER' | 'EDITOR' | 'ADMIN';
  membershipTier: 'FREE' | 'PRO';
  membershipExpiresAt: Date | null;
  isActive: boolean;
}

export type AuthenticatedRequest = Request & { user?: AuthUser };

/** The user as returned to clients. */
export function toPublicUser(user: Omit<AuthUser, 'isActive'>) {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    membershipTier: user.membershipTier,
    membershipExpiresAt: user.membershipExpiresAt,
    isProActive: isProActive(user),
  };
}

export type PublicUser = ReturnType<typeof toPublicUser>;

/**
 * Verifies the Bearer token and loads the user fresh from the database, so membership changes
 * (e.g. a Pro approval) apply on the next request without signing in again.
 * Returns null when there is no token, it is invalid/expired, or the user is gone or deactivated.
 */
export async function resolveRequestUser(
  request: Request,
  prisma: PrismaService,
  config: AppConfig,
): Promise<AuthUser | null> {
  const token = bearerToken(request.headers.authorization);
  if (!token) return null;
  const payload = verifyAccessToken(token, config.jwt.accessSecret);
  if (!payload) return null;
  const user = await prisma.user.findUnique({ where: { id: payload.sub }, select: AUTH_USER_SELECT });
  return user?.isActive ? user : null;
}
