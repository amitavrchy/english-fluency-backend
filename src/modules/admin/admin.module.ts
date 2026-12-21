import { Module } from '@nestjs/common';
import { BillingModule } from '../billing/billing.module.js';
import { ContentModule } from '../content/content.module.js';
import { AdminKeyGuard } from './admin-key.guard.js';
import { AdminBillingService } from './admin-billing.service.js';
import { AdminController } from './admin.controller.js';
import { AdminService } from './admin.service.js';

@Module({
  imports: [ContentModule, BillingModule],
  controllers: [AdminController],
  providers: [AdminService, AdminBillingService, AdminKeyGuard],
})
export class AdminModule {}
