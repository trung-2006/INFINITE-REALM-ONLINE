import {
  Color3,
  DynamicTexture,
  Mesh,
  MeshBuilder,
  PBRMaterial,
  Scene,
  Texture,
  VertexData,
} from "@babylonjs/core";
import {
  getForestStreamX,
  getSilverbrookRiverX,
  type Floor1WaterBodyDef,
} from "@infinite-realm/shared";

function buildWaterRibbon(
  name: string,
  scene: Scene,
  centerXAt: (z: number) => number,
  minZ: number,
  maxZ: number,
  halfWidth: number,
  y: number,
  material: PBRMaterial,
): Mesh {
  const step = 4;
  const rows = Math.max(2, Math.ceil((maxZ - minZ) / step) + 1);
  const positions = new Float32Array(rows * 2 * 3);
  const normals = new Float32Array(rows * 2 * 3);
  const uvs = new Float32Array(rows * 2 * 2);
  const indices: number[] = [];

  for (let r = 0; r < rows; r++) {
    const z = minZ + ((maxZ - minZ) * r) / (rows - 1);
    const cx = centerXAt(z);
    const left = r * 2;
    const right = left + 1;
    positions[left * 3] = cx - halfWidth;
    positions[left * 3 + 1] = y;
    positions[left * 3 + 2] = z;
    positions[right * 3] = cx + halfWidth;
    positions[right * 3 + 1] = y;
    positions[right * 3 + 2] = z;
    normals[left * 3 + 1] = 1;
    normals[right * 3 + 1] = 1;
    uvs[left * 2] = 0;
    uvs[left * 2 + 1] = z / 8;
    uvs[right * 2] = 1;
    uvs[right * 2 + 1] = z / 8;
    if (r < rows - 1) {
      const nextLeft = (r + 1) * 2;
      const nextRight = nextLeft + 1;
      indices.push(left, nextLeft, right, right, nextLeft, nextRight);
    }
  }

  const mesh = new Mesh(name, scene);
  const vd = new VertexData();
  vd.positions = positions;
  vd.normals = normals;
  vd.uvs = uvs;
  vd.indices = indices;
  vd.applyToMesh(mesh, false);
  mesh.material = material;
  mesh.isPickable = false;
  mesh.receiveShadows = false;
  return mesh;
}

export class TerrainWaterManager {
  private readonly scene: Scene;
  private readonly bodies: readonly Floor1WaterBodyDef[];
  private readonly meshes: Mesh[] = [];
  private material: PBRMaterial | null = null;
  private texture: DynamicTexture | null = null;
  private disposed = false;

  constructor(scene: Scene, bodies: readonly Floor1WaterBodyDef[]) {
    this.scene = scene;
    this.bodies = bodies;
  }

  public build(): void {
    if (this.meshes.length > 0) return;
    this.texture = this.createWaterTexture();
    const mat = new PBRMaterial("terrainWaterPBR", this.scene);
    mat.albedoColor = new Color3(0.2, 0.6, 0.86);
    mat.albedoTexture = this.texture;
    mat.metallic = 0.12;
    mat.roughness = 0.18;
    mat.alpha = 0.74;
    mat.backFaceCulling = false;
    mat.needDepthPrePass = true;
    mat.emissiveColor = new Color3(0.03, 0.11, 0.18);
    this.material = mat;

    for (const body of this.bodies) {
      if (body.kind === "lake") {
        const disc = MeshBuilder.CreateDisc(
          `terrain_${body.id}`,
          { radius: body.radius ?? 12, tessellation: 36 },
          this.scene,
        );
        disc.rotation.x = Math.PI / 2;
        disc.position.set(body.centerX ?? 0, body.waterLevel, body.centerZ ?? 0);
        disc.material = mat;
        disc.isPickable = false;
        this.meshes.push(disc);
      } else if (body.kind === "river") {
        this.meshes.push(
          buildWaterRibbon(
            `terrain_${body.id}`,
            this.scene,
            getSilverbrookRiverX,
            body.minZ ?? 16,
            body.maxZ ?? 128,
            body.halfWidth ?? 6,
            body.waterLevel,
            mat,
          ),
        );
      } else {
        this.meshes.push(
          buildWaterRibbon(
            `terrain_${body.id}`,
            this.scene,
            getForestStreamX,
            body.minZ ?? 68,
            body.maxZ ?? 112,
            body.halfWidth ?? 2.8,
            body.waterLevel,
            mat,
          ),
        );
      }
    }
  }

  private createWaterTexture(): DynamicTexture {
    const tex = new DynamicTexture("terrainWaterTex", { width: 256, height: 256 }, this.scene, true);
    const ctx = tex.getContext();
    ctx.fillStyle = "#2f7eb5";
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 64; i++) {
      const y = (i * 37) % 250;
      const x = (i * 71) % 220;
      ctx.fillStyle = i % 2 === 0 ? "rgba(190,232,255,0.28)" : "rgba(20,70,110,0.25)";
      ctx.fillRect(x, y, 28 + (i % 4) * 12, 3);
    }
    tex.update();
    tex.wrapU = Texture.WRAP_ADDRESSMODE;
    tex.wrapV = Texture.WRAP_ADDRESSMODE;
    tex.uScale = 2;
    tex.vScale = 5;
    return tex;
  }

  public update(elapsedSeconds: number): void {
    if (!this.texture) return;
    this.texture.uOffset = elapsedSeconds * 0.035;
    this.texture.vOffset = elapsedSeconds * 0.018;
  }

  public getMeshCount(): number {
    return this.meshes.length;
  }

  public getBodyCount(): number {
    return this.bodies.length;
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const mesh of this.meshes) {
      mesh.dispose();
    }
    this.meshes.length = 0;
    this.material?.dispose();
    this.material = null;
    this.texture?.dispose();
    this.texture = null;
  }
}
