import { Color3, DynamicTexture, PBRMaterial, Scene, Texture } from "@babylonjs/core";
import type { CityMaterialKey } from "./CityTypes";

interface MaterialRecipe {
  readonly baseHex: string;
  readonly accentHex: string;
  readonly metallic: number;
  readonly roughness: number;
  readonly emissiveHex?: string;
  readonly alpha?: number;
  readonly pattern:
    | "ashlar"
    | "timber_plaster"
    | "cobble"
    | "tiles"
    | "brick"
    | "wood"
    | "solid"
    | "window"
    | "stained_glass"
    | "awning"
    | "clock";
  readonly uScale?: number;
  readonly vScale?: number;
}

const MATERIAL_RECIPES: Readonly<Record<CityMaterialKey, MaterialRecipe>> = {
  limestone_ivory: {
    baseHex: "#efe9dc",
    accentHex: "#dcd2bf",
    metallic: 0.04,
    roughness: 0.82,
    pattern: "ashlar",
    uScale: 2,
    vScale: 2,
  },
  plaster_timber: {
    baseHex: "#f4efe4",
    accentHex: "#5f432c",
    metallic: 0.02,
    roughness: 0.86,
    pattern: "timber_plaster",
    uScale: 2,
    vScale: 1.5,
  },
  stone_dark: {
    baseHex: "#6f7482",
    accentHex: "#535866",
    metallic: 0.08,
    roughness: 0.88,
    pattern: "ashlar",
    uScale: 2,
    vScale: 2,
  },
  cobble_plaza: {
    baseHex: "#d5cfc0",
    accentHex: "#b4ac9b",
    metallic: 0.05,
    roughness: 0.78,
    pattern: "cobble",
    uScale: 8,
    vScale: 8,
  },
  cobble_road: {
    baseHex: "#a7a194",
    accentHex: "#878175",
    metallic: 0.04,
    roughness: 0.85,
    pattern: "cobble",
    uScale: 6,
    vScale: 12,
  },
  roof_crimson: {
    baseHex: "#b5482a",
    accentHex: "#8d331b",
    metallic: 0.06,
    roughness: 0.68,
    pattern: "tiles",
    uScale: 3,
    vScale: 3,
  },
  roof_royal_blue: {
    baseHex: "#1e4fa3",
    accentHex: "#153978",
    metallic: 0.14,
    roughness: 0.56,
    pattern: "tiles",
    uScale: 3,
    vScale: 3,
  },
  roof_ochre: {
    baseHex: "#c98b34",
    accentHex: "#9e6920",
    metallic: 0.08,
    roughness: 0.66,
    pattern: "tiles",
    uScale: 3,
    vScale: 3,
  },
  roof_emerald: {
    baseHex: "#2e7d57",
    accentHex: "#1f5a3e",
    metallic: 0.1,
    roughness: 0.62,
    pattern: "tiles",
    uScale: 3,
    vScale: 3,
  },
  roof_slate: {
    baseHex: "#495569",
    accentHex: "#364050",
    metallic: 0.12,
    roughness: 0.72,
    pattern: "tiles",
    uScale: 3,
    vScale: 3,
  },
  timber_dark: {
    baseHex: "#5a3c24",
    accentHex: "#3f2816",
    metallic: 0.04,
    roughness: 0.82,
    pattern: "wood",
    uScale: 2,
    vScale: 2,
  },
  gold_trim: {
    baseHex: "#e8b923",
    accentHex: "#c99512",
    metallic: 0.72,
    roughness: 0.3,
    emissiveHex: "#332506",
    pattern: "solid",
  },
  window_warm: {
    baseHex: "#ffe7a3",
    accentHex: "#5a3c24",
    metallic: 0.1,
    roughness: 0.25,
    emissiveHex: "#d99d34",
    pattern: "window",
  },
  stained_glass: {
    baseHex: "#7cd8ff",
    accentHex: "#f5c445",
    metallic: 0.15,
    roughness: 0.2,
    emissiveHex: "#4b8fc9",
    pattern: "stained_glass",
  },
  magic_cyan: {
    baseHex: "#62dcff",
    accentHex: "#2890d8",
    metallic: 0.2,
    roughness: 0.18,
    emissiveHex: "#289be8",
    pattern: "solid",
  },
  water_fountain: {
    baseHex: "#42b8e8",
    accentHex: "#8be4ff",
    metallic: 0.1,
    roughness: 0.12,
    alpha: 0.84,
    emissiveHex: "#124260",
    pattern: "solid",
  },
  forge_brick: {
    baseHex: "#7d4534",
    accentHex: "#562c20",
    metallic: 0.08,
    roughness: 0.86,
    pattern: "brick",
    uScale: 2,
    vScale: 2,
  },
  forge_ember: {
    baseHex: "#ff7326",
    accentHex: "#ffb648",
    metallic: 0.1,
    roughness: 0.3,
    emissiveHex: "#e04c12",
    pattern: "solid",
  },
  awning_crimson: {
    baseHex: "#c93d32",
    accentHex: "#f5efe0",
    metallic: 0.02,
    roughness: 0.78,
    pattern: "awning",
    uScale: 2,
    vScale: 1,
  },
  awning_gold: {
    baseHex: "#de9d28",
    accentHex: "#f5efe0",
    metallic: 0.02,
    roughness: 0.78,
    pattern: "awning",
    uScale: 2,
    vScale: 1,
  },
  banner_royal: {
    baseHex: "#1e4fa3",
    accentHex: "#e8b923",
    metallic: 0.08,
    roughness: 0.65,
    pattern: "awning",
    uScale: 1,
    vScale: 1,
  },
  clock_face: {
    baseHex: "#fbf5e4",
    accentHex: "#232a38",
    metallic: 0.1,
    roughness: 0.45,
    emissiveHex: "#4d4227",
    pattern: "clock",
  },
  foliage_city: {
    baseHex: "#4a9a5a",
    accentHex: "#357842",
    metallic: 0.02,
    roughness: 0.84,
    pattern: "solid",
  },
  blossom_city: {
    baseHex: "#f29ab8",
    accentHex: "#e06d95",
    metallic: 0.02,
    roughness: 0.78,
    pattern: "solid",
  },
};

/**
 * Isolated PBR material + procedural DynamicTexture pool for a single city instance.
 * Never mutates shared WorldMaterialPalette; disposes cleanly on unload.
 */
export class CityMaterialManager {
  private readonly scene: Scene;
  private readonly materials = new Map<CityMaterialKey, PBRMaterial>();
  private readonly textures: DynamicTexture[] = [];
  private disposed = false;

  constructor(scene: Scene, cityId: string) {
    this.scene = scene;
    for (const key of Object.keys(MATERIAL_RECIPES) as CityMaterialKey[]) {
      const recipe = MATERIAL_RECIPES[key];
      const mat = new PBRMaterial(`city_${cityId}_mat_${key}`, this.scene);
      mat.albedoColor = Color3.FromHexString(recipe.baseHex);
      mat.metallic = recipe.metallic;
      mat.roughness = recipe.roughness;
      if (recipe.emissiveHex) {
        mat.emissiveColor = Color3.FromHexString(recipe.emissiveHex);
      }
      if (recipe.alpha !== undefined && recipe.alpha < 1) {
        mat.alpha = recipe.alpha;
        mat.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND;
      }
      if (recipe.pattern !== "solid") {
        const tex = this.createProceduralTexture(`city_${cityId}_tex_${key}`, recipe);
        mat.albedoTexture = tex;
        this.textures.push(tex);
      }
      mat.freeze();
      this.materials.set(key, mat);
    }
  }

  public get(key: CityMaterialKey): PBRMaterial {
    return this.materials.get(key) ?? this.materials.get("limestone_ivory")!;
  }

  public getMaterialCount(): number {
    return this.materials.size;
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
    for (const tex of this.textures) {
      try {
        const canvas = tex.getContext().canvas;
        canvas.width = 0;
        canvas.height = 0;
      } catch {
        // Ignore if context lost
      }
      tex.dispose();
    }
    this.textures.length = 0;
  }

  private createProceduralTexture(name: string, recipe: MaterialRecipe): DynamicTexture {
    const heroPattern =
      recipe.pattern === "clock" ||
      recipe.pattern === "stained_glass" ||
      recipe.pattern === "window" ||
      recipe.pattern === "ashlar" ||
      recipe.pattern === "timber_plaster";
    const size = heroPattern ? 256 : 128;
    const tex = new DynamicTexture(name, { width: size, height: size }, this.scene, true);
    const ctx = tex.getContext();
    ctx.fillStyle = recipe.baseHex;
    ctx.fillRect(0, 0, size, size);

    if (recipe.pattern === "ashlar") {
      ctx.strokeStyle = recipe.accentHex;
      ctx.lineWidth = 3;
      const rows = 8;
      const rowH = size / rows;
      for (let r = 0; r < rows; r++) {
        const y = r * rowH;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(size, y);
        ctx.stroke();
        const cols = 4;
        const colW = size / cols;
        const offset = (r % 2) * (colW * 0.5);
        for (let c = 0; c <= cols; c++) {
          const x = (c * colW + offset) % size;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x, y + rowH);
          ctx.stroke();
        }
      }
    } else if (recipe.pattern === "timber_plaster") {
      ctx.fillStyle = recipe.accentHex;
      ctx.fillRect(0, 0, size, 16);
      ctx.fillRect(0, size - 16, size, 16);
      ctx.fillRect(0, size / 2 - 7, size, 14);
      ctx.fillRect(0, 0, 14, size);
      ctx.fillRect(size - 14, 0, 14, size);
      ctx.fillRect(size / 2 - 6, 0, 12, size);
      ctx.strokeStyle = recipe.accentHex;
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(14, size / 2);
      ctx.lineTo(size / 2, 16);
      ctx.moveTo(size - 14, size / 2);
      ctx.lineTo(size / 2, 16);
      ctx.stroke();
    } else if (recipe.pattern === "cobble") {
      ctx.fillStyle = recipe.accentHex;
      const step = 32;
      for (let y = 0; y < size; y += step) {
        const shift = ((y / step) % 2) * 16;
        for (let x = -16; x < size + 16; x += step) {
          ctx.strokeStyle = recipe.accentHex;
          ctx.lineWidth = 2.5;
          ctx.strokeRect(x + shift + 2, y + 2, step - 4, step - 4);
        }
      }
    } else if (recipe.pattern === "tiles") {
      ctx.strokeStyle = recipe.accentHex;
      ctx.lineWidth = 3;
      const rowH = 24;
      for (let y = 0; y < size; y += rowH) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(size, y);
        ctx.stroke();
        const shift = ((y / rowH) % 2) * 16;
        for (let x = -16; x < size + 16; x += 32) {
          ctx.beginPath();
          ctx.arc(x + shift + 16, y + rowH * 0.5, 14, 0, Math.PI);
          ctx.stroke();
        }
      }
    } else if (recipe.pattern === "brick") {
      ctx.strokeStyle = recipe.accentHex;
      ctx.lineWidth = 3;
      const rowH = 22;
      for (let y = 0; y < size; y += rowH) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(size, y);
        ctx.stroke();
        const shift = ((y / rowH) % 2) * 24;
        for (let x = -24; x < size + 24; x += 48) {
          ctx.beginPath();
          ctx.moveTo(x + shift, y);
          ctx.lineTo(x + shift, y + rowH);
          ctx.stroke();
        }
      }
    } else if (recipe.pattern === "wood") {
      ctx.strokeStyle = recipe.accentHex;
      ctx.lineWidth = 3;
      for (let y = 8; y < size; y += 20) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(size, y + 3);
        ctx.stroke();
      }
    } else if (recipe.pattern === "window") {
      ctx.fillStyle = recipe.accentHex;
      ctx.fillRect(0, 0, size, 22);
      ctx.fillRect(0, size - 22, size, 22);
      ctx.fillRect(0, 0, 22, size);
      ctx.fillRect(size - 22, 0, 22, size);
      ctx.fillRect(size / 2 - 8, 0, 16, size);
      ctx.fillRect(0, size / 2 - 8, size, 16);
    } else if (recipe.pattern === "stained_glass") {
      ctx.fillStyle = "#1d356b";
      ctx.fillRect(0, 0, size, size);
      ctx.strokeStyle = recipe.accentHex;
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.arc(size / 2, size / 2, size * 0.42, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = recipe.baseHex;
      ctx.beginPath();
      ctx.arc(size / 2, size / 2, size * 0.24, 0, Math.PI * 2);
      ctx.fill();
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(size / 2, size / 2);
        ctx.lineTo(size / 2 + Math.cos(a) * size * 0.42, size / 2 + Math.sin(a) * size * 0.42);
        ctx.stroke();
      }
    } else if (recipe.pattern === "awning") {
      ctx.fillStyle = recipe.accentHex;
      for (let x = 0; x < size; x += 64) {
        ctx.fillRect(x, 0, 32, size);
      }
    } else if (recipe.pattern === "clock") {
      ctx.strokeStyle = recipe.accentHex;
      ctx.lineWidth = 12;
      ctx.beginPath();
      ctx.arc(size / 2, size / 2, size * 0.44, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        ctx.lineWidth = i % 3 === 0 ? 8 : 4;
        ctx.beginPath();
        ctx.moveTo(size / 2 + Math.cos(a) * size * 0.34, size / 2 + Math.sin(a) * size * 0.34);
        ctx.lineTo(size / 2 + Math.cos(a) * size * 0.42, size / 2 + Math.sin(a) * size * 0.42);
        ctx.stroke();
      }
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(size / 2, size / 2);
      ctx.lineTo(size / 2, size * 0.22);
      ctx.moveTo(size / 2, size / 2);
      ctx.lineTo(size * 0.72, size / 2);
      ctx.stroke();
    }

    tex.update(true);
    tex.wrapU = Texture.WRAP_ADDRESSMODE;
    tex.wrapV = Texture.WRAP_ADDRESSMODE;
    tex.uScale = recipe.uScale ?? 1;
    tex.vScale = recipe.vScale ?? 1;
    return tex;
  }
}
