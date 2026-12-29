-- CreateEnum
CREATE TYPE "GuildRank" AS ENUM ('GUILD_LEADER', 'VICE_LEADER', 'OFFICER', 'MEMBER');

-- CreateEnum
CREATE TYPE "GuildInvitationStatus" AS ENUM ('PENDING', 'ACCEPTED', 'DECLINED', 'EXPIRED', 'CANCELLED');

-- CreateTable
CREATE TABLE "guilds" (
    "id" UUID NOT NULL,
    "name" VARCHAR(32) NOT NULL,
    "normalized_name" VARCHAR(32) NOT NULL,
    "description" VARCHAR(240) NOT NULL DEFAULT '',
    "announcement" VARCHAR(300) NOT NULL DEFAULT '',
    "emblem" VARCHAR(32) NOT NULL DEFAULT 'aether_crest',
    "leader_id" UUID NOT NULL,
    "level" INTEGER NOT NULL DEFAULT 1,
    "experience" INTEGER NOT NULL DEFAULT 0,
    "max_members" INTEGER NOT NULL DEFAULT 50,
    "member_count" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "guilds_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "guild_members" (
    "id" UUID NOT NULL,
    "guild_id" UUID NOT NULL,
    "character_id" UUID NOT NULL,
    "rank" "GuildRank" NOT NULL DEFAULT 'MEMBER',
    "joined_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "guild_members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "guild_invitations" (
    "id" UUID NOT NULL,
    "guild_id" UUID NOT NULL,
    "inviter_character_id" UUID NOT NULL,
    "target_character_id" UUID NOT NULL,
    "status" "GuildInvitationStatus" NOT NULL DEFAULT 'PENDING',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "resolved_at" TIMESTAMP(3),

    CONSTRAINT "guild_invitations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "guild_activity_logs" (
    "id" UUID NOT NULL,
    "guild_id" UUID NOT NULL,
    "actor_character_id" UUID,
    "actor_name" VARCHAR(32),
    "action_type" VARCHAR(40) NOT NULL,
    "summary" VARCHAR(240) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "guild_activity_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "guilds_normalized_name_key" ON "guilds"("normalized_name");

-- CreateIndex
CREATE INDEX "guilds_level_idx" ON "guilds"("level");

-- CreateIndex
CREATE INDEX "guilds_leader_id_idx" ON "guilds"("leader_id");

-- CreateIndex
CREATE UNIQUE INDEX "guild_members_character_id_key" ON "guild_members"("character_id");

-- CreateIndex
CREATE INDEX "guild_members_guild_id_rank_idx" ON "guild_members"("guild_id", "rank");

-- CreateIndex
CREATE INDEX "guild_invitations_target_character_id_status_expires_at_idx" ON "guild_invitations"("target_character_id", "status", "expires_at");

-- CreateIndex
CREATE INDEX "guild_invitations_guild_id_target_character_id_status_idx" ON "guild_invitations"("guild_id", "target_character_id", "status");

-- CreateIndex
CREATE INDEX "guild_activity_logs_guild_id_created_at_idx" ON "guild_activity_logs"("guild_id", "created_at");

-- AddForeignKey
ALTER TABLE "guilds" ADD CONSTRAINT "guilds_leader_id_fkey" FOREIGN KEY ("leader_id") REFERENCES "characters"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "guild_members" ADD CONSTRAINT "guild_members_guild_id_fkey" FOREIGN KEY ("guild_id") REFERENCES "guilds"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "guild_members" ADD CONSTRAINT "guild_members_character_id_fkey" FOREIGN KEY ("character_id") REFERENCES "characters"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "guild_invitations" ADD CONSTRAINT "guild_invitations_guild_id_fkey" FOREIGN KEY ("guild_id") REFERENCES "guilds"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "guild_invitations" ADD CONSTRAINT "guild_invitations_inviter_character_id_fkey" FOREIGN KEY ("inviter_character_id") REFERENCES "characters"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "guild_invitations" ADD CONSTRAINT "guild_invitations_target_character_id_fkey" FOREIGN KEY ("target_character_id") REFERENCES "characters"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "guild_activity_logs" ADD CONSTRAINT "guild_activity_logs_guild_id_fkey" FOREIGN KEY ("guild_id") REFERENCES "guilds"("id") ON DELETE CASCADE ON UPDATE CASCADE;
