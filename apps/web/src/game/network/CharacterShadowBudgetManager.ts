import type { AbstractMesh, ShadowGenerator } from "@babylonjs/core";

export interface ShadowBudgetConfig {
  /** Maximum number of remote players allowed to cast real-time shadows simultaneously. */
  readonly maxRemoteShadowCasters: number;
  /** Maximum distance from local player for remote shadow eligibility. */
  readonly maxShadowDistanceMeters: number;
  /** Hysteresis margin to prevent shadow pop-in flicker at the distance cutoff. */
  readonly hysteresisMeters: number;
  /** Rebalance cadence in seconds so we don't sort every frame. */
  readonly rebalanceIntervalSec: number;
}

export const DEFAULT_SHADOW_BUDGET_CONFIG: ShadowBudgetConfig = {
  maxRemoteShadowCasters: 2,
  maxShadowDistanceMeters: 15,
  hysteresisMeters: 1.5,
  rebalanceIntervalSec: 0.2,
};

export interface ShadowBudgetCandidate {
  readonly id: string;
  readonly distanceMeters: number;
  readonly eligible: boolean;
  readonly getMeshes: () => readonly AbstractMesh[];
}

export interface ShadowBudgetDiagnostics {
  readonly maxRemoteShadowCasters: number;
  readonly activeRemoteShadowPlayerCount: number;
  readonly activeRemoteShadowPlayerIds: readonly string[];
  readonly activeRemoteShadowMeshCount: number;
}

/**
 * Manages real-time shadow casting budget exclusively for Remote Players.
 * - Local Player shadows remain permanently full-quality outside this budget.
 * - Prioritizes the closest NEAR remote players up to `maxRemoteShadowCasters`.
 * - Deterministically tracks every registered mesh so disconnect, LOD transitions,
 *   equipment swaps, and map switches leave 0 stale shadow casters.
 */
export class CharacterShadowBudgetManager {
  private shadowGenerator?: ShadowGenerator;
  private readonly config: ShadowBudgetConfig;
  private readonly grantedByPlayer = new Map<string, Set<AbstractMesh>>();
  private accumSec = 0;
  private dirty = true;

  constructor(
    shadowGenerator?: ShadowGenerator,
    config: Partial<ShadowBudgetConfig> = {},
  ) {
    this.shadowGenerator = shadowGenerator;
    this.config = { ...DEFAULT_SHADOW_BUDGET_CONFIG, ...config };
  }

  public getConfig(): ShadowBudgetConfig {
    return this.config;
  }

  public markDirty(): void {
    this.dirty = true;
  }

  public setShadowGenerator(next?: ShadowGenerator): void {
    if (this.shadowGenerator === next) return;
    this.revokeAll();
    this.shadowGenerator = next;
    this.dirty = true;
  }

  public removePlayer(playerId: string): void {
    const meshes = this.grantedByPlayer.get(playerId);
    if (!meshes) return;
    if (this.shadowGenerator) {
      for (const m of meshes) {
        this.shadowGenerator.removeShadowCaster(m);
      }
    }
    meshes.clear();
    this.grantedByPlayer.delete(playerId);
    this.dirty = true;
  }

  /**
   * Re-syncs mesh list for a player that currently holds a shadow slot (e.g. after GLB swap or weapon change).
   */
  public refreshPlayerMeshes(playerId: string, meshes: readonly AbstractMesh[]): void {
    const existing = this.grantedByPlayer.get(playerId);
    if (!existing || !this.shadowGenerator) return;

    const nextSet = new Set<AbstractMesh>();
    for (const m of meshes) {
      if (!m.isDisposed()) {
        nextSet.add(m);
      }
    }

    for (const oldMesh of existing) {
      if (!nextSet.has(oldMesh)) {
        this.shadowGenerator.removeShadowCaster(oldMesh);
      }
    }
    for (const newMesh of nextSet) {
      if (!existing.has(newMesh)) {
        this.shadowGenerator.addShadowCaster(newMesh);
      }
    }
    this.grantedByPlayer.set(playerId, nextSet);
  }

  public update(dt: number, candidates: readonly ShadowBudgetCandidate[]): void {
    this.accumSec += dt;
    if (!this.dirty && this.accumSec < this.config.rebalanceIntervalSec) {
      return;
    }
    this.accumSec = 0;
    this.dirty = false;

    if (!this.shadowGenerator || this.config.maxRemoteShadowCasters <= 0) {
      this.revokeAll();
      return;
    }

    // Filter eligible candidates with hysteresis so players near boundary don't pop shadows
    const eligible: ShadowBudgetCandidate[] = [];
    for (const c of candidates) {
      if (!c.eligible) continue;
      const alreadyGranted = this.grantedByPlayer.has(c.id);
      const maxDist = alreadyGranted
        ? this.config.maxShadowDistanceMeters
        : Math.max(1, this.config.maxShadowDistanceMeters - this.config.hysteresisMeters);
      if (c.distanceMeters <= maxDist) {
        eligible.push(c);
      }
    }

    // Sort closest first (tiny bias toward already-granted players to prevent tie flickering)
    eligible.sort((a, b) => {
      const aBias = this.grantedByPlayer.has(a.id) ? -0.35 : 0;
      const bBias = this.grantedByPlayer.has(b.id) ? -0.35 : 0;
      return a.distanceMeters + aBias - (b.distanceMeters + bBias);
    });

    const selected = eligible.slice(0, this.config.maxRemoteShadowCasters);
    const selectedIds = new Set(selected.map((s) => s.id));

    // Revoke players no longer in budget
    for (const existingId of Array.from(this.grantedByPlayer.keys())) {
      if (!selectedIds.has(existingId)) {
        this.removePlayer(existingId);
      }
    }

    // Grant or refresh selected players
    for (const cand of selected) {
      const meshes = cand.getMeshes();
      if (this.grantedByPlayer.has(cand.id)) {
        this.refreshPlayerMeshes(cand.id, meshes);
      } else {
        const meshSet = new Set<AbstractMesh>();
        for (const m of meshes) {
          if (!m.isDisposed()) {
            this.shadowGenerator.addShadowCaster(m);
            meshSet.add(m);
          }
        }
        this.grantedByPlayer.set(cand.id, meshSet);
      }
    }
  }

  public getDiagnostics(): ShadowBudgetDiagnostics {
    let meshCount = 0;
    for (const set of this.grantedByPlayer.values()) {
      for (const m of set) {
        if (!m.isDisposed()) meshCount += 1;
      }
    }
    return {
      maxRemoteShadowCasters: this.config.maxRemoteShadowCasters,
      activeRemoteShadowPlayerCount: this.grantedByPlayer.size,
      activeRemoteShadowPlayerIds: Array.from(this.grantedByPlayer.keys()),
      activeRemoteShadowMeshCount: meshCount,
    };
  }

  public revokeAll(): void {
    if (this.shadowGenerator) {
      for (const set of this.grantedByPlayer.values()) {
        for (const m of set) {
          this.shadowGenerator.removeShadowCaster(m);
        }
        set.clear();
      }
    }
    this.grantedByPlayer.clear();
  }

  public dispose(): void {
    this.revokeAll();
    this.shadowGenerator = undefined;
  }
}
