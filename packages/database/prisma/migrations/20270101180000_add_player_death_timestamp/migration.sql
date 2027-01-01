-- Task 020-D-PRE: Persist player death timestamp for authoritative respawn countdown across disconnects
ALTER TABLE "character_stats"
ADD COLUMN IF NOT EXISTS "died_at" TIMESTAMP(3);
