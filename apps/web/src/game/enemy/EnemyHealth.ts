import {
  Color3,
  DynamicTexture,
  Mesh,
  MeshBuilder,
  Scene,
  StandardMaterial,
  TransformNode,
} from "@babylonjs/core";

/**
 * Pure Enemy HP state separated cleanly from rendering and UI.
 */
export class EnemyHealth {
  public readonly maxHp: number;
  private currentHp: number;

  constructor(maxHp: number) {
    this.maxHp = Math.max(1, maxHp);
    this.currentHp = this.maxHp;
  }

  public getCurrentHp(): number {
    return this.currentHp;
  }

  public getRatio(): number {
    return this.currentHp / this.maxHp;
  }

  public isDead(): boolean {
    return this.currentHp <= 0;
  }

  public takeDamage(amount: number): number {
    if (this.isDead() || amount <= 0) {
      return 0;
    }
    const applied = Math.min(this.currentHp, Math.round(amount));
    this.currentHp = Math.max(0, this.currentHp - applied);
    return applied;
  }

  public reset(): void {
    this.currentHp = this.maxHp;
  }
}

/**
 * 3D Billboard Health Bar hovering above each living Enemy.
 * Automatically hides when enemy is dead, far away (> 20m), or behind solid walls.
 */
export class EnemyHealthBar {
  private readonly plane: Mesh;
  private readonly material: StandardMaterial;
  private readonly texture: DynamicTexture | null;
  private readonly enemyName: string;
  private lastDrawnHp = -1;
  private lastDrawnMaxHp = -1;
  private disposed = false;

  constructor(
    scene: Scene,
    enemyId: string,
    enemyName: string,
    heightY: number,
    parent: TransformNode,
  ) {
    this.enemyName = enemyName;
    const prefix = `enemyHpBar_${enemyId}`;

    this.plane = MeshBuilder.CreatePlane(`${prefix}_plane`, { width: 1.8, height: 0.42 }, scene);
    this.plane.parent = parent;
    this.plane.position.y = heightY;
    this.plane.billboardMode = Mesh.BILLBOARDMODE_ALL;
    this.plane.isPickable = false;

    this.material = new StandardMaterial(`${prefix}_mat`, scene);
    this.material.backFaceCulling = false;
    this.material.disableLighting = true;
    this.material.specularColor = Color3.Black();

    if (typeof document !== "undefined") {
      this.texture = new DynamicTexture(`${prefix}_tex`, { width: 384, height: 96 }, scene, true);
      this.texture.hasAlpha = true;
      this.material.diffuseTexture = this.texture;
      this.material.emissiveTexture = this.texture;
      this.material.opacityTexture = this.texture;
      this.material.useAlphaFromDiffuseTexture = true;
    } else {
      this.texture = null;
    }

    this.plane.material = this.material;
  }

  public update(currentHp: number, maxHp: number, visible: boolean): void {
    if (this.disposed) {
      return;
    }
    this.plane.isVisible = visible;
    if (!visible) {
      return;
    }
    if (currentHp !== this.lastDrawnHp || maxHp !== this.lastDrawnMaxHp) {
      this.lastDrawnHp = currentHp;
      this.lastDrawnMaxHp = maxHp;
      this.redraw(currentHp, maxHp);
    }
  }

  public dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    this.plane.dispose();
    this.material.dispose();
    this.texture?.dispose();
  }

  private redraw(currentHp: number, maxHp: number): void {
    if (!this.texture) {
      return;
    }
    const ctx = this.texture.getContext() as unknown as CanvasRenderingContext2D;
    const w = 384;
    const h = 96;
    ctx.clearRect(0, 0, w, h);

    // Translucent dark plate
    ctx.fillStyle = "rgba(10, 14, 28, 0.84)";
    ctx.fillRect(10, 6, w - 20, h - 12);
    ctx.strokeStyle = "rgba(248, 113, 113, 0.72)";
    ctx.lineWidth = 3;
    ctx.strokeRect(10, 6, w - 20, h - 12);

    // Name + HP fraction
    ctx.font = '700 22px "Segoe UI", system-ui, sans-serif';
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.fillStyle = "#fff1f2";
    ctx.fillText(this.enemyName, 24, 30);

    ctx.textAlign = "right";
    ctx.font = '700 20px "Cascadia Code", Consolas, monospace';
    ctx.fillStyle = "#fecaca";
    ctx.fillText(`${currentHp}/${maxHp}`, w - 24, 30);

    // HP Bar track + fill
    const barX = 24;
    const barY = 52;
    const barW = w - 48;
    const barH = 22;
    const ratio = Math.max(0, Math.min(1, currentHp / Math.max(1, maxHp)));

    ctx.fillStyle = "rgba(38, 18, 28, 0.95)";
    ctx.fillRect(barX, barY, barW, barH);

    ctx.fillStyle = ratio > 0.45 ? "#ef4444" : ratio > 0.2 ? "#f97316" : "#dc2626";
    ctx.fillRect(barX, barY, Math.round(barW * ratio), barH);

    ctx.strokeStyle = "rgba(255, 220, 220, 0.35)";
    ctx.lineWidth = 2;
    ctx.strokeRect(barX, barY, barW, barH);

    this.texture.update();
  }
}
