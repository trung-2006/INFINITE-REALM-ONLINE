-- Task 020-D-PRE-HF1: Online Realtime session lease & durable consumable request idempotency
ALTER TABLE "characters"
ADD COLUMN IF NOT EXISTS "online_room_id" VARCHAR(64),
ADD COLUMN IF NOT EXISTS "online_lease_expires_at" TIMESTAMP(3);

CREATE TABLE IF NOT EXISTS "consumable_use_requests" (
  "id" UUID NOT NULL,
  "character_id" UUID NOT NULL,
  "request_id" VARCHAR(64) NOT NULL,
  "slot_index" INTEGER NOT NULL,
  "item_id" VARCHAR(64) NOT NULL,
  "item_name" VARCHAR(64) NOT NULL,
  "healed_hp" INTEGER NOT NULL DEFAULT 0,
  "restored_mp" INTEGER NOT NULL DEFAULT 0,
  "result_hp" INTEGER NOT NULL,
  "result_mp" INTEGER NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expires_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "consumable_use_requests_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "consumable_use_requests_character_id_fkey" FOREIGN KEY ("character_id") REFERENCES "characters"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "consumable_use_requests_character_id_request_id_key"
ON "consumable_use_requests"("character_id", "request_id");

CREATE INDEX IF NOT EXISTS "consumable_use_requests_expires_at_idx"
ON "consumable_use_requests"("expires_at");
