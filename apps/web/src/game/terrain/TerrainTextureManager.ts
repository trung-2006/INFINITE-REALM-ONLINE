import { DynamicTexture, Scene, Texture } from "@babylonjs/core";
import type { Floor1TerrainLayerId } from "@infinite-realm/shared";

interface LayerTextureStyle {
  readonly base: string;
  readonly spots: readonly string[];
  readonly grain: number;
  readonly rough: boolean;
}

const LAYER_STYLES: Record<Floor1TerrainLayerId, LayerTextureStyle> = {
  grass: { base: "#3f7f55", spots: ["#4e9363", "#2f6b47", "#77b873"], grain: 140, rough: true },
  dirt: { base: "#8a6a4a", spots: ["#9e7d5b", "#715640", "#b08d68"], grain: 110, rough: true },
  rock: { base: "#5c646c", spots: ["#707982", "#484f57", "#8b949d"], grain: 90, rough: true },
  limestone: { base: "#c8c3b4", spots: ["#d8d4c7", "#b0aa98", "#e4e0d4"], grain: 85, rough: true },
  sand: { base: "#cdb98a", spots: ["#ddcc9f", "#b9a476", "#e8d8ae"], grain: 120, rough: true },
  gravel: { base: "#7f7b74", spots: ["#939089", "#68645e", "#a5a199"], grain: 160, rough: true },
  wet_soil: { base: "#4f4634", spots: ["#625842", "#3e3729", "#756b52"], grain: 130, rough: false },
  riverbed: { base: "#3c4a4f", spots: ["#4d5e64", "#2f3a3e", "#60757b"], grain: 150, rough: false },
};

/**
 * Generates self-contained procedural terrain textures per material layer.
 * No shared material mutation across instances; every manager owns and disposes its own textures.
 */
export class TerrainTextureManager {
  private readonly scene: Scene;
  private readonly textures = new Map<Floor1TerrainLayerId, DynamicTexture>();

  constructor(scene: Scene) {
    this.scene = scene;
  }

  public getTexture(layer: Floor1TerrainLayerId): DynamicTexture {
    const existing = this.textures.get(layer);
    if (existing) return existing;
    const tex = this.createLayerTexture(layer);
    this.textures.set(layer, tex);
    return tex;
  }

  private createLayerTexture(layer: Floor1TerrainLayerId): DynamicTexture {
    const style = LAYER_STYLES[layer];
    const size = 256;
    const tex = new DynamicTexture(`terrainTex_${layer}`, { width: size, height: size }, this.scene, true);
    const ctx = tex.getContext();
    ctx.fillStyle = style.base;
    ctx.fillRect(0, 0, size, size);

    let seed = 1337;
    const rand = (): number => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    for (let i = 0; i < style.grain; i++) {
      const x = Math.floor(rand() * size);
      const y = Math.floor(rand() * size);
      const w = 2 + Math.floor(rand() * 7);
      const h = 2 + Math.floor(rand() * 7);
      ctx.fillStyle = style.spots[i % style.spots.length] ?? style.base;
      ctx.globalAlpha = 0.18 + rand() * 0.32;
      ctx.fillRect(x, y, w, h);
    }

    if (!style.rough) {
      ctx.globalAlpha = 0.16;
      ctx.fillStyle = "#bfe4ee";
      for (let i = 0; i < 28; i++) {
        ctx.fillRect(Math.floor(rand() * size), Math.floor(rand() * size), 10 + Math.floor(rand() * 18), 2);
      }
    }
    ctx.globalAlpha = 1;
    tex.update();
    tex.wrapU = Texture.WRAP_ADDRESSMODE;
    tex.wrapV = Texture.WRAP_ADDRESSMODE;
    tex.uScale = 6;
    tex.vScale = 6;
    tex.anisotropicFilteringLevel = 4;
    return tex;
  }

  public getTextureCount(): number {
    return this.textures.size;
  }

  public dispose(): void {
    for (const tex of this.textures.values()) {
      try {
        const canvas = tex.getContext().canvas;
        canvas.width = 0;
        canvas.height = 0;
      } catch {
        // Ignore if context lost
      }
      tex.dispose();
    }
    this.textures.clear();
  }
}
