import {
  Color3,
  DynamicTexture,
  Mesh,
  MeshBuilder,
  StandardMaterial,
  Vector3,
  type Scene,
} from "@babylonjs/core";
import type { MovementAnimState } from "@infinite-realm/shared";
import { CharacterAnimator } from "../character/CharacterAnimator";
import { DEFAULT_CHARACTER_CONFIG } from "../character/CharacterConfig";
import { PlayerCharacter } from "../character/PlayerCharacter";

export interface RemotePlayerSnapshot {
  readonly id: string;
  readonly name: string;
  readonly level: number;
  readonly mapId: string;
  readonly dungeonInstanceId: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly rotY: number;
  readonly animState: MovementAnimState;
  readonly hp: number;
  readonly maxHp: number;
  readonly isDead: boolean;
}

interface RemotePlayerEntry {
  readonly character: PlayerCharacter;
  readonly animator: CharacterAnimator;
  readonly nameplate: Mesh;
  readonly nameplateMat: StandardMaterial;
  readonly nameplateTex: DynamicTexture;
  targetPos: Vector3;
  targetRotY: number;
  animState: MovementAnimState;
  lastName: string;
  lastLevel: number;
}

/**
 * Renders and smoothly interpolates other players connected to the authoritative Colyseus WorldRoom.
 * Reuses PlayerCharacter + CharacterAnimator with clean Babylon.js disposal on player leave.
 */
export class RemotePlayerManager {
  private readonly scene: Scene;
  private readonly entries = new Map<string, RemotePlayerEntry>();
  private readonly interpSpeed = 14.0;

  constructor(scene: Scene) {
    this.scene = scene;
  }

  public syncPlayers(
    snapshots: readonly RemotePlayerSnapshot[],
    localSessionId: string | null,
    localDungeonInstanceId: string,
  ): void {
    const activeIds = new Set<string>();

    for (const snap of snapshots) {
      if (snap.id === localSessionId) continue;
      if (snap.dungeonInstanceId !== localDungeonInstanceId) continue;
      activeIds.add(snap.id);

      let entry = this.entries.get(snap.id);
      if (!entry) {
        entry = this.createEntry(snap);
        this.entries.set(snap.id, entry);
      } else {
        entry.targetPos.set(snap.x, snap.y, snap.z);
        entry.targetRotY = snap.rotY;
        entry.animState = snap.animState;
        if (entry.lastName !== snap.name || entry.lastLevel !== snap.level) {
          entry.lastName = snap.name;
          entry.lastLevel = snap.level;
          this.drawNameplate(entry.nameplateTex, snap.name, snap.level);
        }
      }
    }

    for (const [id, entry] of this.entries.entries()) {
      if (!activeIds.has(id)) {
        this.disposeEntry(entry);
        this.entries.delete(id);
      }
    }
  }

  public update(dt: number): void {
    const blend = Math.min(1, this.interpSpeed * dt);
    for (const entry of this.entries.values()) {
      const cur = entry.character.getPosition();
      const nx = cur.x + (entry.targetPos.x - cur.x) * blend;
      const ny = cur.y + (entry.targetPos.y - cur.y) * blend;
      const nz = cur.z + (entry.targetPos.z - cur.z) * blend;
      entry.character.setPosition(nx, ny, nz);

      const curRot = entry.character.getRotationY();
      let deltaRot = entry.targetRotY - curRot;
      while (deltaRot > Math.PI) deltaRot -= Math.PI * 2;
      while (deltaRot < -Math.PI) deltaRot += Math.PI * 2;
      entry.character.setRotationY(curRot + deltaRot * blend);

      const isGrounded = entry.animState !== "JUMP" && entry.animState !== "FALL";
      const isRunning = entry.animState === "RUN";
      const speed = isRunning ? 8.0 : entry.animState === "WALK" ? 4.5 : 0;
      entry.animator.update(
        entry.character.getModel(),
        {
          horizontalSpeed: speed,
          verticalVelocity: entry.animState === "JUMP" ? 4 : entry.animState === "FALL" ? -4 : 0,
          isGrounded,
          isRunning,
          walkSpeed: DEFAULT_CHARACTER_CONFIG.walkSpeed,
        },
        dt,
      );
    }
  }

  public getRemoteCount(): number {
    return this.entries.size;
  }

  public dispose(): void {
    for (const entry of this.entries.values()) {
      this.disposeEntry(entry);
    }
    this.entries.clear();
  }

  private createEntry(snap: RemotePlayerSnapshot): RemotePlayerEntry {
    const character = new PlayerCharacter(this.scene, {
      ...DEFAULT_CHARACTER_CONFIG,
      spawnPosition: { x: snap.x, y: snap.y, z: snap.z },
    });
    character.setRotationY(snap.rotY);
    const animator = new CharacterAnimator();

    const tex = new DynamicTexture(`remoteTagTex_${snap.id}`, { width: 320, height: 64 }, this.scene, true);
    tex.hasAlpha = true;
    this.drawNameplate(tex, snap.name, snap.level);

    const mat = new StandardMaterial(`remoteTagMat_${snap.id}`, this.scene);
    mat.diffuseTexture = tex;
    mat.emissiveColor = Color3.White();
    mat.disableLighting = true;
    mat.backFaceCulling = false;

    const plane = MeshBuilder.CreatePlane(
      `remoteTag_${snap.id}`,
      { width: 2.1, height: 0.42 },
      this.scene,
    );
    plane.parent = character.rootNode;
    plane.position = new Vector3(0, 2.28, 0);
    plane.billboardMode = Mesh.BILLBOARDMODE_ALL;
    plane.material = mat;
    plane.isPickable = false;

    return {
      character,
      animator,
      nameplate: plane,
      nameplateMat: mat,
      nameplateTex: tex,
      targetPos: new Vector3(snap.x, snap.y, snap.z),
      targetRotY: snap.rotY,
      animState: snap.animState,
      lastName: snap.name,
      lastLevel: snap.level,
    };
  }

  private drawNameplate(tex: DynamicTexture, name: string, level: number): void {
    const ctx = tex.getContext() as CanvasRenderingContext2D;
    ctx.clearRect(0, 0, 320, 64);
    ctx.fillStyle = "rgba(8, 16, 32, 0.72)";
    ctx.beginPath();
    ctx.roundRect(12, 8, 296, 48, 12);
    ctx.fill();
    ctx.strokeStyle = "rgba(125, 211, 252, 0.65)";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.font = "bold 22px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#e0f2fe";
    ctx.fillText(`Lv.${level} ${name}`, 160, 33);
    tex.update();
  }

  private disposeEntry(entry: RemotePlayerEntry): void {
    entry.nameplate.dispose();
    entry.nameplateMat.dispose();
    entry.nameplateTex.dispose();
    entry.character.dispose();
  }
}
