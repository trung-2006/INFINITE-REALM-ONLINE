-- Task 020-C-HF: Enforce at most ONE ACTIVE DungeonCompletion per character_id at PostgreSQL level.
-- Clean up any historical duplicate ACTIVE rows (keeping only the most recently started run) before indexing.
WITH ranked_active AS (
  SELECT
    "id",
    ROW_NUMBER() OVER (PARTITION BY "character_id" ORDER BY "started_at" DESC, "id" DESC) AS rn
  FROM "dungeon_completions"
  WHERE "state" = 'ACTIVE'
)
UPDATE "dungeon_completions" dc
SET
  "state" = 'FAILED',
  "completed_at" = COALESCE(dc."completed_at", NOW())
FROM ranked_active ra
WHERE dc."id" = ra."id" AND ra.rn > 1;

CREATE UNIQUE INDEX IF NOT EXISTS "dungeon_completions_character_id_active_unique"
ON "dungeon_completions" ("character_id")
WHERE "state" = 'ACTIVE';
