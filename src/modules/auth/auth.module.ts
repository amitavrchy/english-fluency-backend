import { Global, Module } from '@nestjs/common';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { AdminAuthGuard } from './guards/admin-auth.guard.js';
import { JwtAuthGuard } from './guards/jwt-auth.guard.js';
import { OptionalJwtAuthGuard } from './guards/optional-jwt-auth.guard.js';

/** Global so every feature module can use the guards and the @CurrentUser() decorator. */
@Global()
@Module({
  controllers: [AuthController],
  providers: [AuthService, JwtAuthGuard, OptionalJwtAuthGuard, AdminAuthGuard],
  exports: [AuthService, JwtAuthGuard, OptionalJwtAuthGuard, AdminAuthGuard],
})
export class AuthModule {}
