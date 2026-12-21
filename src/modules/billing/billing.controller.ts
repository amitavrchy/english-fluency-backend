import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { AuthUser } from '../auth/auth-user.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { OptionalJwtAuthGuard } from '../auth/guards/optional-jwt-auth.guard.js';
import { BkashSubmitDto } from './billing.dto.js';
import { BillingService } from './billing.service.js';

@ApiTags('billing')
@Controller('billing')
export class BillingController {
  constructor(private readonly billing: BillingService) {}

  @Get('plans')
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOperation({ summary: 'Free vs Pro plans and how to pay with bKash' })
  plans() {
    return this.billing.plans();
  }

  @Post('bkash-submit')
  @UseGuards(JwtAuthGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Submit a bKash TrxID for manual verification (creates a PENDING payment)' })
  submitBkash(@CurrentUser() user: AuthUser, @Body() body: BkashSubmitDto) {
    return this.billing.submitBkash(user, body);
  }

  @Get('my-payments')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'My membership state and payment history' })
  myPayments(@CurrentUser() user: AuthUser) {
    return this.billing.myPayments(user);
  }
}
