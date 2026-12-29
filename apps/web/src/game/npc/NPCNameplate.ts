import {
  Color3,
  DynamicTexture,
  Mesh,
  MeshBuilder,
  Scene,
  StandardMaterial,
  TransformNode,
} from "@babylonjs/core";
import type { NPCConfig, NPCInteractionState } from "./types/NPC.types";

/**
 * 3D Billboard Nameplate displayed cleanly above each NPC's head.
 * Renders NPC Name + Title on a crisp DynamicTexture plane with proper dispose cleanup.
 */
export class NPCNameplate {
  private readonly plane: Mesh;
  private readonly material: StandardMaterial;
  private readonly texture: DynamicTexture | null;
  private readonly baseY: number;
  private disposed = false;

  constructor(scene: Scene, config: NPCConfig, parent: TransformNode) {
    const prefix = `npcNameplate_${config.id}`;
    this.baseY = config.visual.nameplateHeight;

    this.plane = MeshBuilder.CreatePlane(
      `${prefix}_plane`,
      { width: 2.35, height: 0.66 },
      scene,
    );
    this.plane.parent = parent;
    this.plane.position.y = this.baseY;
    this.plane.billboardMode = Mesh.BILLBOARDMODE_ALL;
    this.plane.isPickable = false;

    this.material = new StandardMaterial(`${prefix}_mat`, scene);
    this.material.backFaceCulling = false;
    this.material.disableLighting = true;
    this.material.specularColor = Color3.Black();

    if (typeof document !== "undefined") {
      this.texture = new DynamicTexture(
        `${prefix}_tex`,
        { width: 512, height: 144 },
        scene,
        true,
      );
      this.texture.hasAlpha = true;
      this.drawLabel(config.name, config.title, config.visual.accentColor, config.visual.icon);
      this.material.diffuseTexture = this.texture;
      this.material.emissiveTexture = this.texture;
      this.material.opacityTexture = this.texture;
      this.material.useAlphaFromDiffuseTexture = true;
    } else {
      this.texture = null;
    }

    this.plane.material = this.material;
  }

  public update(elapsedSeconds: number, state: NPCInteractionState): void {
    if (this.disposed) {
      return;
    }
    const highlightScale = state === "PLAYER_IN_RANGE" ? 1.08 : state === "TALKING" ? 1.1 : 1.0;
    this.plane.position.y = this.baseY + Math.sin(elapsedSeconds * 2.0) * 0.03;
    this.plane.scaling.setAll(highlightScale);
  }

  public getMesh(): Mesh {
    return this.plane;
  }

  public isDisposed(): boolean {
    return this.disposed;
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

  private drawLabel(name: string, title: string, accentColor: string, icon: string): void {
    if (!this.texture) {
      return;
    }
    const ctx = this.texture.getContext() as unknown as CanvasRenderingContext2D;
    const w = 512;
    const h = 144;
    ctx.clearRect(0, 0, w, h);

    // Rounded translucent Anime Fantasy plaque
    const padX = 16;
    const padY = 12;
    const boxW = w - padX * 2;
    const boxH = h - padY * 2;
    const r = 24;

    ctx.beginPath();
    ctx.moveTo(padX + r, padY);
    ctx.lineTo(padX + boxW - r, padY);
    ctx.quadraticCurveTo(padX + boxW, padY, padX + boxW, padY + r);
    ctx.lineTo(padX + boxW, padY + boxH - r);
    ctx.quadraticCurveTo(padX + boxW, padY + boxH, padX + boxW - r, padY + boxH);
    ctx.lineTo(padX + r, padY + boxH);
    ctx.quadraticCurveTo(padX, padY + boxH, padX, padY + boxH - r);
    ctx.lineTo(padX, padY + r);
    ctx.quadraticCurveTo(padX, padY, padX + r, padY);
    ctx.closePath();

    ctx.fillStyle = "rgba(9, 16, 38, 0.84)";
    ctx.fill();

    ctx.lineWidth = 3.5;
    ctx.strokeStyle = accentColor;
    ctx.stroke();

    // Top subtle highlight bar
    ctx.fillStyle = accentColor;
    ctx.fillRect(padX + 46, padY + 3, boxW - 92, 3);

    // NPC Name
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = '700 40px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = "#fff6d8";
    ctx.fillText(`${icon} ${name}`, w / 2, 56);

    // NPC Title
    ctx.font = '600 24px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = accentColor;
    ctx.fillText(title, w / 2, 102);

    this.texture.update();
  }
}
