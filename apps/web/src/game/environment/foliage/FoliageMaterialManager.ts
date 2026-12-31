import { Color3, DynamicTexture, PBRMaterial, Scene, Texture } from "@babylonjs/core";
import type { FoliageMaterialKey } from "./FoliageTypes";

interface FoliageMatRecipe {
  readonly baseHex: string;
  readonly accentHex: string;
  readonly roughness: number;
  readonly metallic: number;
  readonly emissiveHex?: string;
  readonly pattern: "bark" | "foliage" | "rock" | "solid";
  readonly backFaceCulling?: boolean;
}

const FOLIAGE_RECIPES: Readonly<Record<FoliageMaterialKey, FoliageMatRecipe>> = {
  bark_oak: { baseHex: "#6d4c32", accentHex: "#4d331f", roughness: 0.9, metallic: 0.02, pattern: "bark" },
  bark_birch: { baseHex: "#d6cfc2", accentHex: "#5c5349", roughness: 0.86, metallic: 0.02, pattern: "bark" },
  bark_ancient: { baseHex: "#493b47", accentHex: "#2e2430", roughness: 0.88, metallic: 0.04, pattern: "bark" },
  bark_dead: { baseHex: "#544c47", accentHex: "#38322f", roughness: 0.92, metallic: 0.02, pattern: "bark" },
  canopy_blossom: { baseHex: "#f4a8c4", accentHex: "#de7ca3", roughness: 0.78, metallic: 0.02, pattern: "foliage" },
  canopy_cypress: { baseHex: "#2d7548", accentHex: "#1e5232", roughness: 0.8, metallic: 0.02, pattern: "foliage" },
  canopy_oak: { baseHex: "#439954", accentHex: "#2f733e", roughness: 0.8, metallic: 0.02, pattern: "foliage" },
  canopy_lumina_teal: { baseHex: "#248f82", accentHex: "#15635d", roughness: 0.72, metallic: 0.06, emissiveHex: "#0b2e2e", pattern: "foliage" },
  canopy_lumina_violet: { baseHex: "#7b5dc7", accentHex: "#523a96", roughness: 0.72, metallic: 0.06, emissiveHex: "#1e1240", pattern: "foliage" },
  grass_blade: { baseHex: "#57ab52", accentHex: "#3e853c", roughness: 0.84, metallic: 0.01, pattern: "solid", backFaceCulling: false },
  wildflower: { baseHex: "#f7d459", accentHex: "#ffffff", roughness: 0.65, metallic: 0.02, emissiveHex: "#291f05", pattern: "solid", backFaceCulling: false },
  shrub_leaf: { baseHex: "#3c8c49", accentHex: "#286634", roughness: 0.82, metallic: 0.02, pattern: "foliage" },
  fern_frond: { baseHex: "#2d9c6c", accentHex: "#1b6e4b", roughness: 0.76, metallic: 0.02, emissiveHex: "#072116", pattern: "solid", backFaceCulling: false },
  mushroom_glow: { baseHex: "#6de8ff", accentHex: "#b084ff", roughness: 0.35, metallic: 0.1, emissiveHex: "#2cb4d8", pattern: "solid" },
  mossy_rock: { baseHex: "#737a75", accentHex: "#4c6b4e", roughness: 0.88, metallic: 0.05, pattern: "rock" },
  moss_mat: { baseHex: "#3f7d46", accentHex: "#2a5930", roughness: 0.9, metallic: 0.01, pattern: "foliage" },
  vine_leaf: { baseHex: "#356e3e", accentHex: "#214a28", roughness: 0.82, metallic: 0.02, pattern: "foliage", backFaceCulling: false },
};

/**
 * Isolated shared PBR material + procedural 128x128 DynamicTexture pool for Floor 1 foliage.
 * Supports Thin Instance per-instance vertex/instance color tinting cleanly.
 */
export class FoliageMaterialManager {
  private readonly scene: Scene;
  private readonly materials = new Map<FoliageMaterialKey, PBRMaterial>();
  private readonly lodDebugMaterials = new Map<0 | 1, PBRMaterial>();
  private readonly textures: DynamicTexture[] = [];
  private disposed = false;

  constructor(scene: Scene, foliageId: string) {
    this.scene = scene;
    for (const key of Object.keys(FOLIAGE_RECIPES) as FoliageMaterialKey[]) {
      const recipe = FOLIAGE_RECIPES[key];
      const mat = new PBRMaterial(`foliage_${foliageId}_mat_${key}`, this.scene);
      mat.albedoColor = Color3.FromHexString(recipe.baseHex);
      mat.roughness = recipe.roughness;
      mat.metallic = recipe.metallic;
      if (recipe.emissiveHex) {
        mat.emissiveColor = Color3.FromHexString(recipe.emissiveHex);
      }
      if (recipe.backFaceCulling === false) {
        mat.backFaceCulling = false;
      }
      if (recipe.pattern !== "solid") {
        const tex = this.createTexture(`foliage_${foliageId}_tex_${key}`, recipe);
        mat.albedoTexture = tex;
        this.textures.push(tex);
      }
      mat.freeze();
      this.materials.set(key, mat);
    }

    const lod0Mat = new PBRMaterial(`foliage_${foliageId}_debug_lod0`, this.scene);
    lod0Mat.albedoColor = new Color3(0.22, 0.9, 0.42);
    lod0Mat.emissiveColor = new Color3(0.06, 0.28, 0.12);
    lod0Mat.roughness = 0.7;
    lod0Mat.freeze();
    this.lodDebugMaterials.set(0, lod0Mat);

    const lod1Mat = new PBRMaterial(`foliage_${foliageId}_debug_lod1`, this.scene);
    lod1Mat.albedoColor = new Color3(0.95, 0.72, 0.18);
    lod1Mat.emissiveColor = new Color3(0.28, 0.18, 0.04);
    lod1Mat.roughness = 0.7;
    lod1Mat.freeze();
    this.lodDebugMaterials.set(1, lod1Mat);
  }

  public get(key: FoliageMaterialKey): PBRMaterial {
    return this.materials.get(key) ?? this.materials.get("canopy_oak")!;
  }

  public getLodDebugMaterial(lod: 0 | 1): PBRMaterial {
    return this.lodDebugMaterials.get(lod)!;
  }

  public getMaterialCount(): number {
    return this.materials.size + this.lodDebugMaterials.size;
  }

  public getTextureCount(): number {
    return this.textures.length;
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const mat of this.materials.values()) {
      mat.dispose(false, false);
    }
    this.materials.clear();
    for (const mat of this.lodDebugMaterials.values()) {
      mat.dispose(false, false);
    }
    this.lodDebugMaterials.clear();
    for (const tex of this.textures) {
      try {
        const canvas = tex.getContext().canvas;
        canvas.width = 0;
        canvas.height = 0;
      } catch {
        // Ignore if context already lost
      }
      tex.dispose();
    }
    this.textures.length = 0;
  }

  private createTexture(name: string, recipe: FoliageMatRecipe): DynamicTexture {
    const size = 128;
    const tex = new DynamicTexture(name, { width: size, height: size }, this.scene, true);
    const ctx = tex.getContext();
    ctx.fillStyle = recipe.baseHex;
    ctx.fillRect(0, 0, size, size);

    if (recipe.pattern === "bark") {
      ctx.strokeStyle = recipe.accentHex;
      ctx.lineWidth = 3;
      for (let x = 6; x < size; x += 12) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + ((x % 24 === 6) ? 3 : -3), size);
        ctx.stroke();
      }
    } else if (recipe.pattern === "foliage") {
      ctx.fillStyle = recipe.accentHex;
      for (let y = 8; y < size; y += 16) {
        for (let x = 8; x < size; x += 16) {
          const shift = ((y / 16) % 2) * 8;
          ctx.beginPath();
          ctx.arc((x + shift) % size, y, 5.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else if (recipe.pattern === "rock") {
      ctx.fillStyle = recipe.accentHex;
      for (let i = 0; i < 24; i++) {
        const rx = (i * 37) % size;
        const ry = (i * 53) % size;
        ctx.beginPath();
        ctx.arc(rx, ry, 7 + (i % 5), 0, Math.PI * 2);
        ctx.fill();
      }
    }

    tex.update(true);
    tex.wrapU = Texture.WRAP_ADDRESSMODE;
    tex.wrapV = Texture.WRAP_ADDRESSMODE;
    return tex;
  }
}
