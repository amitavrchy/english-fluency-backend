import { ConflictException, Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { ERROR_CODES } from '../../common/constants/error-codes.js';
import { appConfig, type AppConfig } from '../../config/index.js';
import { PRISMA_ERROR_CODES } from '../../database/prisma/prisma.constants.js';
import { PrismaService } from '../../database/prisma/prisma.service.js';
import { Prisma } from '../../generated/prisma/client.js';
import { AUTH_USER_SELECT, toPublicUser, type AuthUser } from './auth-user.js';
import type { LoginDto, RegisterDto } from './auth.dto.js';
import { signAccessToken } from './jwt.js';
import { DUMMY_PASSWORD_HASH, hashPassword, verifyPassword } from './password.js';

const emailTaken = () =>
  new ConflictException({ code: ERROR_CODES.CONFLICT, message: 'An account with this email already exists' });

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(appConfig.KEY) private readonly config: AppConfig,
  ) {}

  async register(dto: RegisterDto) {
    const email = dto.email.toLowerCase();
    if (await this.prisma.user.findUnique({ where: { email }, select: { id: true } })) throw emailTaken();
    try {
      const user = await this.prisma.user.create({
        data: { email, name: dto.name, passwordHash: hashPassword(dto.password), role: 'LEARNER', membershipTier: 'FREE' },
        select: AUTH_USER_SELECT,
      });
      return this.session(user);
    } catch (error) {
      // Two sign-ups with the same email racing each other.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === PRISMA_ERROR_CODES.UNIQUE_CONSTRAINT) {
        throw emailTaken();
      }
      throw error;
    }
  }

  async login(dto: LoginDto) {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email.toLowerCase() },
      select: { ...AUTH_USER_SELECT, passwordHash: true },
    });
    // Hash even for unknown emails so response time does not reveal which emails exist.
    const valid = verifyPassword(dto.password, user?.passwordHash ?? DUMMY_PASSWORD_HASH);
    if (!user || !user.passwordHash || !valid || !user.isActive) {
      throw new UnauthorizedException({ code: ERROR_CODES.UNAUTHORIZED, message: 'Incorrect email or password' });
    }
    const { passwordHash: _hash, ...authUser } = user;
    return this.session(authUser);
  }

  async me(user: AuthUser) {
    const latestPayment = await this.prisma.paymentRequest.findFirst({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
    });
    return { user: toPublicUser(user), latestPayment };
  }

  private session(user: AuthUser) {
    const accessToken = signAccessToken(
      { sub: user.id, role: user.role },
      this.config.jwt.accessSecret,
      this.config.jwt.accessTtlSeconds,
    );
    return { accessToken, user: toPublicUser(user) };
  }
}
