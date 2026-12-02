import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import type { AppConfig } from './config/index.js';

/** OpenAPI docs at /api/docs (UI) and /api/docs-json (document). */
export function setupSwagger(app: INestApplication, config: AppConfig): void {
  const documentConfig = new DocumentBuilder()
    .setTitle('English Fluency API')
    .setDescription(
      'REST API for an English learning tool for native Bangla speakers, focused on vocabulary and speaking fluency (plus grammar). ' +
        'No AI/LLM: all content is curated or imported through backend data pipelines.\n\n' +
        'Every success response is `{ success: true, data, meta? }`; every error is ' +
        '`{ success: false, statusCode, code, message, errors?, path, timestamp, requestId }`.',
    )
    .setVersion(`v${config.apiVersion}`)
    .addBearerAuth({ type: 'http', scheme: 'bearer', bearerFormat: 'JWT' })
    .addTag('health', 'Liveness and readiness probes')
    .addTag('vocabulary', 'Words, meanings, examples and word lists')
    .addTag('speaking', 'Shadowing sentences, fluency drills and timed speaking prompts')
    .addTag('grammar', 'Grammar topics and rule-based exercise checking')
    .addTag('review', 'Spaced-repetition scheduling')
    .build();

  const docsPath = `${config.apiPrefix}/docs`;
  SwaggerModule.setup(docsPath, app, () => SwaggerModule.createDocument(app, documentConfig), {
    swaggerOptions: { persistAuthorization: true, docExpansion: 'none' },
    customSiteTitle: 'English Fluency API Docs',
  });
}
