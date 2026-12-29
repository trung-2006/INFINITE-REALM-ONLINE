import type { FullCharacterSnapshotDTO } from "@infinite-realm/shared";
import type { TrustedServerContext } from "./TrustedServerContext.js";

export interface VerifiedEnemyKillInput {
  readonly characterId: string;
  readonly enemyPreset: string;
  readonly enemyInstanceId: string;
  /** Optional active dungeon instance ID when the kill occurred inside a server-managed Dungeon. */
  readonly dungeonInstanceId?: string;
  /** Deterministic RNG hook for reproducible server tests (defaults to crypto-safe Math.random). */
  readonly rng?: () => number;
}

export interface VerifiedEnemyKillResult {
  readonly expGranted: number;
  readonly lootGranted: readonly { readonly itemId: string; readonly quantity: number }[];
  readonly lootDroppedDueToFullBag: readonly { readonly itemId: string; readonly quantity: number }[];
  readonly dungeonWaveCleared?: number;
  readonly dungeonBossDefeated?: boolean;
  readonly character: FullCharacterSnapshotDTO;
}

export interface VerifiedLootGrantInput {
  readonly characterId: string;
  readonly sourceEnemyPreset: string;
  readonly killEventId: string;
  readonly rng?: () => number;
}

export interface VerifiedNpcInteractionInput {
  readonly characterId: string;
  readonly npcId: string;
}

export interface VerifiedDungeonWaveClearInput {
  readonly characterId: string;
  readonly instanceId: string;
  readonly waveNumber: number;
}

export interface VerifiedDungeonCompletionInput {
  readonly characterId: string;
  readonly instanceId: string;
}

/**
 * Authoritative Gameplay Event Sink Interface (Task 014-A).
 *
 * Designed for direct integration with Colyseus authoritative rooms (`apps/realtime`)
 * in upcoming multiplayer combat tasks. Client HTTP requests can NEVER invoke these methods.
 */
export interface IAuthoritativeGameplaySink {
  recordVerifiedEnemyKill(
    ctx: TrustedServerContext,
    input: VerifiedEnemyKillInput,
  ): Promise<VerifiedEnemyKillResult>;

  grantVerifiedLoot(
    ctx: TrustedServerContext,
    input: VerifiedLootGrantInput,
  ): Promise<{
    readonly granted: readonly { readonly itemId: string; readonly quantity: number }[];
    readonly character: FullCharacterSnapshotDTO;
  }>;

  recordVerifiedNpcInteraction(
    ctx: TrustedServerContext,
    input: VerifiedNpcInteractionInput,
  ): Promise<FullCharacterSnapshotDTO>;

  recordVerifiedDungeonWaveClear(
    ctx: TrustedServerContext,
    input: VerifiedDungeonWaveClearInput,
  ): Promise<{ readonly instanceId: string; readonly wavesCleared: number }>;

  completeVerifiedDungeonRun(
    ctx: TrustedServerContext,
    input: VerifiedDungeonCompletionInput,
  ): Promise<{
    readonly instanceId: string;
    readonly completionTimeSeconds: number;
    readonly character: FullCharacterSnapshotDTO;
  }>;
}
