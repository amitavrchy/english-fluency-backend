# English Fluency — Feature scope and roadmap

## Audience and problem

Native Bangla speakers who understand some English but struggle with two things:

1. **Vocabulary knowledge gap**: too few words, weak recall, wrong usage/collocations, unclear pronunciation.
2. **Speaking fluency**: hesitation, long pauses, filler words, trouble with English sounds/stress/rhythm.

Everything else (grammar, listening, reading, writing, progress tracking) supports these two.

## Hard constraint: no AI

No LLM or AI service in the product. Enrichment is done by **backend data pipelines**:
curated/open datasets (CEFR word lists, frequency tables, pronunciation dictionaries, licensed audio),
editor-authored Bangla meanings and learner notes, and deterministic rules. Each bulk import is recorded
in `content_imports` (kind, source + license, row counts, status) and must be idempotent.

## Feature scope

### 1. Vocabulary (priority 1)
- Words with several senses: Bangla meaning + simple English definition, IPA, Bangla respelling, audio, CEFR level, frequency rank.
- Examples with Bangla translation, collocations, synonyms/antonyms, confusable words, "Bangla-speaker pitfalls" notes.
- Curated word lists (Top spoken words, Daily life, Office, IELTS bands…), most-frequent-first learning order.
- Spaced repetition (SM-2 style, `review/scheduler.ts`): flashcard, multiple choice, typing, listening and speak-aloud modes; daily new-word goal; due queue; lapses/relearning; "mastered" state.
- Self-assessment placement ("which of these words do you know?") to estimate the learner's vocabulary size.

### 2. Speaking fluency (priority 1)
- **Shadowing**: sentences with native reference audio, speed control, record-and-compare.
- **Drills**: minimal pairs, tongue twisters, stress and rhythm, connected speech, filler-word reduction, dialogue role-play scripts.
- **Timed prompts**: prep timer then speak N seconds; useful phrases/connectors as hints; follow-up questions.
- **Recordings**: audio stored in object storage, metadata in `recordings` (duration, pauses, words/minute from learner-confirmed transcript, 1–5 self-rating). Objective measures (pace, pause count) are computed client-side from the audio signal; no automated "AI" scoring.
- Progress over time: pace, longest pause, daily speaking minutes.

### 3. Grammar
- Topics by CEFR level with English + Bangla explanations (including Bangla-vs-English contrasts).
- Exercise types: multiple choice, fill in the blank, sentence reorder, error correction, Bangla→English translation.
- Rule-based answer checking (normalized comparison against accepted answers); explanations per exercise.

### 4. Progress and motivation
- Daily goals (new words + speaking minutes), streaks (`progress/streak.ts`), XP, daily activity history, weekly summaries.
- Level estimate and "what to study next" derived from simple rules (due reviews, weak topics, goal gaps).

### 5. Later
- Listening (graded dialogues with transcripts), reading (graded short texts with tap-to-translate from our own dictionary), writing prompts with self-check rubrics.
- Teacher/mentor view and shared word lists.

## Content pipelines (backend, no AI)

| Pipeline | Input | Output |
| --- | --- | --- |
| `cefr-wordlist` | Open CEFR-tagged lists | `words` (lemma, POS, level) |
| `frequency-table` | Corpus frequency list | `words.frequency_rank` |
| `pronunciation` | CMUdict/IPA dictionaries | `words.ipa`, Bangla respelling rules |
| `bangla-meanings` | Editor-authored sheets (CSV/JSON) | `word_meanings`, `bn_learner_note` |
| `examples` | Curated sentence corpora (licensed) | `word_examples` |
| `audio-manifest` | Recorded/licensed native audio + manifest | `audio_url`, `shadowing_sentences` |
| `drills` | Editor-authored JSON | `speaking_drills`, `speaking_prompts` |
| `grammar` | Editor-authored markdown + JSON | `grammar_topics`, `grammar_exercises` |

Rules: idempotent upserts keyed by natural keys, dry-run mode, a `content_imports` row per run, new content lands as `DRAFT` and is published by an editor.

## Roadmap

1. **Foundation (this commit)**: schema, migrations, health, Swagger, read-only content endpoints, SM-2 scheduler, streak rules, answer checker, seed placeholders.
2. **Auth + learner state**: sign-up/login (email or phone), refresh sessions, profile, `UserWordState` endpoints (`GET /review/due`, `POST /review/answer`), daily activity and streak updates.
3. **Content pipelines**: importer CLI, first real datasets (CEFR A1–B2 word list, frequency ranks, IPA), editor admin endpoints, publish workflow.
4. **Speaking**: recording upload (signed URLs), drill/prompt sessions, pace/pause metrics, progress charts.
5. **Grammar**: full A1–B2 topic set, attempt history, weak-topic suggestions.
6. **Hardening**: rate limits per user, audit logs, backups, observability, Dockerfile + deploy workflow.
