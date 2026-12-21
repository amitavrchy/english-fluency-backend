import { Module } from '@nestjs/common';
import { BillingController } from './billing.controller.js';
import { BillingService } from './billing.service.js';
import { SettingsService } from './settings.service.js';

@Module({
  controllers: [BillingController],
  providers: [BillingService, SettingsService],
  exports: [BillingService, SettingsService],
})
export class BillingModule {}
