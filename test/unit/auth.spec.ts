/* eslint-disable @typescript-eslint/require-await */
import { ConflictException, ForbiddenException, UnauthorizedException, type ExecutionContext } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { AppConfig } from '../../src/config/index.js';
import type { PrismaService } from '../../src/database/prisma/prisma.service.js';
import type { AuthUser } from '../../src/modules/auth/auth-user.js';
import { AuthService } from '../../src/modules/auth/auth.service.js';
import { AdminAuthGuard } from '../../src/modules/auth/guards/admin-auth.guard.js';
import { JwtAuthGuard } from '../../src/modules/auth/guards/jwt-auth.guard.js';
import { OptionalJwtAuthGuard } from '../../src/modules/auth/guards/optional-jwt-auth.guard.js';
import { signAccessToken, verifyAccessToken } from '../../src/modules/auth/jwt.js';
import { hashPassword } from '../../src/modules/auth/password.js';

const SECRET = 'j'.repeat(40);
const ADMIN_KEY = 'k'.repeat(40);
const config = { jwt: { accessSecret: SECRET, accessTtlSeconds: 3600 }, adminApiKey: ADMIN_KEY } as AppConfig;

const user = (overrides: Partial<AuthUser> = {}): AuthUser => ({
  id: 'u1',
  email: 'a@b.c',
  name: 'A',
  role: 'LEARNER',
  membershipTier: 'FREE',
  membershipExpiresAt: null,
  isActive: true,
  ...overrides,
});

const prismaWith = (row: AuthUser | null) =>
  ({ user: { findUnique: vi.fn(async () => row) } }) as unknown as PrismaService;

function context(headers: Record<string, string | undefined> = {}) {
  const request: { headers: Record<string, string | undefined>; user?: AuthUser } = { headers };
  const ctx = { switchToHttp: () => ({ getRequest: () => request }) } as unknown as ExecutionContext;
  return { ctx, request };
}
const bearer = (sub = 'u1', secret = SECRET) => ({ authorization: `Bearer ${signAccessToken({ sub }, secret, 60)}` });

describe('JwtAuthGuard', () => {
  it('attaches the fresh DB user for a valid token', async () => {
    const fresh = user({ membershipTier: 'PRO', membershipExpiresAt: new Date(Date.now() + 1e6) });
    const { ctx, request } = context(bearer());
    await expect(new JwtAuthGuard(prismaWith(fresh), config).canActivate(ctx)).resolves.toBe(true);
    expect(request.user).toBe(fresh);
  });

  it('401s without a token, with a bad token, or for a deactivated user', async () => {
    for (const [headers, row] of [
      [{}, user()],
      [bearer('u1', 'w'.repeat(40)), user()],
      [bearer(), user({ isActive: false })],
      [bearer(), null],
    ] as const) {
      const { ctx } = context(headers);
      await expect(new JwtAuthGuard(prismaWith(row), config).canActivate(ctx)).rejects.toBeInstanceOf(UnauthorizedException);
    }
  });
});

describe('OptionalJwtAuthGuard', () => {
  it('lets guests and invalid tokens through without a user', async () => {
    for (const headers of [{}, { authorization: 'Bearer garbage' }]) {
      const { ctx, request } = context(headers);
      await expect(new OptionalJwtAuthGuard(prismaWith(user()), config).canActivate(ctx)).resolves.toBe(true);
      expect(request.user).toBeUndefined();
    }
  });

  it('attaches the user for a valid token', async () => {
    const { ctx, request } = context(bearer());
    await new OptionalJwtAuthGuard(prismaWith(user()), config).canActivate(ctx);
    expect(request.user?.id).toBe('u1');
  });
});

describe('AdminAuthGuard', () => {
  it('accepts an ADMIN Bearer token and sets req.user', async () => {
    const { ctx, request } = context(bearer());
    await expect(new AdminAuthGuard(prismaWith(user({ role: 'ADMIN' })), config).canActivate(ctx)).resolves.toBe(true);
    expect(request.user?.role).toBe('ADMIN');
  });

  it('accepts a valid x-admin-key without a user', async () => {
    const { ctx, request } = context({ 'x-admin-key': ADMIN_KEY });
    await expect(new AdminAuthGuard(prismaWith(null), config).canActivate(ctx)).resolves.toBe(true);
    expect(request.user).toBeUndefined();
  });

  it('403s a signed-in non-admin; 401s a wrong key or nothing', async () => {
    await expect(new AdminAuthGuard(prismaWith(user()), config).canActivate(context(bearer()).ctx)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    await expect(
      new AdminAuthGuard(prismaWith(null), config).canActivate(context({ 'x-admin-key': 'wrong' }).ctx),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(new AdminAuthGuard(prismaWith(null), config).canActivate(context().ctx)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('ignores x-admin-key when no key is configured', async () => {
    const noKey = { ...config, adminApiKey: undefined } as AppConfig;
    await expect(
      new AdminAuthGuard(prismaWith(null), noKey).canActivate(context({ 'x-admin-key': ADMIN_KEY }).ctx),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });
});

describe('AuthService', () => {
  function authPrisma(existing: (AuthUser & { passwordHash: string | null }) | null = null) {
    return {
      user: {
        findUnique: vi.fn(async () => existing),
        create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => user({ email: data.email as string, name: data.name as string })),
      },
      paymentRequest: { findFirst: vi.fn(async () => ({ id: 'p1', status: 'PENDING' })) },
    };
  }

  it('registers a FREE learner with a lowercased email and hashed password', async () => {
    const prisma = authPrisma();
    const result = await new AuthService(prisma as unknown as PrismaService, config).register({
      email: 'New@Example.COM',
      password: 'secret1',
      name: 'New',
    });
    const data = prisma.user.create.mock.calls[0][0].data;
    expect(data).toMatchObject({ email: 'new@example.com', role: 'LEARNER', membershipTier: 'FREE' });
    expect(data.passwordHash).toMatch(/^scrypt\$/);
    expect(data.passwordHash).not.toContain('secret1');
    expect(verifyAccessToken(result.accessToken, SECRET)?.sub).toBe('u1');
    expect(result.user).toMatchObject({ email: 'new@example.com', isProActive: false });
    expect(result.user).not.toHaveProperty('passwordHash');
  });

  it('rejects a duplicate email with 409', async () => {
    const prisma = authPrisma({ ...user(), passwordHash: null });
    await expect(
      new AuthService(prisma as unknown as PrismaService, config).register({ email: 'a@b.c', password: 'secret1', name: 'A' }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('logs in with the right password only', async () => {
    const prisma = authPrisma({ ...user(), passwordHash: hashPassword('secret1') });
    const service = new AuthService(prisma as unknown as PrismaService, config);
    const result = await service.login({ email: 'A@B.C', password: 'secret1' });
    expect(result.user.id).toBe('u1');
    expect(result.user).not.toHaveProperty('passwordHash');
    await expect(service.login({ email: 'a@b.c', password: 'wrong!!' })).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('gives the same 401 for unknown emails and deactivated accounts', async () => {
    await expect(
      new AuthService(authPrisma() as unknown as PrismaService, config).login({ email: 'x@y.z', password: 'secret1' }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    const inactive = authPrisma({ ...user({ isActive: false }), passwordHash: hashPassword('secret1') });
    await expect(
      new AuthService(inactive as unknown as PrismaService, config).login({ email: 'a@b.c', password: 'secret1' }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('me returns the public user and the latest payment', async () => {
    const result = await new AuthService(authPrisma() as unknown as PrismaService, config).me(user());
    expect(result).toMatchObject({ user: { id: 'u1', isProActive: false }, latestPayment: { id: 'p1' } });
  });
});
