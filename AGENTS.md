# English Fluency API — notes for contributors and coding agents

- **No AI in the product.** Do not add LLM/Gemini/OpenAI/speech-scoring-API calls or dependencies.
  Learning logic is rule-based (spaced repetition, streaks, answer checking) and content is curated or
  imported by backend data pipelines. (Using AI tools to *write code* is fine; shipping AI features is not.)
- Focus areas, in order: **vocabulary gap** and **speaking fluency** for native Bangla speakers, then grammar and the rest.
- Stack: NestJS 12 (ESM: relative imports end in `.js`), Prisma 7 + PostgreSQL, Vitest, Zod-validated env.
- Every success response is `{ success, data, meta? }`; every error uses the shared error envelope.
- Checks before pushing: `npm run check` (typecheck + lint + test + build).
- Commits must be SSH/GPG-signed; `main` is protected (PR + `malware-check` required).
