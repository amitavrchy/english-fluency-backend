-- CreateEnum
CREATE TYPE "ContentType" AS ENUM ('MISSION', 'PHRASE', 'REHEARSAL', 'FIX', 'STORY', 'STORY_SERIES', 'SOUND_PAIR', 'GRAMMAR_LESSON', 'PLACEMENT');

-- AlterTable
ALTER TABLE "words" ADD COLUMN     "extra" JSONB;

-- CreateTable
CREATE TABLE "content_items" (
    "id" TEXT NOT NULL,
    "type" "ContentType" NOT NULL,
    "slug" VARCHAR(160) NOT NULL,
    "title" VARCHAR(300) NOT NULL,
    "level" "CefrLevel",
    "position" INTEGER NOT NULL DEFAULT 0,
    "data" JSONB NOT NULL,
    "status" "ContentStatus" NOT NULL DEFAULT 'PUBLISHED',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "content_items_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "content_items_type_status_level_position_idx" ON "content_items"("type", "status", "level", "position");

-- CreateIndex
CREATE UNIQUE INDEX "content_items_type_slug_key" ON "content_items"("type", "slug");

