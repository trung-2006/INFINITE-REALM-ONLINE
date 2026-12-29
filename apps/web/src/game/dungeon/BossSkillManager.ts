import { Color3, Mesh, MeshBuilder, Scene, StandardMaterial, Vector3 } from "@babylonjs/core";
import type {
  ActiveTelegraphZone,
  BossConfig,
  BossPhaseConfig,
  BossSkillConfig,
  BossSkillId,
} from "./types/Boss.types";

interface TelegraphVisualHandle {
  readonly zone: ActiveTelegraphZone;
  readonly outerRing: Mesh;
  readonly fillDisk: Mesh;
  readonly outerMat: StandardMaterial;
  readonly fillMat: StandardMaterial;
}

interface DetonationVfxHandle {
  readonly mesh: Mesh;
  readonly mat: StandardMaterial;
  elapsed: number;
  readonly duration: number;
}

export interface BossSkillExecutionHit {
  readonly skillId: BossSkillId;
  readonly skillName: string;
  readonly damage: number;
  readonly playerHit: boolean;
}

/**
 * Manages Boss skill cooldowns, 3D ground telegraph danger zones, AoE hit validation
 * (player dodges cleanly by moving outside the red/orange/crimson telegraph circle),
 * detonation VFX, and strict mesh/material cleanup.
 */
export class BossSkillManager {
  private readonly scene: Scene;
  private readonly config: BossConfig;
  private readonly skillsById = new Map<BossSkillId, BossSkillConfig>();
  private readonly cooldowns = new Map<BossSkillId, number>();

  private activeSkill: BossSkillConfig | null = null;
  private activeTelegraphs: TelegraphVisualHandle[] = [];
  private activeDetonations: DetonationVfxHandle[] = [];
  private telegraphElapsed = 0;
  private telegraphDuration = 0;
  private telegraphSeq = 0;

  constructor(scene: Scene, config: BossConfig) {
    this.scene = scene;
    this.config = config;
    for (const skill of config.skills) {
      this.skillsById.set(skill.id, skill);
      this.cooldowns.set(skill.id, 1.8);
    }
  }

  public reset(): void {
    this.clearTelegraphs();
    this.clearDetonations();
    this.activeSkill = null;
    this.telegraphElapsed = 0;
    this.telegraphDuration = 0;
    for (const skill of this.config.skills) {
      this.cooldowns.set(skill.id, 1.8);
    }
  }

  public tickCooldownsAndVfx(dt: number): void {
    if (dt <= 0) {
      return;
    }

    for (const [id, remaining] of this.cooldowns.entries()) {
      if (remaining > 0) {
        this.cooldowns.set(id, Math.max(0, remaining - dt));
      }
    }

    // Update detonation pillars & dispose expired ones
    for (let i = this.activeDetonations.length - 1; i >= 0; i--) {
      const fx = this.activeDetonations[i];
      if (!fx) {
        continue;
      }
      fx.elapsed += dt;
      const t = Math.min(1, fx.elapsed / fx.duration);
      fx.mesh.scaling.x = 1 + t * 0.35;
      fx.mesh.scaling.z = 1 + t * 0.35;
      fx.mat.alpha = Math.max(0, 0.72 * (1 - t));
      if (fx.elapsed >= fx.duration) {
        fx.mesh.dispose();
        fx.mat.dispose();
        this.activeDetonations.splice(i, 1);
      }
    }
  }

  /**
   * Selects the highest-priority unlocked skill that is off cooldown and in cast range.
   */
  public selectReadySkill(
    phaseConfig: BossPhaseConfig,
    distanceToPlayer: number,
  ): BossSkillConfig | null {
    // Prefer higher-phase signature skill first (Phase 3 Eruption before Phase 2 Shockwave)
    const unlocked = [...phaseConfig.unlockedSkills].reverse();
    for (const skillId of unlocked) {
      const skill = this.skillsById.get(skillId);
      if (!skill) {
        continue;
      }
      const cd = this.cooldowns.get(skillId) ?? 0;
      if (cd <= 0 && distanceToPlayer <= skill.maxCastRange) {
        return skill;
      }
    }
    return null;
  }

  public getSkillCooldown(skillId: BossSkillId): number {
    return this.cooldowns.get(skillId) ?? 0;
  }

  public setSkillCooldownForTest(skillId: BossSkillId, seconds: number): void {
    this.cooldowns.set(skillId, Math.max(0, seconds));
  }

  /**
   * Begins telegraphing a Boss skill, spawning visible 3D ground danger circles.
   */
  public beginTelegraph(
    skill: BossSkillConfig,
    bossPos: Vector3,
    playerPos: Vector3,
  ): readonly ActiveTelegraphZone[] {
    this.clearTelegraphs();
    this.activeSkill = skill;
    this.telegraphElapsed = 0;
    this.telegraphDuration = skill.telegraphSeconds;

    const targetCenters: { x: number; z: number }[] = [];
    if (skill.id === "skill_ruin_shockwave") {
      // Centered on Boss for close/mid AoE shockwave
      targetCenters.push({ x: bossPos.x, z: bossPos.z });
    } else {
      // Ancient Energy Eruption: 1 directly on player + 2 flanking around player inside arena bounds
      const clampX = (v: number) =>
        Math.max(this.config.arenaBounds.minX + 2.5, Math.min(this.config.arenaBounds.maxX - 2.5, v));
      const clampZ = (v: number) =>
        Math.max(this.config.arenaBounds.minZ + 2.5, Math.min(this.config.arenaBounds.maxZ - 2.5, v));

      targetCenters.push({ x: clampX(playerPos.x), z: clampZ(playerPos.z) });
      targetCenters.push({ x: clampX(playerPos.x - 5.2), z: clampZ(playerPos.z + 3.2) });
      targetCenters.push({ x: clampX(playerPos.x + 5.2), z: clampZ(playerPos.z - 2.8) });
    }

    for (const center of targetCenters) {
      const id = `boss_tele_${++this.telegraphSeq}_${skill.id}`;
      const zone: ActiveTelegraphZone = {
        id,
        skillId: skill.id,
        skillName: skill.name,
        x: center.x,
        z: center.z,
        radius: skill.radius,
        duration: skill.telegraphSeconds,
        elapsed: 0,
        damage: skill.damage,
      };

      const outerMat = new StandardMaterial(`${id}_outerMat`, this.scene);
      outerMat.diffuseColor = new Color3(skill.colorRgb[0], skill.colorRgb[1], skill.colorRgb[2]);
      outerMat.emissiveColor = new Color3(
        skill.colorRgb[0] * 0.9,
        skill.colorRgb[1] * 0.9,
        skill.colorRgb[2] * 0.9,
      );
      outerMat.alpha = 0.88;

      const fillMat = new StandardMaterial(`${id}_fillMat`, this.scene);
      fillMat.diffuseColor = new Color3(skill.colorRgb[0], skill.colorRgb[1], skill.colorRgb[2]);
      fillMat.emissiveColor = new Color3(
        skill.colorRgb[0] * 0.65,
        skill.colorRgb[1] * 0.65,
        skill.colorRgb[2] * 0.65,
      );
      fillMat.alpha = 0.28;
      fillMat.backFaceCulling = false;

      const outerRing = MeshBuilder.CreateTorus(
        `${id}_outerRing`,
        { diameter: skill.radius * 2, thickness: 0.22, tessellation: 28 },
        this.scene,
      );
      outerRing.position = new Vector3(center.x, 0.14, center.z);
      outerRing.material = outerMat;
      outerRing.isPickable = false;

      const fillDisk = MeshBuilder.CreateCylinder(
        `${id}_fillDisk`,
        { height: 0.05, diameter: skill.radius * 2, tessellation: 24 },
        this.scene,
      );
      fillDisk.position = new Vector3(center.x, 0.08, center.z);
      fillDisk.scaling.set(0.08, 1, 0.08);
      fillDisk.material = fillMat;
      fillDisk.isPickable = false;

      this.activeTelegraphs.push({
        zone,
        outerRing,
        fillDisk,
        outerMat,
        fillMat,
      });
    }

    return this.getActiveTelegraphZones();
  }

  /**
   * Advances active telegraph animation. Returns true when telegraph completes and is ready to execute.
   */
  public updateTelegraph(dt: number): boolean {
    if (!this.activeSkill || this.activeTelegraphs.length === 0) {
      return false;
    }
    this.telegraphElapsed += dt;
    const progress = Math.min(1, this.telegraphElapsed / Math.max(0.05, this.telegraphDuration));

    for (const handle of this.activeTelegraphs) {
      const scale = Math.max(0.08, progress);
      handle.fillDisk.scaling.x = scale;
      handle.fillDisk.scaling.z = scale;
      handle.fillMat.alpha = 0.2 + progress * 0.36;
    }

    return this.telegraphElapsed >= this.telegraphDuration;
  }

  /**
   * Executes the currently telegraphed Boss skill:
   * - Checks if playerPos is inside ANY telegraph zone radius
   * - Starts skill cooldown
   * - Spawns brief detonation VFX
   * - Immediately disposes all telegraph meshes
   */
  public executeActiveTelegraph(playerPos: Vector3): BossSkillExecutionHit | null {
    if (!this.activeSkill || this.activeTelegraphs.length === 0) {
      return null;
    }

    const skill = this.activeSkill;
    let playerHit = false;

    for (const handle of this.activeTelegraphs) {
      const dx = playerPos.x - handle.zone.x;
      const dz = playerPos.z - handle.zone.z;
      const dist = Math.hypot(dx, dz);
      if (dist <= handle.zone.radius) {
        playerHit = true;
      }

      // Spawn brief detonation burst cylinder
      const fxMat = new StandardMaterial(`${handle.zone.id}_burstMat`, this.scene);
      fxMat.diffuseColor = new Color3(skill.colorRgb[0], skill.colorRgb[1], skill.colorRgb[2]);
      fxMat.emissiveColor = new Color3(
        skill.colorRgb[0] * 0.95,
        skill.colorRgb[1] * 0.95,
        skill.colorRgb[2] * 0.95,
      );
      fxMat.alpha = 0.72;
      fxMat.backFaceCulling = false;

      const pillar = MeshBuilder.CreateCylinder(
        `${handle.zone.id}_burstPillar`,
        {
          height: skill.id === "skill_ruin_shockwave" ? 1.4 : 4.6,
          diameter: handle.zone.radius * 1.9,
          tessellation: 20,
        },
        this.scene,
      );
      pillar.position = new Vector3(
        handle.zone.x,
        skill.id === "skill_ruin_shockwave" ? 0.7 : 2.3,
        handle.zone.z,
      );
      pillar.material = fxMat;
      pillar.isPickable = false;

      this.activeDetonations.push({
        mesh: pillar,
        mat: fxMat,
        elapsed: 0,
        duration: 0.42,
      });
    }

    this.cooldowns.set(skill.id, skill.cooldownSeconds);
    this.clearTelegraphs();
    this.activeSkill = null;
    this.telegraphElapsed = 0;
    this.telegraphDuration = 0;

    return {
      skillId: skill.id,
      skillName: skill.name,
      damage: skill.damage,
      playerHit,
    };
  }

  public getActiveTelegraphZones(): readonly ActiveTelegraphZone[] {
    return this.activeTelegraphs.map((h) => ({
      ...h.zone,
      elapsed: this.telegraphElapsed,
    }));
  }

  public getActiveCastHUD(): {
    readonly skillName: string;
    readonly progressRatio: number;
    readonly remainingSeconds: number;
  } | null {
    if (!this.activeSkill || this.activeTelegraphs.length === 0) {
      return null;
    }
    const progressRatio = Math.min(
      1,
      this.telegraphElapsed / Math.max(0.05, this.telegraphDuration),
    );
    return {
      skillName: this.activeSkill.name,
      progressRatio,
      remainingSeconds: Math.max(0, this.telegraphDuration - this.telegraphElapsed),
    };
  }

  public clearTelegraphs(): void {
    for (const handle of this.activeTelegraphs) {
      handle.outerRing.dispose();
      handle.fillDisk.dispose();
      handle.outerMat.dispose();
      handle.fillMat.dispose();
    }
    this.activeTelegraphs = [];
    this.activeSkill = null;
    this.telegraphElapsed = 0;
    this.telegraphDuration = 0;
  }

  public clearDetonations(): void {
    for (const fx of this.activeDetonations) {
      fx.mesh.dispose();
      fx.mat.dispose();
    }
    this.activeDetonations = [];
  }

  public dispose(): void {
    this.clearTelegraphs();
    this.clearDetonations();
  }
}
