import { Color3, Mesh, MeshBuilder, Scene, StandardMaterial, Vector3 } from "@babylonjs/core";

interface TransientEffect {
  readonly mesh: Mesh;
  age: number;
  readonly duration: number;
  readonly startScale: number;
  readonly endScale: number;
  readonly riseSpeed: number;
  readonly spinSpeed: number;
}

/**
 * Lightweight shared-material VFX manager for combat feedback:
 * - Player melee slash arc
 * - Hit impact ring
 * - Enemy death & respawn dissipation bursts
 */
export class CombatEffects {
  private readonly scene: Scene;
  private readonly slashMat: StandardMaterial;
  private readonly hitMat: StandardMaterial;
  private readonly critMat: StandardMaterial;
  private readonly deathMat: StandardMaterial;
  private readonly respawnMat: StandardMaterial;
  private readonly levelUpMat: StandardMaterial;
  private readonly activeEffects: TransientEffect[] = [];
  private disposed = false;
  private effectSeq = 0;

  constructor(scene: Scene) {
    this.scene = scene;
    this.slashMat = this.makeEmissiveMat("combatSlashMat", new Color3(0.45, 0.88, 1.0));
    this.hitMat = this.makeEmissiveMat("combatHitMat", new Color3(1.0, 0.48, 0.2));
    this.critMat = this.makeEmissiveMat("combatCritMat", new Color3(1.0, 0.84, 0.2));
    this.deathMat = this.makeEmissiveMat("combatDeathMat", new Color3(0.75, 0.35, 1.0));
    this.respawnMat = this.makeEmissiveMat("combatRespawnMat", new Color3(0.35, 0.95, 0.65));
    this.levelUpMat = this.makeEmissiveMat("combatLevelUpMat", new Color3(1.0, 0.86, 0.35));
  }

  public spawnPlayerSlash(origin: Vector3, yaw: number): void {
    if (this.disposed) {
      return;
    }
    const mesh = MeshBuilder.CreateTorus(
      `vfx_slash_${++this.effectSeq}`,
      { diameter: 2.3, thickness: 0.14, tessellation: 16 },
      this.scene,
    );
    mesh.isPickable = false;
    mesh.material = this.slashMat;
    mesh.position = new Vector3(
      origin.x + Math.sin(yaw) * 0.95,
      origin.y + 1.05,
      origin.z + Math.cos(yaw) * 0.95,
    );
    mesh.rotation.y = yaw;
    mesh.rotation.z = 0.22;

    this.activeEffects.push({
      mesh,
      age: 0,
      duration: 0.22,
      startScale: 0.65,
      endScale: 1.32,
      riseSpeed: 0.25,
      spinSpeed: 8.0,
    });
  }

  public spawnHitBurst(position: Vector3, isCritical = false): void {
    if (this.disposed) {
      return;
    }
    const mesh = MeshBuilder.CreatePolyhedron(
      `vfx_hit_${++this.effectSeq}`,
      { type: 1, size: isCritical ? 0.48 : 0.32 },
      this.scene,
    );
    mesh.isPickable = false;
    mesh.material = isCritical ? this.critMat : this.hitMat;
    mesh.position = new Vector3(position.x, position.y + 0.95, position.z);

    this.activeEffects.push({
      mesh,
      age: 0,
      duration: isCritical ? 0.36 : 0.26,
      startScale: isCritical ? 0.7 : 0.5,
      endScale: isCritical ? 2.4 : 1.85,
      riseSpeed: isCritical ? 2.0 : 1.4,
      spinSpeed: isCritical ? 14.0 : 9.0,
    });
  }

  public spawnLevelUpBurst(position: Vector3): void {
    if (this.disposed) {
      return;
    }
    const mesh = MeshBuilder.CreateTorus(
      `vfx_levelup_${++this.effectSeq}`,
      { diameter: 1.8, thickness: 0.16, tessellation: 24 },
      this.scene,
    );
    mesh.isPickable = false;
    mesh.material = this.levelUpMat;
    mesh.position = new Vector3(position.x, position.y + 0.2, position.z);

    this.activeEffects.push({
      mesh,
      age: 0,
      duration: 0.85,
      startScale: 0.75,
      endScale: 2.2,
      riseSpeed: 2.4,
      spinSpeed: 6.5,
    });
  }

  public spawnDeathBurst(position: Vector3): void {
    if (this.disposed) {
      return;
    }
    const mesh = MeshBuilder.CreateTorus(
      `vfx_death_${++this.effectSeq}`,
      { diameter: 1.2, thickness: 0.18, tessellation: 18 },
      this.scene,
    );
    mesh.isPickable = false;
    mesh.material = this.deathMat;
    mesh.position = new Vector3(position.x, position.y + 0.4, position.z);

    this.activeEffects.push({
      mesh,
      age: 0,
      duration: 0.55,
      startScale: 0.6,
      endScale: 2.6,
      riseSpeed: 1.6,
      spinSpeed: 4.5,
    });
  }

  public spawnRespawnShimmer(position: Vector3): void {
    if (this.disposed) {
      return;
    }
    const mesh = MeshBuilder.CreateTorus(
      `vfx_respawn_${++this.effectSeq}`,
      { diameter: 1.5, thickness: 0.12, tessellation: 18 },
      this.scene,
    );
    mesh.isPickable = false;
    mesh.material = this.respawnMat;
    mesh.position = new Vector3(position.x, position.y + 0.2, position.z);

    this.activeEffects.push({
      mesh,
      age: 0,
      duration: 0.5,
      startScale: 1.5,
      endScale: 0.5,
      riseSpeed: 2.0,
      spinSpeed: -5.0,
    });
  }

  public update(dt: number): void {
    if (this.disposed) {
      return;
    }
    for (let i = this.activeEffects.length - 1; i >= 0; i--) {
      const fx = this.activeEffects[i]!;
      fx.age += dt;
      if (fx.age >= fx.duration) {
        fx.mesh.dispose();
        this.activeEffects.splice(i, 1);
        continue;
      }
      const t = fx.age / fx.duration;
      const scale = fx.startScale + (fx.endScale - fx.startScale) * t;
      fx.mesh.scaling.setAll(scale);
      fx.mesh.position.y += fx.riseSpeed * dt;
      fx.mesh.rotation.y += fx.spinSpeed * dt;
    }
  }

  public dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    for (const fx of this.activeEffects) {
      fx.mesh.dispose();
    }
    this.activeEffects.length = 0;
    this.slashMat.dispose();
    this.hitMat.dispose();
    this.critMat.dispose();
    this.deathMat.dispose();
    this.respawnMat.dispose();
    this.levelUpMat.dispose();
  }

  private makeEmissiveMat(name: string, color: Color3): StandardMaterial {
    const mat = new StandardMaterial(name, this.scene);
    mat.diffuseColor = color;
    mat.emissiveColor = color;
    mat.alpha = 0.78;
    mat.disableLighting = true;
    return mat;
  }
}
