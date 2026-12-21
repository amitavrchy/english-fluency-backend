import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination.dto.js';
import type { CefrLevel, ContentStatus } from '../../generated/prisma/enums.js';
import type { AuthUser } from '../auth/auth-user.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { AdminAuthGuard } from '../auth/guards/admin-auth.guard.js';
import { AdminBillingService } from './admin-billing.service.js';
import {
  AdminPaymentsQueryDto,
  AdminUsersQueryDto,
  RejectPaymentDto,
  UpdateMembershipDto,
  UpdateSettingsDto,
} from './admin.dto.js';
import { AdminService } from './admin.service.js';

class AdminListQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @IsOptional()
  @IsEnum(['A1', 'A2', 'B1', 'B2', 'C1', 'C2'])
  level?: CefrLevel;

  @IsOptional()
  @IsEnum(['DRAFT', 'PUBLISHED', 'ARCHIVED'])
  status?: ContentStatus;
}

/**
 * Admin API for the web app's admin panel. Every route needs an ADMIN user's Bearer token or the
 * `x-admin-key` header. Content types: missions, phrases, rehearsals, fixes, stories,
 * story-series, sound-pairs, grammar-lessons, placement; plus words, shadowing and prompts.
 * Also: bKash payment verification, user memberships and billing settings.
 */
@ApiTags('admin')
@ApiBearerAuth()
@ApiHeader({ name: 'x-admin-key', required: false, description: 'Alternative to an ADMIN Bearer token' })
@UseGuards(AdminAuthGuard)
@Controller('admin')
export class AdminController {
  constructor(
    private readonly admin: AdminService,
    private readonly billing: AdminBillingService,
  ) {}

  @Get('summary')
  @ApiOperation({ summary: 'How many items of each content type exist' })
  summary() {
    return this.admin.summary();
  }

  // Words, shadowing and prompts come first so their paths are not read as content types.

  @Get('words')
  listWords(@Query() query: AdminListQueryDto) {
    return this.admin.listWords(query);
  }

  @Get('words/:id')
  getWord(@Param('id') id: string) {
    return this.admin.getWord(id);
  }

  @Post('words')
  createWord(@Body() body: unknown) {
    return this.admin.saveWord(body);
  }

  @Put('words/:id')
  updateWord(@Param('id') id: string, @Body() body: unknown) {
    return this.admin.saveWord(body, id);
  }

  @Delete('words/:id')
  deleteWord(@Param('id') id: string) {
    return this.admin.deleteWord(id);
  }

  @Get('shadowing')
  listShadowing(@Query() query: AdminListQueryDto) {
    return this.admin.listShadowing(query);
  }

  @Post('shadowing')
  createShadowing(@Body() body: unknown) {
    return this.admin.saveShadowing(body);
  }

  @Put('shadowing/:id')
  updateShadowing(@Param('id') id: string, @Body() body: unknown) {
    return this.admin.saveShadowing(body, id);
  }

  @Delete('shadowing/:id')
  deleteShadowing(@Param('id') id: string) {
    return this.admin.deleteShadowing(id);
  }

  @Get('prompts')
  listPrompts(@Query() query: AdminListQueryDto) {
    return this.admin.listPrompts(query);
  }

  @Post('prompts')
  createPrompt(@Body() body: unknown) {
    return this.admin.savePrompt(body);
  }

  @Put('prompts/:id')
  updatePrompt(@Param('id') id: string, @Body() body: unknown) {
    return this.admin.savePrompt(body, id);
  }

  @Delete('prompts/:id')
  deletePrompt(@Param('id') id: string) {
    return this.admin.deletePrompt(id);
  }

  @Get('content/:type')
  @ApiOperation({ summary: 'List items of a content type (search, level, status, paging)' })
  listContent(@Param('type') type: string, @Query() query: AdminListQueryDto) {
    return this.admin.listContent(this.admin.contentType(type), query);
  }

  @Get('content/:type/:slug')
  getContent(@Param('type') type: string, @Param('slug') slug: string) {
    return this.admin.getContent(this.admin.contentType(type), slug);
  }

  @Post('content/:type')
  @ApiOperation({ summary: 'Create an item: { data, status }' })
  createContent(@Param('type') type: string, @Body() body: unknown) {
    return this.admin.createContent(this.admin.contentType(type), body);
  }

  @Put('content/:type/:slug')
  @ApiOperation({ summary: 'Replace an item: { data, status }' })
  updateContent(@Param('type') type: string, @Param('slug') slug: string, @Body() body: unknown) {
    return this.admin.updateContent(this.admin.contentType(type), slug, body);
  }

  @Delete('content/:type/:slug')
  deleteContent(@Param('type') type: string, @Param('slug') slug: string) {
    return this.admin.deleteContent(this.admin.contentType(type), slug);
  }

  // ── Payments, users and settings ──────────────────────────────────────────────────────────────

  @Get('payments')
  @ApiOperation({ summary: 'bKash payment requests, newest first, with counts by status in meta' })
  listPayments(@Query() query: AdminPaymentsQueryDto) {
    return this.billing.listPayments(query);
  }

  @Post('payments/:id/approve')
  @HttpCode(200)
  @ApiOperation({ summary: 'Approve a payment and add 30 days of Pro to the user' })
  approvePayment(@Param('id') id: string, @CurrentUser() admin?: AuthUser) {
    return this.billing.approvePayment(id, admin?.id);
  }

  @Post('payments/:id/reject')
  @HttpCode(200)
  @ApiOperation({ summary: 'Reject a payment with an optional note for the learner' })
  rejectPayment(@Param('id') id: string, @Body() body: RejectPaymentDto, @CurrentUser() admin?: AuthUser) {
    return this.billing.rejectPayment(id, body.adminNote, admin?.id);
  }

  @Get('users')
  @ApiOperation({ summary: 'Users, newest first (search by email or name)' })
  listUsers(@Query() query: AdminUsersQueryDto) {
    return this.billing.listUsers(query);
  }

  @Patch('users/:id/membership')
  @ApiOperation({ summary: 'Set a user to FREE, or PRO for N days (default 30)' })
  setMembership(@Param('id') id: string, @Body() body: UpdateMembershipDto) {
    return this.billing.setMembership(id, body);
  }

  @Get('settings')
  @ApiOperation({ summary: 'bKash number, account type and monthly price' })
  getSettings() {
    return this.billing.getSettings();
  }

  @Patch('settings')
  @ApiOperation({ summary: 'Update bKash number, account type and/or monthly price' })
  updateSettings(@Body() body: UpdateSettingsDto) {
    return this.billing.updateSettings(body);
  }
}
