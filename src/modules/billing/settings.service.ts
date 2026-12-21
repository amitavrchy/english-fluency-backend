import { Inject, Injectable } from '@nestjs/common';
import { appConfig, type AppConfig } from '../../config/index.js';
import { PrismaService } from '../../database/prisma/prisma.service.js';

/** AppSetting keys editable from the admin panel. */
export const SETTING_KEYS = {
  BKASH_NUMBER: 'BKASH_NUMBER',
  BKASH_ACCOUNT_TYPE: 'BKASH_ACCOUNT_TYPE',
  MONTHLY_PRICE_BDT: 'MONTHLY_PRICE_BDT',
} as const;

export interface BillingSettings {
  bkashNumber: string;
  bkashAccountType: string;
  monthlyPriceBdt: number;
}

/** Billing settings: admin-saved values (app_settings) first, environment defaults second. */
@Injectable()
export class SettingsService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(appConfig.KEY) private readonly config: AppConfig,
  ) {}

  async getBillingSettings(): Promise<BillingSettings> {
    const rows = await this.prisma.appSetting.findMany({
      where: { key: { in: Object.values(SETTING_KEYS) } },
    });
    const value = (key: string) => rows.find((row) => row.key === key)?.value.trim() || undefined;
    const price = Number(value(SETTING_KEYS.MONTHLY_PRICE_BDT));
    const defaults = this.config.billing;
    return {
      bkashNumber: value(SETTING_KEYS.BKASH_NUMBER) ?? defaults.bkashNumber,
      bkashAccountType: value(SETTING_KEYS.BKASH_ACCOUNT_TYPE) ?? defaults.bkashAccountType,
      monthlyPriceBdt: Number.isInteger(price) && price > 0 ? price : defaults.monthlyPriceBdt,
    };
  }

  async updateBillingSettings(patch: Partial<BillingSettings>): Promise<BillingSettings> {
    const entries: [string, string][] = [];
    if (patch.bkashNumber !== undefined) entries.push([SETTING_KEYS.BKASH_NUMBER, patch.bkashNumber]);
    if (patch.bkashAccountType !== undefined) entries.push([SETTING_KEYS.BKASH_ACCOUNT_TYPE, patch.bkashAccountType]);
    if (patch.monthlyPriceBdt !== undefined) entries.push([SETTING_KEYS.MONTHLY_PRICE_BDT, String(patch.monthlyPriceBdt)]);
    if (entries.length) {
      await this.prisma.$transaction(
        entries.map(([key, value]) =>
          this.prisma.appSetting.upsert({ where: { key }, create: { key, value }, update: { value } }),
        ),
      );
    }
    return this.getBillingSettings();
  }
}
