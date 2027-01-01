-- Task 020-C-HF2: Persistent Party Dungeon Sessions & Participants (PostgreSQL 17, no Redis)

CREATE TYPE "PartyDungeonParticipantStatus" AS ENUM ('ALLOWED', 'JOINED', 'EXITED', 'COMPLETED', 'FAILED');

CREATE TABLE "party_dungeon_sessions" (
    "id" UUID NOT NULL,
    "party_id" VARCHAR(64) NOT NULL,
    "dungeon_id" VARCHAR(64) NOT NULL,
    "leader_character_id" UUID NOT NULL,
    "simulation_instance_id" VARCHAR(96) NOT NULL,
    "room_instance_key" VARCHAR(96) NOT NULL DEFAULT 'floor_01_shared',
    "state" "DungeonRunState" NOT NULL DEFAULT 'ACTIVE',
    "waves_cleared" INTEGER NOT NULL DEFAULT 0,
    "boss_defeated" BOOLEAN NOT NULL DEFAULT false,
    "join_locked" BOOLEAN NOT NULL DEFAULT false,
    "failure_reason" VARCHAR(160),
    "started_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completed_at" TIMESTAMP(3),
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "party_dungeon_sessions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "party_dungeon_participants" (
    "id" UUID NOT NULL,
    "session_id" UUID NOT NULL,
    "character_id" UUID NOT NULL,
    "dungeon_completion_id" UUID,
    "db_instance_id" VARCHAR(96),
    "status" "PartyDungeonParticipantStatus" NOT NULL DEFAULT 'ALLOWED',
    "is_leader" BOOLEAN NOT NULL DEFAULT false,
    "joined_at" TIMESTAMP(3),
    "exited_at" TIMESTAMP(3),
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "party_dungeon_participants_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "party_dungeon_sessions_simulation_instance_id_key" ON "party_dungeon_sessions"("simulation_instance_id");
CREATE INDEX "party_dungeon_sessions_party_id_state_idx" ON "party_dungeon_sessions"("party_id", "state");
CREATE INDEX "party_dungeon_sessions_state_started_at_idx" ON "party_dungeon_sessions"("state", "started_at");
-- Enforce at most ONE ACTIVE Party Dungeon session per party_id at database level
CREATE UNIQUE INDEX "party_dungeon_sessions_party_id_active_unique" ON "party_dungeon_sessions"("party_id") WHERE "state" = 'ACTIVE';

CREATE UNIQUE INDEX "party_dungeon_participants_dungeon_completion_id_key" ON "party_dungeon_participants"("dungeon_completion_id");
CREATE UNIQUE INDEX "party_dungeon_participants_db_instance_id_key" ON "party_dungeon_participants"("db_instance_id");
CREATE UNIQUE INDEX "party_dungeon_participants_session_id_character_id_key" ON "party_dungeon_participants"("session_id", "character_id");
CREATE INDEX "party_dungeon_participants_character_id_status_idx" ON "party_dungeon_participants"("character_id", "status");

ALTER TABLE "party_dungeon_sessions"
    ADD CONSTRAINT "party_dungeon_sessions_leader_character_id_fkey"
    FOREIGN KEY ("leader_character_id") REFERENCES "characters"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "party_dungeon_participants"
    ADD CONSTRAINT "party_dungeon_participants_session_id_fkey"
    FOREIGN KEY ("session_id") REFERENCES "party_dungeon_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "party_dungeon_participants"
    ADD CONSTRAINT "party_dungeon_participants_character_id_fkey"
    FOREIGN KEY ("character_id") REFERENCES "characters"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "party_dungeon_participants"
    ADD CONSTRAINT "party_dungeon_participants_dungeon_completion_id_fkey"
    FOREIGN KEY ("dungeon_completion_id") REFERENCES "dungeon_completions"("id") ON DELETE SET NULL ON UPDATE CASCADE;
