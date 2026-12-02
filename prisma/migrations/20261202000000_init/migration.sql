-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('LEARNER', 'EDITOR', 'ADMIN');

-- CreateEnum
CREATE TYPE "CefrLevel" AS ENUM ('A1', 'A2', 'B1', 'B2', 'C1', 'C2');

-- CreateEnum
CREATE TYPE "PartOfSpeech" AS ENUM ('NOUN', 'VERB', 'ADJECTIVE', 'ADVERB', 'PRONOUN', 'PREPOSITION', 'CONJUNCTION', 'INTERJECTION', 'DETERMINER', 'PHRASAL_VERB', 'IDIOM', 'PHRASE');

-- CreateEnum
CREATE TYPE "ContentStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "RelationType" AS ENUM ('SYNONYM', 'ANTONYM', 'COLLOCATION', 'DERIVED_FORM', 'CONFUSABLE');

-- CreateEnum
CREATE TYPE "WordLearningState" AS ENUM ('NEW', 'LEARNING', 'REVIEW', 'RELEARNING', 'MASTERED');

-- CreateEnum
CREATE TYPE "ReviewRating" AS ENUM ('AGAIN', 'HARD', 'GOOD', 'EASY');

-- CreateEnum
CREATE TYPE "ReviewMode" AS ENUM ('FLASHCARD', 'MULTIPLE_CHOICE', 'TYPING', 'LISTENING', 'SPEAK_ALOUD');

-- CreateEnum
CREATE TYPE "SpeakingDrillType" AS ENUM ('SHADOWING', 'READ_ALOUD', 'MINIMAL_PAIRS', 'TONGUE_TWISTER', 'STRESS_RHYTHM', 'FILLER_REDUCTION', 'DIALOGUE_ROLE_PLAY');

-- CreateEnum
CREATE TYPE "RecordingKind" AS ENUM ('SHADOWING', 'DRILL', 'TIMED_PROMPT', 'FREE_SPEECH');

-- CreateEnum
CREATE TYPE "GrammarExerciseType" AS ENUM ('MULTIPLE_CHOICE', 'FILL_IN_THE_BLANK', 'SENTENCE_REORDER', 'ERROR_CORRECTION', 'TRANSLATE_BN_TO_EN');

-- CreateEnum
CREATE TYPE "ImportStatus" AS ENUM ('PENDING', 'RUNNING', 'SUCCEEDED', 'FAILED');

-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "email" VARCHAR(254),
    "phone" VARCHAR(20),
    "password_hash" TEXT,
    "name" VARCHAR(200) NOT NULL,
    "role" "UserRole" NOT NULL DEFAULT 'LEARNER',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_sessions" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "refresh_token_hash" TEXT NOT NULL,
    "user_agent" VARCHAR(500),
    "expires_at" TIMESTAMP(3) NOT NULL,
    "revoked_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "learner_profiles" (
    "user_id" TEXT NOT NULL,
    "native_language" VARCHAR(8) NOT NULL DEFAULT 'bn',
    "current_level" "CefrLevel" NOT NULL DEFAULT 'A1',
    "target_level" "CefrLevel" NOT NULL DEFAULT 'B2',
    "daily_new_word_goal" INTEGER NOT NULL DEFAULT 10,
    "daily_speaking_goal_min" INTEGER NOT NULL DEFAULT 10,
    "timezone" VARCHAR(64) NOT NULL DEFAULT 'Asia/Dhaka',
    "current_streak" INTEGER NOT NULL DEFAULT 0,
    "longest_streak" INTEGER NOT NULL DEFAULT 0,
    "last_active_date" DATE,
    "total_xp" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "learner_profiles_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "words" (
    "id" TEXT NOT NULL,
    "lemma" VARCHAR(120) NOT NULL,
    "part_of_speech" "PartOfSpeech" NOT NULL,
    "level" "CefrLevel" NOT NULL,
    "ipa" VARCHAR(120),
    "bangla_pronunciation" VARCHAR(160),
    "audio_url" VARCHAR(500),
    "frequency_rank" INTEGER,
    "bn_learner_note" TEXT,
    "status" "ContentStatus" NOT NULL DEFAULT 'DRAFT',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "words_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "word_meanings" (
    "id" TEXT NOT NULL,
    "word_id" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "bn_meaning" TEXT NOT NULL,
    "en_definition" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "word_meanings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "word_examples" (
    "id" TEXT NOT NULL,
    "word_id" TEXT NOT NULL,
    "sentence" TEXT NOT NULL,
    "bn_translation" TEXT NOT NULL,
    "audio_url" VARCHAR(500),
    "level" "CefrLevel",
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "word_examples_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "word_relations" (
    "id" TEXT NOT NULL,
    "from_word_id" TEXT NOT NULL,
    "to_word_id" TEXT,
    "type" "RelationType" NOT NULL,
    "text" VARCHAR(200),

    CONSTRAINT "word_relations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "word_lists" (
    "id" TEXT NOT NULL,
    "slug" VARCHAR(120) NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "bn_title" VARCHAR(200),
    "description" TEXT,
    "level" "CefrLevel",
    "status" "ContentStatus" NOT NULL DEFAULT 'DRAFT',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "word_lists_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "word_list_items" (
    "list_id" TEXT NOT NULL,
    "word_id" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "word_list_items_pkey" PRIMARY KEY ("list_id","word_id")
);

-- CreateTable
CREATE TABLE "user_word_states" (
    "user_id" TEXT NOT NULL,
    "word_id" TEXT NOT NULL,
    "state" "WordLearningState" NOT NULL DEFAULT 'NEW',
    "ease_factor" DOUBLE PRECISION NOT NULL DEFAULT 2.5,
    "interval_days" INTEGER NOT NULL DEFAULT 0,
    "repetitions" INTEGER NOT NULL DEFAULT 0,
    "lapses" INTEGER NOT NULL DEFAULT 0,
    "due_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_reviewed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "user_word_states_pkey" PRIMARY KEY ("user_id","word_id")
);

-- CreateTable
CREATE TABLE "review_logs" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "word_id" TEXT NOT NULL,
    "mode" "ReviewMode" NOT NULL DEFAULT 'FLASHCARD',
    "rating" "ReviewRating" NOT NULL,
    "response_time_ms" INTEGER,
    "interval_before" INTEGER NOT NULL,
    "interval_after" INTEGER NOT NULL,
    "ease_after" DOUBLE PRECISION NOT NULL,
    "reviewed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "review_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "shadowing_sentences" (
    "id" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "bn_translation" TEXT NOT NULL,
    "ipa" TEXT,
    "audio_url" VARCHAR(500) NOT NULL,
    "duration_ms" INTEGER NOT NULL,
    "reference_wpm" INTEGER,
    "topic" VARCHAR(80),
    "level" "CefrLevel" NOT NULL,
    "status" "ContentStatus" NOT NULL DEFAULT 'DRAFT',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "shadowing_sentences_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "speaking_drills" (
    "id" TEXT NOT NULL,
    "slug" VARCHAR(120) NOT NULL,
    "type" "SpeakingDrillType" NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "bn_title" VARCHAR(200),
    "instructions" TEXT NOT NULL,
    "bn_instructions" TEXT,
    "level" "CefrLevel" NOT NULL,
    "items" JSONB NOT NULL,
    "status" "ContentStatus" NOT NULL DEFAULT 'DRAFT',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "speaking_drills_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "speaking_prompts" (
    "id" TEXT NOT NULL,
    "prompt" TEXT NOT NULL,
    "bn_prompt" TEXT,
    "topic" VARCHAR(80),
    "level" "CefrLevel" NOT NULL,
    "prep_seconds" INTEGER NOT NULL DEFAULT 15,
    "speak_seconds" INTEGER NOT NULL DEFAULT 60,
    "useful_phrases" JSONB NOT NULL DEFAULT '[]',
    "follow_up_questions" JSONB NOT NULL DEFAULT '[]',
    "status" "ContentStatus" NOT NULL DEFAULT 'DRAFT',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "speaking_prompts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "recordings" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "kind" "RecordingKind" NOT NULL,
    "content_id" TEXT,
    "storage_key" VARCHAR(500) NOT NULL,
    "mime_type" VARCHAR(80) NOT NULL,
    "duration_ms" INTEGER NOT NULL,
    "words_per_minute" INTEGER,
    "pause_count" INTEGER,
    "longest_pause_ms" INTEGER,
    "self_rating" INTEGER,
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "recordings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "grammar_topics" (
    "id" TEXT NOT NULL,
    "slug" VARCHAR(120) NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "bn_title" VARCHAR(200),
    "level" "CefrLevel" NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "explanation" TEXT NOT NULL,
    "bn_explanation" TEXT,
    "status" "ContentStatus" NOT NULL DEFAULT 'DRAFT',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "grammar_topics_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "grammar_exercises" (
    "id" TEXT NOT NULL,
    "topic_id" TEXT NOT NULL,
    "type" "GrammarExerciseType" NOT NULL,
    "prompt" TEXT NOT NULL,
    "options" JSONB,
    "answers" JSONB NOT NULL,
    "explanation" TEXT,
    "bn_explanation" TEXT,
    "position" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "grammar_exercises_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "grammar_attempts" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "exercise_id" TEXT NOT NULL,
    "answer" TEXT NOT NULL,
    "is_correct" BOOLEAN NOT NULL,
    "attempted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "grammar_attempts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "daily_activity" (
    "user_id" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "new_words" INTEGER NOT NULL DEFAULT 0,
    "words_reviewed" INTEGER NOT NULL DEFAULT 0,
    "speaking_seconds" INTEGER NOT NULL DEFAULT 0,
    "grammar_answered" INTEGER NOT NULL DEFAULT 0,
    "grammar_correct" INTEGER NOT NULL DEFAULT 0,
    "xp_earned" INTEGER NOT NULL DEFAULT 0,
    "goal_met" BOOLEAN NOT NULL DEFAULT false,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "daily_activity_pkey" PRIMARY KEY ("user_id","date")
);

-- CreateTable
CREATE TABLE "content_imports" (
    "id" TEXT NOT NULL,
    "kind" VARCHAR(80) NOT NULL,
    "source" VARCHAR(300) NOT NULL,
    "status" "ImportStatus" NOT NULL DEFAULT 'PENDING',
    "rows_read" INTEGER NOT NULL DEFAULT 0,
    "rows_created" INTEGER NOT NULL DEFAULT 0,
    "rows_updated" INTEGER NOT NULL DEFAULT 0,
    "rows_skipped" INTEGER NOT NULL DEFAULT 0,
    "error" TEXT,
    "started_at" TIMESTAMP(3),
    "finished_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "content_imports_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "users_phone_key" ON "users"("phone");

-- CreateIndex
CREATE UNIQUE INDEX "user_sessions_refresh_token_hash_key" ON "user_sessions"("refresh_token_hash");

-- CreateIndex
CREATE INDEX "user_sessions_user_id_idx" ON "user_sessions"("user_id");

-- CreateIndex
CREATE INDEX "words_level_status_idx" ON "words"("level", "status");

-- CreateIndex
CREATE INDEX "words_frequency_rank_idx" ON "words"("frequency_rank");

-- CreateIndex
CREATE UNIQUE INDEX "words_lemma_part_of_speech_key" ON "words"("lemma", "part_of_speech");

-- CreateIndex
CREATE UNIQUE INDEX "word_meanings_word_id_position_key" ON "word_meanings"("word_id", "position");

-- CreateIndex
CREATE INDEX "word_examples_word_id_idx" ON "word_examples"("word_id");

-- CreateIndex
CREATE INDEX "word_relations_from_word_id_type_idx" ON "word_relations"("from_word_id", "type");

-- CreateIndex
CREATE UNIQUE INDEX "word_lists_slug_key" ON "word_lists"("slug");

-- CreateIndex
CREATE INDEX "word_list_items_list_id_position_idx" ON "word_list_items"("list_id", "position");

-- CreateIndex
CREATE INDEX "user_word_states_user_id_due_at_idx" ON "user_word_states"("user_id", "due_at");

-- CreateIndex
CREATE INDEX "user_word_states_user_id_state_idx" ON "user_word_states"("user_id", "state");

-- CreateIndex
CREATE INDEX "review_logs_user_id_reviewed_at_idx" ON "review_logs"("user_id", "reviewed_at");

-- CreateIndex
CREATE INDEX "review_logs_word_id_idx" ON "review_logs"("word_id");

-- CreateIndex
CREATE INDEX "shadowing_sentences_level_topic_status_idx" ON "shadowing_sentences"("level", "topic", "status");

-- CreateIndex
CREATE UNIQUE INDEX "speaking_drills_slug_key" ON "speaking_drills"("slug");

-- CreateIndex
CREATE INDEX "speaking_drills_type_level_status_idx" ON "speaking_drills"("type", "level", "status");

-- CreateIndex
CREATE INDEX "speaking_prompts_level_topic_status_idx" ON "speaking_prompts"("level", "topic", "status");

-- CreateIndex
CREATE INDEX "recordings_user_id_created_at_idx" ON "recordings"("user_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "grammar_topics_slug_key" ON "grammar_topics"("slug");

-- CreateIndex
CREATE INDEX "grammar_topics_level_position_idx" ON "grammar_topics"("level", "position");

-- CreateIndex
CREATE INDEX "grammar_exercises_topic_id_position_idx" ON "grammar_exercises"("topic_id", "position");

-- CreateIndex
CREATE INDEX "grammar_attempts_user_id_attempted_at_idx" ON "grammar_attempts"("user_id", "attempted_at");

-- CreateIndex
CREATE INDEX "grammar_attempts_exercise_id_idx" ON "grammar_attempts"("exercise_id");

-- CreateIndex
CREATE INDEX "content_imports_kind_created_at_idx" ON "content_imports"("kind", "created_at");

-- AddForeignKey
ALTER TABLE "user_sessions" ADD CONSTRAINT "user_sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "learner_profiles" ADD CONSTRAINT "learner_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "word_meanings" ADD CONSTRAINT "word_meanings_word_id_fkey" FOREIGN KEY ("word_id") REFERENCES "words"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "word_examples" ADD CONSTRAINT "word_examples_word_id_fkey" FOREIGN KEY ("word_id") REFERENCES "words"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "word_relations" ADD CONSTRAINT "word_relations_from_word_id_fkey" FOREIGN KEY ("from_word_id") REFERENCES "words"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "word_relations" ADD CONSTRAINT "word_relations_to_word_id_fkey" FOREIGN KEY ("to_word_id") REFERENCES "words"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "word_list_items" ADD CONSTRAINT "word_list_items_list_id_fkey" FOREIGN KEY ("list_id") REFERENCES "word_lists"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "word_list_items" ADD CONSTRAINT "word_list_items_word_id_fkey" FOREIGN KEY ("word_id") REFERENCES "words"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_word_states" ADD CONSTRAINT "user_word_states_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_word_states" ADD CONSTRAINT "user_word_states_word_id_fkey" FOREIGN KEY ("word_id") REFERENCES "words"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "review_logs" ADD CONSTRAINT "review_logs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recordings" ADD CONSTRAINT "recordings_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "grammar_exercises" ADD CONSTRAINT "grammar_exercises_topic_id_fkey" FOREIGN KEY ("topic_id") REFERENCES "grammar_topics"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "grammar_attempts" ADD CONSTRAINT "grammar_attempts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "grammar_attempts" ADD CONSTRAINT "grammar_attempts_exercise_id_fkey" FOREIGN KEY ("exercise_id") REFERENCES "grammar_exercises"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "daily_activity" ADD CONSTRAINT "daily_activity_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

