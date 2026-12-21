/* eslint-disable @typescript-eslint/require-await */
import { ConflictException, NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { AppConfig } from '../../src/config/index.js';
import type { PrismaService } from '../../src/database/prisma/prisma.service.js';
import { Prisma } from '../../src/generated/prisma/client.js';
import { AdminBillingService, extendedExpiry } from '../../src/modules/admin/admin-billing.service.js';
import type { AuthUser } from '../../src/modules/auth/auth-user.js';
import { BillingService } from '../../src/modules/billing/billing.service.js';
import { SettingsService } from '../../src/modules/billing/settings.service.js';

const DAY = 24 * 60 * 60 * 1000;
const config = { billing: { bkashNumber: '01700000000', bkashAccountType: 'Personal', monthlyPriceBdt: 100 } } as AppConfig;
const learner: AuthUser = {
  id: 'u1',
  email: 'a@b.c',
  name: 'A',
  role: 'LEARNER',
  membershipTier: 'FREE',
  membershipExpiresAt: null,
  isActive: true,
};

function billingPrisma(settings: { key: string; value: string }[] = []) {
  return {
    appSetting: { findMany: vi.fn(async () => settings) },
    paymentRequest: {
      findUnique: vi.fn(async (): Promise<unknown> => null),
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }): Promise<unknown> => ({ id: 'p1', ...data })),
      findMany: vi.fn(async () => []),
    },
  };
}

const billing = (prisma: ReturnType<typeof billingPrisma>) => {
  const db = prisma as unknown as PrismaService;
  return new BillingService(db, new SettingsService(db, config));
};

describe('BillingService', () => {
  it('plans use admin settings over env defaults', async () => {
    const result = await billing(
      billingPrisma([
        { key: 'BKASH_NUMBER', value: '01811111111' },
        { key: 'MONTHLY_PRICE_BDT', value: '150' },
      ]),
    ).plans();
    expect(result.plans.map((plan) => [plan.code, plan.priceBdt])).toEqual([
      ['FREE', 0],
      ['PRO_MONTHLY', 150],
    ]);
    expect(result.bkash).toMatchObject({ number: '01811111111', accountType: 'Personal', amountBdt: 150 });
    expect(result.bkash.instructionsEn.join(' ')).toContain('150 Tk');
    expect(result.bkash.instructionsBn.length).toBeGreaterThan(0);
  });

  it('falls back to env defaults when a stored price is invalid', async () => {
    const result = await billing(billingPrisma([{ key: 'MONTHLY_PRICE_BDT', value: 'abc' }])).plans();
    expect(result.bkash.amountBdt).toBe(100);
  });

  it('bkash-submit creates a PENDING request with the normalized TrxID and current price/number', async () => {
    const prisma = billingPrisma();
    const payment = await billing(prisma).submitBkash(learner, { transactionId: '  9abc123xyz ', senderPhone: '01712345678' });
    expect(prisma.paymentRequest.findUnique).toHaveBeenCalledWith({ where: { transactionId: '9ABC123XYZ' }, select: { id: true } });
    expect(prisma.paymentRequest.create).toHaveBeenCalledWith({
      data: {
        userId: 'u1',
        planCode: 'PRO_MONTHLY',
        amountBdt: 100,
        paymentMethod: 'BKASH',
        bkashNumberUsed: '01700000000',
        senderPhone: '01712345678',
        transactionId: '9ABC123XYZ',
        status: 'PENDING',
      },
    });
    expect(payment).toMatchObject({ id: 'p1', status: 'PENDING' });
  });

  it('rejects a duplicate TrxID with 409', async () => {
    const prisma = billingPrisma();
    prisma.paymentRequest.findUnique.mockResolvedValueOnce({ id: 'existing' });
    const error = await billing(prisma).submitBkash(learner, { transactionId: 'ABC123' }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ConflictException);
    expect((error as ConflictException).getResponse()).toMatchObject({ message: expect.stringContaining('already been submitted') });
    expect(prisma.paymentRequest.create).not.toHaveBeenCalled();
  });

  it('turns a unique-constraint race into the same 409', async () => {
    const prisma = billingPrisma();
    prisma.paymentRequest.create.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError('dup', { code: 'P2002', clientVersion: 'test' }),
    );
    await expect(billing(prisma).submitBkash(learner, { transactionId: 'ABC123' })).rejects.toBeInstanceOf(ConflictException);
  });

  it('my-payments reports membership state', async () => {
    const expiresAt = new Date(Date.now() + DAY);
    const result = await billing(billingPrisma()).myPayments({ ...learner, membershipTier: 'PRO', membershipExpiresAt: expiresAt });
    expect(result.membership).toEqual({ tier: 'PRO', isProActive: true, expiresAt });
  });
});

describe('extendedExpiry', () => {
  const now = Date.UTC(2026, 11, 21);
  it('adds 30 days from now when there is no time left', () => {
    expect(extendedExpiry(null, 30, now).getTime()).toBe(now + 30 * DAY);
    expect(extendedExpiry(new Date(now - 5 * DAY), 30, now).getTime()).toBe(now + 30 * DAY);
  });
  it('stacks on top of an active membership', () => {
    expect(extendedExpiry(new Date(now + 10 * DAY), 30, now).getTime()).toBe(now + 40 * DAY);
  });
});

describe('AdminBillingService.approvePayment', () => {
  function adminPrisma(payment: { status: string; userId: string } | null, membershipExpiresAt: Date | null) {
    const tx = {
      paymentRequest: {
        findUnique: vi.fn(async () => payment),
        updateMany: vi.fn(async () => ({ count: 1 })),
        findUniqueOrThrow: vi.fn(async () => ({ id: 'p1', status: 'APPROVED' })),
      },
      user: {
        findUnique: vi.fn(async () => ({ membershipExpiresAt })),
        update: vi.fn(async ({ data }: { data: Record<string, unknown> }) => ({
          id: 'u1',
          role: 'LEARNER',
          ...data,
        })),
      },
    };
    const prisma = { $transaction: vi.fn(async (work: (t: typeof tx) => unknown) => work(tx)) };
    const service = new AdminBillingService(prisma as unknown as PrismaService, {} as SettingsService);
    return { service, tx };
  }

  it('approves and grants Pro for 30 days from now when the user had none', async () => {
    const { service, tx } = adminPrisma({ status: 'PENDING', userId: 'u1' }, null);
    const before = Date.now();
    const result = await service.approvePayment('p1', 'admin-1');
    expect(tx.paymentRequest.updateMany).toHaveBeenCalledWith({
      where: { id: 'p1', status: 'PENDING' },
      data: { status: 'APPROVED', reviewedById: 'admin-1', reviewedAt: expect.any(Date) },
    });
    const expiresAt = (result.user as { membershipExpiresAt: Date }).membershipExpiresAt.getTime();
    expect(expiresAt).toBeGreaterThanOrEqual(before + 30 * DAY);
    expect(expiresAt).toBeLessThanOrEqual(Date.now() + 30 * DAY);
    expect(result.user).toMatchObject({ membershipTier: 'PRO', isProActive: true });
    expect(result.payment).toMatchObject({ status: 'APPROVED' });
  });

  it('extends an active membership by 30 days instead of resetting it', async () => {
    const current = new Date(Date.now() + 12 * DAY);
    const { service, tx } = adminPrisma({ status: 'PENDING', userId: 'u1' }, current);
    await service.approvePayment('p1');
    const data = tx.user.update.mock.calls[0][0].data as { membershipExpiresAt: Date };
    expect(data.membershipExpiresAt.getTime()).toBe(current.getTime() + 30 * DAY);
    // x-admin-key approvals have no reviewer user.
    expect(tx.paymentRequest.updateMany.mock.calls[0]).toMatchObject([{ data: { reviewedById: null } }]);
  });

  it('refuses to approve twice (409) and 404s unknown payments', async () => {
    await expect(adminPrisma({ status: 'APPROVED', userId: 'u1' }, null).service.approvePayment('p1')).rejects.toBeInstanceOf(
      ConflictException,
    );
    await expect(adminPrisma(null, null).service.approvePayment('p1')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('a concurrent approval that loses the race gets 409 and grants nothing', async () => {
    const { service, tx } = adminPrisma({ status: 'PENDING', userId: 'u1' }, null);
    tx.paymentRequest.updateMany.mockResolvedValueOnce({ count: 0 });
    await expect(service.approvePayment('p1')).rejects.toBeInstanceOf(ConflictException);
    expect(tx.user.update).not.toHaveBeenCalled();
  });
});

describe('AdminBillingService.rejectPayment', () => {
  it('rejects a pending payment with a note; approved payments cannot be rejected', async () => {
    const prisma = {
      paymentRequest: {
        findUnique: vi.fn(async (): Promise<unknown> => ({ status: 'PENDING' })),
        updateMany: vi.fn(async () => ({ count: 1 })),
        findUniqueOrThrow: vi.fn(async () => ({ id: 'p1', status: 'REJECTED', adminNote: 'not found' })),
      },
    };
    const service = new AdminBillingService(prisma as unknown as PrismaService, {} as SettingsService);
    await expect(service.rejectPayment('p1', 'not found', 'admin-1')).resolves.toMatchObject({ status: 'REJECTED' });
    expect(prisma.paymentRequest.updateMany).toHaveBeenCalledWith({
      where: { id: 'p1', status: { not: 'APPROVED' } },
      data: { status: 'REJECTED', adminNote: 'not found', reviewedById: 'admin-1', reviewedAt: expect.any(Date) },
    });
    prisma.paymentRequest.findUnique.mockResolvedValueOnce({ status: 'APPROVED' });
    await expect(service.rejectPayment('p1', undefined)).rejects.toBeInstanceOf(ConflictException);
  });
});
