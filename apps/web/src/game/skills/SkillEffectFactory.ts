import { Color3, Mesh, MeshBuilder, Scene, StandardMaterial, Vector3 } from "@babylonjs/core";

interface TransientSkillVFX {
  readonly mesh: Mesh;
  age: number;
  readonly duration: number;
  readonly startScale: number;
  readonly endScale: number;
  readonly spinSpeed: number;
  readonly riseSpeed: number;
  readonly followPlayer?: boolean;
}

/**
 * Shared-material procedural 3D VFX factory for Active Skills.
 * Automatically disposes every transient mesh after completion to prevent memory leaks.
 */
export class SkillEffectFactory {
  private readonly scene: Scene;
  private readonly crescentMat: StandardMaterial;
  private readonly boltCoreMat: StandardMaterial;
  private readonly boltImpactMat: StandardMaterial;
  private readonly whirlwindMat: StandardMaterial;
  private readonly focusAuraMat: StandardMaterial;
  private readonly transientEffects: TransientSkillVFX[] = [];
  private focusAuraMesh: Mesh | null = null;
  private seq = 0;
  private disposed = false;

  constructor(scene: Scene) {
    this.scene = scene;
    this.crescentMat = this.makeMat("skillCrescentMat", new Color3(0.28, 0.85, 1.0), 0.84);
    this.boltCoreMat = this.makeMat("skillBoltCoreMat", new Color3(0.32, 0.68, 1.0), 0.92);
    this.boltImpactMat = this.makeMat("skillBoltImpactMat", new Color3(0.45, 0.85, 1.0), 0.85);
    this.whirlwindMat = this.makeMat("skillWhirlwindMat", new Color3(0.75, 0.48, 1.0), 0.82);
    this.focusAuraMat = this.makeMat("skillFocusAuraMat", new Color3(1.0, 0.82, 0.25), 0.72);
  }

  public spawnCrescentSlash(origin: Vector3, yaw: number, range: number): void {
    if (this.disposed) {
      return;
    }
    // Sweeping crescent energy blade arc in front of character
    const arc = MeshBuilder.CreateTorus(
      `vfx_crescent_${++this.seq}`,
      { diameter: range * 1.15, thickness: 0.22, tessellation: 22 },
      this.scene,
    );
    arc.isPickable = false;
    arc.material = this.crescentMat;
    arc.position = new Vector3(
      origin.x + Math.sin(yaw) * 1.35,
      origin.y + 1.08,
      origin.z + Math.cos(yaw) * 1.35,
    );
    arc.scaling = new Vector3(1.15, 0.32, 0.85);
    arc.rotation.y = yaw;
    arc.rotation.z = 0.28;

    this.transientEffects.push({
      mesh: arc,
      age: 0,
      duration: 0.34,
      startScale: 0.55,
      endScale: 1.38,
      spinSpeed: 7.5,
      riseSpeed: 0.3,
    });
  }

  public createArcaneBoltMesh(origin: Vector3): Mesh | null {
    if (this.disposed) {
      return null;
    }
    const orb = MeshBuilder.CreateSphere(
      `vfx_bolt_${++this.seq}`,
      { diameter: 0.46, segments: 10 },
      this.scene,
    );
    orb.isPickable = false;
    orb.material = this.boltCoreMat;
    orb.position = origin.clone();
    return orb;
  }

  public spawnArcaneBoltImpact(position: Vector3): void {
    if (this.disposed) {
      return;
    }
    const ring = MeshBuilder.CreatePolyhedron(
      `vfx_boltImpact_${++this.seq}`,
      { type: 1, size: 0.38 },
      this.scene,
    );
    ring.isPickable = false;
    ring.material = this.boltImpactMat;
    ring.position = position.clone();

    this.transientEffects.push({
      mesh: ring,
      age: 0,
      duration: 0.28,
      startScale: 0.5,
      endScale: 2.1,
      spinSpeed: 10,
      riseSpeed: 0.8,
    });
  }

  public spawnWhirlwind(origin: Vector3, radius: number): void {
    if (this.disposed) {
      return;
    }
    const ring = MeshBuilder.CreateTorus(
      `vfx_whirlwind_${++this.seq}`,
      { diameter: radius * 1.9, thickness: 0.24, tessellation: 28 },
      this.scene,
    );
    ring.isPickable = false;
    ring.material = this.whirlwindMat;
    ring.position = new Vector3(origin.x, origin.y + 0.92, origin.z);

    this.transientEffects.push({
      mesh: ring,
      age: 0,
      duration: 0.48,
      startScale: 0.45,
      endScale: 1.15,
      spinSpeed: 14,
      riseSpeed: 0.15,
      followPlayer: true,
    });
  }

  public setBattleFocusAura(active: boolean, playerPos: Vector3): void {
    if (this.disposed) {
      return;
    }
    if (active) {
      if (!this.focusAuraMesh) {
        this.focusAuraMesh = MeshBuilder.CreateTorus(
          `vfx_focusAura_${++this.seq}`,
          { diameter: 1.55, thickness: 0.1, tessellation: 24 },
          this.scene,
        );
        this.focusAuraMesh.isPickable = false;
        this.focusAuraMesh.material = this.focusAuraMat;
      }
      this.focusAuraMesh.position.set(playerPos.x, playerPos.y + 0.28, playerPos.z);
    } else if (this.focusAuraMesh) {
      this.focusAuraMesh.dispose();
      this.focusAuraMesh = null;
    }
  }

  public getActiveEffectCount(): number {
    return this.transientEffects.length + (this.focusAuraMesh ? 1 : 0);
  }

  public update(dt: number, playerPos: Vector3): void {
    if (this.disposed) {
      return;
    }

    if (this.focusAuraMesh) {
      this.focusAuraMesh.position.set(playerPos.x, playerPos.y + 0.28, playerPos.z);
      this.focusAuraMesh.rotation.y += 4.2 * dt;
    }

    for (let i = this.transientEffects.length - 1; i >= 0; i--) {
      const fx = this.transientEffects[i]!;
      fx.age += dt;
      if (fx.age >= fx.duration) {
        fx.mesh.dispose();
        this.transientEffects.splice(i, 1);
        continue;
      }

      const t = fx.age / fx.duration;
      const scale = fx.startScale + (fx.endScale - fx.startScale) * t;
      fx.mesh.scaling.setAll(scale);
      if (fx.followPlayer) {
        fx.mesh.position.x = playerPos.x;
        fx.mesh.position.z = playerPos.z;
      }
      fx.mesh.position.y += fx.riseSpeed * dt;
      fx.mesh.rotation.y += fx.spinSpeed * dt;
    }
  }

  public clearTransientEffects(): void {
    for (const fx of this.transientEffects) {
      fx.mesh.dispose();
    }
    this.transientEffects.length = 0;
  }

  public dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    for (const fx of this.transientEffects) {
      fx.mesh.dispose();
    }
    this.transientEffects.length = 0;
    this.focusAuraMesh?.dispose();
    this.focusAuraMesh = null;

    this.crescentMat.dispose();
    this.boltCoreMat.dispose();
    this.boltImpactMat.dispose();
    this.whirlwindMat.dispose();
    this.focusAuraMat.dispose();
  }

  private makeMat(name: string, color: Color3, alpha: number): StandardMaterial {
    const mat = new StandardMaterial(name, this.scene);
    mat.diffuseColor = color;
    mat.emissiveColor = color;
    mat.alpha = alpha;
    mat.disableLighting = true;
    return mat;
  }
}
