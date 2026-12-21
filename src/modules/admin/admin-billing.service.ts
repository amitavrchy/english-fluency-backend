import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { ERROR_CODES } from '../../common/constants/error-codes.js';
import { skipTake, toPaginated } from '../../common/dto/pagination.dto.js';
import { isProActive } from '../../common/utils/content-gating.js';
import { PrismaService } from '../../database/prisma/prisma.service.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { SettingsService, type BillingSettings } from '../billing/settings.service.js';
import type { AdminPaymentsQueryDto, AdminUsersQueryDto, UpdateMembershipDto } from './admin.dto.js';

/** One paid month. */
export const PRO_PERIOD_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

const PAYMENT_USER_SELECT = {
  id: true,
  email: true,
  name: true,
  membershipTier: true,
  membershipExpiresAt: true,
} as const;

const ADMIN_USER_SELECT = {
  id: true,
  email: true,
  name: true,
  role: true,
  membershipTier: true,
  membershipExpiresAt: true,
  createdAt: true,
  _count: { select: { paymentRequests: true } },
} as const;

type AdminUserRow = Prisma.UserGetPayload<{ select: typeof ADMIN_USER_SELECT }>;

const withProFlag = (user: AdminUserRow) => ({ ...user, isProActive: isProActive(user) });

const notFound = (what: string) => new NotFoundException({ code: ERROR_CODES.NOT_FOUND, message: `${what} not found` });
const alreadyReviewed = (status: string) =>
  new ConflictException({ code: ERROR_CODES.CONFLICT, message: `This payment is already ${status.toLowerCase()}` });

/** New expiry when a paid month is added: stacks on top of time the user still has left. */
export function extendedExpiry(current: Date | null | undefined, days = PRO_PERIOD_DAYS, nowMs = Date.now()): Date {
  return new Date(Math.max(nowMs, current?.getTime() ?? 0) + days * DAY_MS);
}

/** Admin side of billing: verify bKash payments, manage memberships and billing settings. */
@Injectable()
export class AdminBillingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
  ) {}

  async listPayments(query: AdminPaymentsQueryDto) {
    const status = query.status && query.status !== 'ALL' ? query.status : undefined;
    const where: Prisma.PaymentRequestWhereInput = status ? { status } : {};
    const [items, total, grouped] = await Promise.all([
      this.prisma.paymentRequest.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        include: { user: { select: PAYMENT_USER_SELECT } },
        ...skipTake(query.page, query.pageSize),
      }),
      this.prisma.paymentRequest.count({ where }),
      this.prisma.paymentRequest.groupBy({ by: ['status'], _count: { _all: true } }),
    ]);
    const counts = { PENDING: 0, APPROVED: 0, REJECTED: 0, ALL: 0 };
    for (const row of grouped) {
      counts[row.status] = row._count._all;
      counts.ALL += row._count._all;
    }
    const page = toPaginated(items, total, query.page, query.pageSize);
    return { items: page.items, meta: { ...page.meta, counts } };
  }

  /**
   * Approves a payment and adds one paid month to the user's Pro membership, atomically.
   * The status-conditional update makes double approval (two admins, double click) a 409
   * instead of granting two months.
   */
  approvePayment(id: string, reviewerId?: string) {
    return this.prisma.$transaction(async (tx) => {
      const payment = await tx.paymentRequest.findUnique({ where: { id }, select: { status: true, userId: true } });
      if (!payment) throw notFound('Payment');
      if (payment.status === 'APPROVED') throw alreadyReviewed(payment.status);
      const claimed = await tx.paymentRequest.updateMany({
        where: { id, status: payment.status },
        data: { status: 'APPROVED', reviewedById: reviewerId ?? null, reviewedAt: new Date() },
      });
      if (claimed.count === 0) throw alreadyReviewed('reviewed');

      const current = await tx.user.findUnique({ where: { id: payment.userId }, select: { membershipExpiresAt: true } });
      if (!current) throw notFound('User');
      const user = await tx.user.update({
        where: { id: payment.userId },
        data: { membershipTier: 'PRO', membershipExpiresAt: extendedExpiry(current.membershipExpiresAt) },
        select: ADMIN_USER_SELECT,
      });
      const updated = await tx.paymentRequest.findUniqueOrThrow({ where: { id } });
      return { payment: updated, user: withProFlag(user) };
    });
  }

  async rejectPayment(id: string, adminNote: string | undefined, reviewerId?: string) {
    const payment = await this.prisma.paymentRequest.findUnique({ where: { id }, select: { status: true } });
    if (!payment) throw notFound('Payment');
    if (payment.status === 'APPROVED') throw alreadyReviewed(payment.status);
    const result = await this.prisma.paymentRequest.updateMany({
      where: { id, status: { not: 'APPROVED' } },
      data: { status: 'REJECTED', adminNote: adminNote || null, reviewedById: reviewerId ?? null, reviewedAt: new Date() },
    });
    if (result.count === 0) throw alreadyReviewed('APPROVED');
    return this.prisma.paymentRequest.findUniqueOrThrow({
      where: { id },
      include: { user: { select: PAYMENT_USER_SELECT } },
    });
  }

  async listUsers(query: AdminUsersQueryDto) {
    const where: Prisma.UserWhereInput = query.q
      ? {
          OR: [
            { email: { contains: query.q, mode: 'insensitive' } },
            { name: { contains: query.q, mode: 'insensitive' } },
          ],
        }
      : {};
    const [items, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        select: ADMIN_USER_SELECT,
        ...skipTake(query.page, query.pageSize),
      }),
      this.prisma.user.count({ where }),
    ]);
    return toPaginated(items.map(withProFlag), total, query.page, query.pageSize);
  }

  /** PRO: active for `days` (default 30) from now. FREE: downgrade and clear the expiry. */
  async setMembership(id: string, dto: UpdateMembershipDto) {
    const exists = await this.prisma.user.findUnique({ where: { id }, select: { id: true } });
    if (!exists) throw notFound('User');
    const data =
      dto.membershipTier === 'PRO'
        ? { membershipTier: 'PRO' as const, membershipExpiresAt: new Date(Date.now() + (dto.days ?? PRO_PERIOD_DAYS) * DAY_MS) }
        : { membershipTier: 'FREE' as const, membershipExpiresAt: null };
    const user = await this.prisma.user.update({ where: { id }, data, select: ADMIN_USER_SELECT });
    return withProFlag(user);
  }

  getSettings(): Promise<BillingSettings> {
    return this.settings.getBillingSettings();
  }

  updateSettings(patch: Partial<BillingSettings>): Promise<BillingSettings> {
    return this.settings.updateBillingSettings(patch);
  }
}
