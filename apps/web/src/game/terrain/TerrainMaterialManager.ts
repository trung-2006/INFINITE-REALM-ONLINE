import {
  Color3,
  MultiMaterial,
  PBRMaterial,
  Scene,
} from "@babylonjs/core";
import type {
  Floor1TerrainLayerId,
  Floor1TerrainMaterialProfileId,
} from "@infinite-realm/shared";
import type { TerrainTextureManager } from "./TerrainTextureManager";
import type { TerrainDebugMode } from "./TerrainTypes";

interface ProfileMaterialSet {
  readonly layers: readonly Floor1TerrainLayerId[];
  readonly materials: PBRMaterial[];
  readonly multiMaterial: MultiMaterial;
}

const DEBUG_LAYER_COLORS: Record<Floor1TerrainLayerId, Color3> = {
  grass: new Color3(0.2, 0.85, 0.4),
  dirt: new Color3(0.7, 0.45, 0.2),
  rock: new Color3(0.35, 0.4, 0.55),
  limestone: new Color3(0.9, 0.88, 0.8),
  sand: new Color3(0.95, 0.85, 0.45),
  gravel: new Color3(0.6, 0.62, 0.65),
  wet_soil: new Color3(0.25, 0.2, 0.12),
  riverbed: new Color3(0.1, 0.4, 0.55),
};

/**
 * Owns isolated PBR terrain materials for every material profile.
 * Shared materials from WorldMaterialPalette are never mutated.
 */
export class TerrainMaterialManager {
  private readonly scene: Scene;
  private readonly textureManager: TerrainTextureManager;
  private readonly sets = new Map<Floor1TerrainMaterialProfileId, ProfileMaterialSet>();
  private debugMode: TerrainDebugMode = "off";

  constructor(
    scene: Scene,
    textureManager: TerrainTextureManager,
    layersByProfile: Readonly<Record<Floor1TerrainMaterialProfileId, readonly Floor1TerrainLayerId[]>>,
  ) {
    this.scene = scene;
    this.textureManager = textureManager;
    for (const profileId of Object.keys(layersByProfile) as Floor1TerrainMaterialProfileId[]) {
      this.sets.set(profileId, this.createProfileSet(profileId, layersByProfile[profileId]));
    }
  }

  private createProfileSet(
    profileId: Floor1TerrainMaterialProfileId,
    layers: readonly Floor1TerrainLayerId[],
  ): ProfileMaterialSet {
    const materials = layers.map((layer) => {
      const mat = new PBRMaterial(`terrainMat_${profileId}_${layer}`, this.scene);
      mat.albedoColor = new Color3(1, 1, 1);
      mat.albedoTexture = this.textureManager.getTexture(layer);
      mat.metallic = 0;
      mat.roughness = layer === "wet_soil" || layer === "riverbed" ? 0.58 : 0.94;
      mat.backFaceCulling = false; // terrain is double-sided to avoid chunk seam culling
      mat.useAlphaFromAlbedoTexture = false;
      return mat;
    });

    const multiMaterial = new MultiMaterial(`terrainMulti_${profileId}`, this.scene);
    multiMaterial.subMaterials = materials;
    return { layers, materials, multiMaterial };
  }

  public getMultiMaterial(profileId: Floor1TerrainMaterialProfileId): MultiMaterial {
    const set = this.sets.get(profileId);
    if (!set) throw new Error(`Unknown terrain material profile: ${profileId}`);
    return set.multiMaterial;
  }

  public getLayers(profileId: Floor1TerrainMaterialProfileId): readonly Floor1TerrainLayerId[] {
    return this.sets.get(profileId)?.layers ?? [];
  }

  public getMaterialCount(): number {
    let count = 0;
    for (const set of this.sets.values()) {
      count += set.materials.length + 1;
    }
    return count;
  }

  public setDebugMode(mode: TerrainDebugMode): void {
    this.debugMode = mode;
    for (const set of this.sets.values()) {
      set.materials.forEach((mat, index) => {
        const layer = set.layers[index];
        if (mode === "material" && layer) {
          mat.albedoTexture = null;
          mat.albedoColor = DEBUG_LAYER_COLORS[layer];
          mat.emissiveColor = DEBUG_LAYER_COLORS[layer].scale(0.35);
        } else if (mode === "height") {
          mat.albedoTexture = null;
          mat.albedoColor = new Color3(0.55, 0.62, 0.7);
          mat.emissiveColor = Color3.Black();
        } else {
          mat.albedoTexture = layer ? this.textureManager.getTexture(layer) : null;
          mat.albedoColor = new Color3(1, 1, 1);
          mat.emissiveColor = Color3.Black();
        }
        mat.wireframe = mode === "lod";
      });
    }
  }

  public getDebugMode(): TerrainDebugMode {
    return this.debugMode;
  }

  public dispose(): void {
    for (const set of this.sets.values()) {
      set.multiMaterial.dispose();
      for (const mat of set.materials) {
        mat.dispose();
      }
    }
    this.sets.clear();
  }
}
