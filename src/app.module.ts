import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { appConfig, configLoaders, envSchema, type AppConfig } from './config/index.js';
import { PrismaModule } from './database/prisma/prisma.module.js';
import { HealthModule } from './health/health.module.js';
import { LoggingModule } from './infrastructure/logging/logging.module.js';
import { AdminModule } from './modules/admin/admin.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { BillingModule } from './modules/billing/billing.module.js';
import { ContentModule } from './modules/content/content.module.js';
import { GrammarModule } from './modules/grammar/grammar.module.js';
import { ReviewModule } from './modules/review/review.module.js';
import { SpeakingModule } from './modules/speaking/speaking.module.js';
import { VocabularyModule } from './modules/vocabulary/vocabulary.module.js';

/** Root module: wiring only. */
@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      load: configLoaders,
      validate: (config) => {
        const result = envSchema.safeParse(config);
        if (!result.success) {
          const issues = result.error.issues.map(
            (issue) => `  - ${issue.path.join('.')}: ${issue.message}`,
          );
          throw new Error(`Invalid environment configuration:\n${issues.join('\n')}`);
        }
        return config;
      },
    }),
    ThrottlerModule.forRootAsync({
      inject: [appConfig.KEY],
      useFactory: (config: AppConfig) => ({
        throttlers: [{ ttl: config.throttle.ttl, limit: config.throttle.limit }],
      }),
    }),
    LoggingModule,
    PrismaModule,
    HealthModule,
    AuthModule,
    BillingModule,
    VocabularyModule,
    SpeakingModule,
    GrammarModule,
    ReviewModule,
    ContentModule,
    AdminModule,
  ],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
