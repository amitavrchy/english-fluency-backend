import { Module } from '@nestjs/common';
import { ContentModule } from '../content/content.module.js';
import { AdminKeyGuard } from './admin-key.guard.js';
import { AdminController } from './admin.controller.js';
import { AdminService } from './admin.service.js';

@Module({
  imports: [ContentModule],
  controllers: [AdminController],
  providers: [AdminService, AdminKeyGuard],
})
export class AdminModule {}
