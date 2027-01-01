-- Task 020-D: Persistent Guided HUD & Floor 1 Tutorial Progress
-- Completely isolated from Quests, EXP, Gold, Inventory, Equipment, and Dungeon Unlock.
-- Strictly scoped per character via UNIQUE (character_id) with ON DELETE CASCADE.

CREATE TABLE "character_tutorial_progresses" (
    "id" UUID NOT NULL,
    "character_id" UUID NOT NULL,
    "floor_id" VARCHAR(32) NOT NULL DEFAULT 'floor_01',
    "current_step_id" VARCHAR(64) NOT NULL DEFAULT 'tut_f1_welcome_controls',
    "completed_step_ids" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "dismissed_hint_ids" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "skipped" BOOLEAN NOT NULL DEFAULT false,
    "paused" BOOLEAN NOT NULL DEFAULT false,
    "completed" BOOLEAN NOT NULL DEFAULT false,
    "completed_at" TIMESTAMP(3),
    "skipped_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "character_tutorial_progresses_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "character_tutorial_progresses_character_id_key"
    ON "character_tutorial_progresses"("character_id");

CREATE INDEX "character_tutorial_progresses_floor_id_idx"
    ON "character_tutorial_progresses"("floor_id");

ALTER TABLE "character_tutorial_progresses"
    ADD CONSTRAINT "character_tutorial_progresses_character_id_fkey"
    FOREIGN KEY ("character_id") REFERENCES "characters"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
