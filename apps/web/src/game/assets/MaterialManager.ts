import {
  Color3,
  Material,
  PBRMetallicRoughnessMaterial,
  Scene,
  Texture,
} from "@babylonjs/core";

export interface SharedPbrMaterialSpec {
  readonly key: string;
  readonly baseColor: readonly [number, number, number];
  readonly metallic: number;
  readonly roughness: number;
  readonly emissive?: readonly [number, number, number];
  readonly baseTextureUrl?: string;
  readonly normalTextureUrl?: string;
  readonly alpha?: number;
  readonly doubleSided?: boolean;
}

/**
 * Shared PBR Material & Texture cache (Task 019-A).
 * Prevents duplicate GPU Texture uploads and redundant Material clones across entities and instances.
 */
export class MaterialManager {
  private readonly scene: Scene;
  private readonly materials = new Map<string, Material>();
  private readonly textures = new Map<string, Texture>();
  private disposed = false;

  constructor(scene: Scene) {
    this.scene = scene;
  }

  public getSharedTexture(url: string, invertY = true): Texture {
    const cacheKey = `${url}|${invertY ? 1 : 0}`;
    const existing = this.textures.get(cacheKey);
    if (existing) {
      return existing;
    }
    const tex = new Texture(url, this.scene, false, invertY);
    this.textures.set(cacheKey, tex);
    return tex;
  }

  public getOrCreatePbrMaterial(spec: SharedPbrMaterialSpec): PBRMetallicRoughnessMaterial {
    const existing = this.materials.get(spec.key);
    if (existing && existing instanceof PBRMetallicRoughnessMaterial) {
      return existing;
    }

    const mat = new PBRMetallicRoughnessMaterial(spec.key, this.scene);
    mat.baseColor = new Color3(spec.baseColor[0], spec.baseColor[1], spec.baseColor[2]);
    mat.metallic = Math.max(0, Math.min(1, spec.metallic));
    mat.roughness = Math.max(0.04, Math.min(1, spec.roughness));

    if (spec.emissive) {
      mat.emissiveColor = new Color3(spec.emissive[0], spec.emissive[1], spec.emissive[2]);
    }
    if (spec.baseTextureUrl) {
      mat.baseTexture = this.getSharedTexture(spec.baseTextureUrl);
    }
    if (spec.normalTextureUrl) {
      mat.normalTexture = this.getSharedTexture(spec.normalTextureUrl);
    }
    if (spec.alpha !== undefined && spec.alpha < 1) {
      mat.alpha = spec.alpha;
    }
    if (spec.doubleSided) {
      mat.doubleSided = true;
    }

    this.materials.set(spec.key, mat);
    return mat;
  }

  public registerExternalMaterial(key: string, material: Material): Material {
    const existing = this.materials.get(key);
    if (existing) {
      return existing;
    }
    this.materials.set(key, material);
    return material;
  }

  public getMaterial(key: string): Material | undefined {
    return this.materials.get(key);
  }

  public getStats(): { readonly sharedMaterials: number; readonly sharedTextures: number } {
    return {
      sharedMaterials: this.materials.size,
      sharedTextures: this.textures.size,
    };
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;

    for (const mat of this.materials.values()) {
      mat.dispose(false, false);
    }
    this.materials.clear();

    for (const tex of this.textures.values()) {
      tex.dispose();
    }
    this.textures.clear();
  }
}
