import { ConflictException, Injectable } from '@nestjs/common';
import { ERROR_CODES } from '../../common/constants/error-codes.js';
import { isProActive } from '../../common/utils/content-gating.js';
import { PRISMA_ERROR_CODES } from '../../database/prisma/prisma.constants.js';
import { PrismaService } from '../../database/prisma/prisma.service.js';
import { Prisma } from '../../generated/prisma/client.js';
import type { AuthUser } from '../auth/auth-user.js';
import type { BkashSubmitDto } from './billing.dto.js';
import { SettingsService } from './settings.service.js';

export const PRO_PLAN_CODE = 'PRO_MONTHLY';

const duplicateTrxId = () =>
  new ConflictException({
    code: ERROR_CODES.CONFLICT,
    message: 'This bKash transaction ID has already been submitted. Check the TrxID or contact support.',
  });

/** Plans and manual bKash payments (the learner pays, submits the TrxID, an admin verifies). */
@Injectable()
export class BillingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
  ) {}

  async plans() {
    const { bkashNumber, bkashAccountType, monthlyPriceBdt } = await this.settings.getBillingSettings();
    return {
      plans: [
        {
          code: 'FREE',
          name: 'Free',
          priceBdt: 0,
          interval: null,
          contentAccess: 'First 30% of all content',
          contentAccessPercent: 30,
          requiresLogin: false,
          features: ['First 30% of every lesson collection', 'No login required', 'Placement test'],
        },
        {
          code: PRO_PLAN_CODE,
          name: 'Pro',
          priceBdt: monthlyPriceBdt,
          interval: 'month',
          contentAccess: '100% of all content unlocked',
          contentAccessPercent: 100,
          requiresLogin: true,
          paymentMethod: 'BKASH',
          verification: 'manual',
          features: ['Every word, story, practice call and lesson', 'Pay with bKash', 'Activated after manual verification'],
        },
      ],
      bkash: {
        number: bkashNumber,
        accountType: bkashAccountType,
        amountBdt: monthlyPriceBdt,
        instructionsEn: [
          `Open the bKash app and choose "Send Money".`,
          `Send ${monthlyPriceBdt} Tk to ${bkashNumber} (${bkashAccountType}).`,
          'Copy the Transaction ID (TrxID) from the confirmation message.',
          'Sign in, submit the TrxID here, and we will activate Pro for 30 days after verifying it.',
        ],
        instructionsBn: [
          'bKash অ্যাপ খুলে "Send Money" বেছে নিন।',
          `${bkashNumber} (${bkashAccountType}) নম্বরে ${monthlyPriceBdt} টাকা পাঠান।`,
          'কনফার্মেশন মেসেজ থেকে Transaction ID (TrxID) কপি করুন।',
          'লগইন করে এখানে TrxID জমা দিন। যাচাই করার পর ৩০ দিনের জন্য Pro চালু হবে।',
        ],
      },
    };
  }

  async submitBkash(user: AuthUser, dto: BkashSubmitDto) {
    const transactionId = dto.transactionId.trim().toUpperCase();
    const existing = await this.prisma.paymentRequest.findUnique({ where: { transactionId }, select: { id: true } });
    if (existing) throw duplicateTrxId();
    const { bkashNumber, monthlyPriceBdt } = await this.settings.getBillingSettings();
    try {
      return await this.prisma.paymentRequest.create({
        data: {
          userId: user.id,
          planCode: PRO_PLAN_CODE,
          amountBdt: monthlyPriceBdt,
          paymentMethod: 'BKASH',
          bkashNumberUsed: bkashNumber,
          senderPhone: dto.senderPhone ?? null,
          transactionId,
          status: 'PENDING',
        },
      });
    } catch (error) {
      // The same TrxID submitted twice at the same moment.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === PRISMA_ERROR_CODES.UNIQUE_CONSTRAINT) {
        throw duplicateTrxId();
      }
      throw error;
    }
  }

  async myPayments(user: AuthUser) {
    const payments = await this.prisma.paymentRequest.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
    });
    return {
      membership: {
        tier: user.membershipTier,
        isProActive: isProActive(user),
        expiresAt: user.membershipExpiresAt,
      },
      payments,
    };
  }
}
