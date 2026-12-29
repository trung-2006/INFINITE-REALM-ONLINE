-- CreateEnum
CREATE TYPE "AccountStatus" AS ENUM ('ACTIVE', 'SUSPENDED', 'BANNED');

-- CreateEnum
CREATE TYPE "EquipmentSlot" AS ENUM ('WEAPON', 'HELMET', 'CHEST', 'GLOVES', 'BOOTS', 'ACCESSORY');

-- CreateEnum
CREATE TYPE "QuestState" AS ENUM ('LOCKED', 'AVAILABLE', 'ACTIVE', 'COMPLETED', 'CLAIMED');

-- CreateEnum
CREATE TYPE "DungeonRunState" AS ENUM ('ACTIVE', 'COMPLETED', 'FAILED');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "username" VARCHAR(32) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "accounts" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "password_hash" VARCHAR(255) NOT NULL,
    "status" "AccountStatus" NOT NULL DEFAULT 'ACTIVE',
    "last_login_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "player_sessions" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "token_hash" VARCHAR(128) NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "revoked_at" TIMESTAMP(3),
    "ip_address" VARCHAR(64),
    "user_agent" VARCHAR(255),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "player_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "characters" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "name" VARCHAR(32) NOT NULL,
    "class_name" VARCHAR(32) NOT NULL DEFAULT 'Adventurer',
    "map_id" VARCHAR(64) NOT NULL DEFAULT 'floor_01_aethelgard',
    "zone_id" VARCHAR(64) NOT NULL DEFAULT 'STARTING_CITY',
    "pos_x" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "pos_y" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "pos_z" DOUBLE PRECISION NOT NULL DEFAULT -7,
    "rotation_y" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "gold" INTEGER NOT NULL DEFAULT 0,
    "version" INTEGER NOT NULL DEFAULT 1,
    "deleted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "characters_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "character_stats" (
    "id" UUID NOT NULL,
    "character_id" UUID NOT NULL,
    "str" INTEGER NOT NULL DEFAULT 10,
    "vit" INTEGER NOT NULL DEFAULT 10,
    "agi" INTEGER NOT NULL DEFAULT 10,
    "dex" INTEGER NOT NULL DEFAULT 10,
    "current_hp" INTEGER NOT NULL DEFAULT 100,
    "current_mp" INTEGER NOT NULL DEFAULT 100,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "character_stats_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "character_progressions" (
    "id" UUID NOT NULL,
    "character_id" UUID NOT NULL,
    "level" INTEGER NOT NULL DEFAULT 1,
    "exp" INTEGER NOT NULL DEFAULT 0,
    "attribute_points" INTEGER NOT NULL DEFAULT 0,
    "total_kills" INTEGER NOT NULL DEFAULT 0,
    "unlocked_skill_ids" TEXT[] DEFAULT ARRAY['skill_crescent_slash']::TEXT[],
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "character_progressions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "inventories" (
    "id" UUID NOT NULL,
    "character_id" UUID NOT NULL,
    "capacity" INTEGER NOT NULL DEFAULT 30,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "inventories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "inventory_items" (
    "id" UUID NOT NULL,
    "inventory_id" UUID NOT NULL,
    "slot_index" INTEGER NOT NULL,
    "item_id" VARCHAR(64) NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "metadata" JSONB,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "inventory_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "equipments" (
    "id" UUID NOT NULL,
    "character_id" UUID NOT NULL,
    "slot" "EquipmentSlot" NOT NULL,
    "item_id" VARCHAR(64) NOT NULL,
    "equipped_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "equipments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "character_quests" (
    "id" UUID NOT NULL,
    "character_id" UUID NOT NULL,
    "quest_id" VARCHAR(64) NOT NULL,
    "state" "QuestState" NOT NULL DEFAULT 'AVAILABLE',
    "accepted_at" TIMESTAMP(3),
    "completed_at" TIMESTAMP(3),
    "claimed_at" TIMESTAMP(3),
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "character_quests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "character_quest_objectives" (
    "id" UUID NOT NULL,
    "character_quest_id" UUID NOT NULL,
    "objective_id" VARCHAR(64) NOT NULL,
    "current_count" INTEGER NOT NULL DEFAULT 0,
    "required_count" INTEGER NOT NULL,
    "completed" BOOLEAN NOT NULL DEFAULT false,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "character_quest_objectives_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dungeon_progresses" (
    "id" UUID NOT NULL,
    "character_id" UUID NOT NULL,
    "dungeon_id" VARCHAR(64) NOT NULL,
    "completion_count" INTEGER NOT NULL DEFAULT 0,
    "best_time_seconds" INTEGER,
    "last_completed_at" TIMESTAMP(3),
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "dungeon_progresses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dungeon_completions" (
    "id" UUID NOT NULL,
    "dungeon_progress_id" UUID NOT NULL,
    "character_id" UUID NOT NULL,
    "instance_id" VARCHAR(96) NOT NULL,
    "dungeon_id" VARCHAR(64) NOT NULL,
    "state" "DungeonRunState" NOT NULL DEFAULT 'ACTIVE',
    "waves_cleared" INTEGER NOT NULL DEFAULT 0,
    "boss_defeated" BOOLEAN NOT NULL DEFAULT false,
    "completion_time_seconds" INTEGER,
    "reward_claimed" BOOLEAN NOT NULL DEFAULT false,
    "reward_claimed_at" TIMESTAMP(3),
    "started_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completed_at" TIMESTAMP(3),

    CONSTRAINT "dungeon_completions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "users_username_key" ON "users"("username");

-- CreateIndex
CREATE INDEX "users_email_idx" ON "users"("email");

-- CreateIndex
CREATE INDEX "users_username_idx" ON "users"("username");

-- CreateIndex
CREATE UNIQUE INDEX "accounts_user_id_key" ON "accounts"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "player_sessions_token_hash_key" ON "player_sessions"("token_hash");

-- CreateIndex
CREATE INDEX "player_sessions_user_id_idx" ON "player_sessions"("user_id");

-- CreateIndex
CREATE INDEX "player_sessions_expires_at_idx" ON "player_sessions"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "characters_name_key" ON "characters"("name");

-- CreateIndex
CREATE INDEX "characters_user_id_deleted_at_idx" ON "characters"("user_id", "deleted_at");

-- CreateIndex
CREATE UNIQUE INDEX "character_stats_character_id_key" ON "character_stats"("character_id");

-- CreateIndex
CREATE UNIQUE INDEX "character_progressions_character_id_key" ON "character_progressions"("character_id");

-- CreateIndex
CREATE UNIQUE INDEX "inventories_character_id_key" ON "inventories"("character_id");

-- CreateIndex
CREATE INDEX "inventory_items_inventory_id_item_id_idx" ON "inventory_items"("inventory_id", "item_id");

-- CreateIndex
CREATE UNIQUE INDEX "inventory_items_inventory_id_slot_index_key" ON "inventory_items"("inventory_id", "slot_index");

-- CreateIndex
CREATE INDEX "equipments_character_id_idx" ON "equipments"("character_id");

-- CreateIndex
CREATE UNIQUE INDEX "equipments_character_id_slot_key" ON "equipments"("character_id", "slot");

-- CreateIndex
CREATE INDEX "character_quests_character_id_state_idx" ON "character_quests"("character_id", "state");

-- CreateIndex
CREATE UNIQUE INDEX "character_quests_character_id_quest_id_key" ON "character_quests"("character_id", "quest_id");

-- CreateIndex
CREATE UNIQUE INDEX "character_quest_objectives_character_quest_id_objective_id_key" ON "character_quest_objectives"("character_quest_id", "objective_id");

-- CreateIndex
CREATE INDEX "dungeon_progresses_character_id_idx" ON "dungeon_progresses"("character_id");

-- CreateIndex
CREATE UNIQUE INDEX "dungeon_progresses_character_id_dungeon_id_key" ON "dungeon_progresses"("character_id", "dungeon_id");

-- CreateIndex
CREATE UNIQUE INDEX "dungeon_completions_instance_id_key" ON "dungeon_completions"("instance_id");

-- CreateIndex
CREATE INDEX "dungeon_completions_character_id_dungeon_id_idx" ON "dungeon_completions"("character_id", "dungeon_id");

-- AddForeignKey
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "player_sessions" ADD CONSTRAINT "player_sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "characters" ADD CONSTRAINT "characters_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "character_stats" ADD CONSTRAINT "character_stats_character_id_fkey" FOREIGN KEY ("character_id") REFERENCES "characters"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "character_progressions" ADD CONSTRAINT "character_progressions_character_id_fkey" FOREIGN KEY ("character_id") REFERENCES "characters"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inventories" ADD CONSTRAINT "inventories_character_id_fkey" FOREIGN KEY ("character_id") REFERENCES "characters"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inventory_items" ADD CONSTRAINT "inventory_items_inventory_id_fkey" FOREIGN KEY ("inventory_id") REFERENCES "inventories"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equipments" ADD CONSTRAINT "equipments_character_id_fkey" FOREIGN KEY ("character_id") REFERENCES "characters"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "character_quests" ADD CONSTRAINT "character_quests_character_id_fkey" FOREIGN KEY ("character_id") REFERENCES "characters"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "character_quest_objectives" ADD CONSTRAINT "character_quest_objectives_character_quest_id_fkey" FOREIGN KEY ("character_quest_id") REFERENCES "character_quests"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dungeon_progresses" ADD CONSTRAINT "dungeon_progresses_character_id_fkey" FOREIGN KEY ("character_id") REFERENCES "characters"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dungeon_completions" ADD CONSTRAINT "dungeon_completions_dungeon_progress_id_fkey" FOREIGN KEY ("dungeon_progress_id") REFERENCES "dungeon_progresses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dungeon_completions" ADD CONSTRAINT "dungeon_completions_character_id_fkey" FOREIGN KEY ("character_id") REFERENCES "characters"("id") ON DELETE CASCADE ON UPDATE CASCADE;
