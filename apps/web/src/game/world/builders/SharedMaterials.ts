import { Color3, DynamicTexture, Scene, StandardMaterial } from "@babylonjs/core";

export interface WorldMaterialPalette {
  readonly grassMat: StandardMaterial;
  readonly cobbleMat: StandardMaterial;
  readonly dirtRoadMat: StandardMaterial;
  readonly stoneLightMat: StandardMaterial;
  readonly stoneDarkMat: StandardMaterial;
  readonly ancientStoneMat: StandardMaterial;
  readonly plasterMat: StandardMaterial;
  readonly timberMat: StandardMaterial;
  readonly roofBlueMat: StandardMaterial;
  readonly roofCrimsonMat: StandardMaterial;
  readonly roofEmeraldMat: StandardMaterial;
  readonly goldTrimMat: StandardMaterial;
  readonly windowGlowMat: StandardMaterial;
  readonly lampGlowMat: StandardMaterial;
  readonly magicCyanMat: StandardMaterial;
  readonly magicVioletMat: StandardMaterial;
  readonly portalMat: StandardMaterial;
  readonly waterMat: StandardMaterial;
  readonly barkMat: StandardMaterial;
  readonly foliageEmeraldMat: StandardMaterial;
  readonly foliageSpiritMat: StandardMaterial;
  readonly flowerPinkMat: StandardMaterial;
  readonly flowerGoldMat: StandardMaterial;
  readonly clockFaceMat: StandardMaterial;
  readonly distantMountainMat: StandardMaterial;
  dispose(): void;
}

export function createWorldMaterialPalette(scene: Scene): WorldMaterialPalette {
  const materials: StandardMaterial[] = [];
  const textures: DynamicTexture[] = [];

  const registerMat = (
    name: string,
    diffuse: Color3,
    options?: { emissive?: Color3; specular?: Color3; alpha?: number; backFaceCulling?: boolean },
  ): StandardMaterial => {
    const mat = new StandardMaterial(name, scene);
    mat.diffuseColor = diffuse;
    mat.specularColor = options?.specular ?? new Color3(0.08, 0.08, 0.1);
    if (options?.emissive) {
      mat.emissiveColor = options.emissive;
    }
    if (options?.alpha !== undefined) {
      mat.alpha = options.alpha;
    }
    if (options?.backFaceCulling !== undefined) {
      mat.backFaceCulling = options.backFaceCulling;
    }
    materials.push(mat);
    return mat;
  };

  // 1. Stylized Anime Meadow Grass Texture
  const grassTex = new DynamicTexture("worldGrassTex", { width: 512, height: 512 }, scene, true);
  const gCtx = grassTex.getContext();
  gCtx.fillStyle = "#3b7a57";
  gCtx.fillRect(0, 0, 512, 512);
  gCtx.fillStyle = "#448b62";
  for (let x = 0; x < 8; x++) {
    for (let y = 0; y < 8; y++) {
      if ((x + y) % 2 === 0) {
        gCtx.fillRect(x * 64, y * 64, 64, 64);
      }
    }
  }
  // Subtle anime grass blade accents
  gCtx.fillStyle = "rgba(138, 224, 152, 0.22)";
  for (let i = 0; i < 180; i++) {
    const bx = (i * 73) % 508;
    const by = (i * 137) % 508;
    gCtx.fillRect(bx, by, 4, 10);
  }
  grassTex.update();
  grassTex.uScale = 24;
  grassTex.vScale = 28;
  textures.push(grassTex);

  const grassMat = registerMat("grassMat", new Color3(0.95, 1.0, 0.96), {
    specular: new Color3(0.04, 0.06, 0.05),
  });
  grassMat.diffuseTexture = grassTex;

  // 2. Stylized Cobblestone Plaza Texture
  const cobbleTex = new DynamicTexture("worldCobbleTex", { width: 512, height: 512 }, scene, true);
  const cCtx = cobbleTex.getContext();
  cCtx.fillStyle = "#5c667d";
  cCtx.fillRect(0, 0, 512, 512);
  for (let row = 0; row < 8; row++) {
    const offset = (row % 2) * 32;
    for (let col = -1; col < 9; col++) {
      const shade = ((row * 5 + col * 3) % 3) * 10;
      cCtx.fillStyle = `rgb(${112 + shade}, ${120 + shade}, ${142 + shade})`;
      cCtx.fillRect(col * 64 + offset + 3, row * 64 + 3, 58, 58);
    }
  }
  cobbleTex.update();
  cobbleTex.uScale = 8;
  cobbleTex.vScale = 8;
  textures.push(cobbleTex);

  const cobbleMat = registerMat("cobbleMat", new Color3(0.96, 0.96, 1.0), {
    specular: new Color3(0.12, 0.13, 0.16),
  });
  cobbleMat.diffuseTexture = cobbleTex;

  // 3. Warm Dirt Road Texture
  const dirtTex = new DynamicTexture("worldDirtTex", { width: 256, height: 256 }, scene, true);
  const dCtx = dirtTex.getContext();
  dCtx.fillStyle = "#9b7e5c";
  dCtx.fillRect(0, 0, 256, 256);
  dCtx.fillStyle = "rgba(186, 158, 120, 0.35)";
  for (let i = 0; i < 90; i++) {
    dCtx.fillRect((i * 53) % 246, (i * 97) % 246, 10, 6);
  }
  dirtTex.update();
  dirtTex.uScale = 2;
  dirtTex.vScale = 14;
  textures.push(dirtTex);

  const dirtRoadMat = registerMat("dirtRoadMat", new Color3(1.0, 0.96, 0.9), {
    specular: new Color3(0.05, 0.04, 0.03),
  });
  dirtRoadMat.diffuseTexture = dirtTex;

  // 4. Clock Face Texture
  const clockTex = new DynamicTexture("clockFaceTex", { width: 256, height: 256 }, scene, true);
  const kCtx = clockTex.getContext();
  kCtx.fillStyle = "#f4ebd0";
  kCtx.fillRect(0, 0, 256, 256);
  kCtx.strokeStyle = "#b88a32";
  kCtx.lineWidth = 14;
  kCtx.beginPath();
  kCtx.arc(128, 128, 114, 0, Math.PI * 2);
  kCtx.stroke();
  kCtx.strokeStyle = "#2b3654";
  kCtx.lineWidth = 6;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    kCtx.beginPath();
    kCtx.moveTo(128 + Math.cos(a) * 86, 128 + Math.sin(a) * 86);
    kCtx.lineTo(128 + Math.cos(a) * 102, 128 + Math.sin(a) * 102);
    kCtx.stroke();
  }
  // Clock hands (10:10 fantasy emblem angle)
  kCtx.lineWidth = 9;
  kCtx.beginPath();
  kCtx.moveTo(128, 128);
  kCtx.lineTo(78, 92);
  kCtx.stroke();
  kCtx.lineWidth = 6;
  kCtx.beginPath();
  kCtx.moveTo(128, 128);
  kCtx.lineTo(182, 82);
  kCtx.stroke();
  clockTex.update();
  textures.push(clockTex);

  const clockFaceMat = registerMat("clockFaceMat", new Color3(1, 0.98, 0.92), {
    emissive: new Color3(0.28, 0.24, 0.14),
  });
  clockFaceMat.diffuseTexture = clockTex;

  return {
    grassMat,
    cobbleMat,
    dirtRoadMat,
    stoneLightMat: registerMat("stoneLightMat", new Color3(0.62, 0.65, 0.72)),
    stoneDarkMat: registerMat("stoneDarkMat", new Color3(0.32, 0.36, 0.46)),
    ancientStoneMat: registerMat("ancientStoneMat", new Color3(0.26, 0.29, 0.37)),
    plasterMat: registerMat("plasterMat", new Color3(0.92, 0.89, 0.82)),
    timberMat: registerMat("timberMat", new Color3(0.36, 0.23, 0.15)),
    roofBlueMat: registerMat("roofBlueMat", new Color3(0.22, 0.42, 0.72)),
    roofCrimsonMat: registerMat("roofCrimsonMat", new Color3(0.68, 0.24, 0.32)),
    roofEmeraldMat: registerMat("roofEmeraldMat", new Color3(0.2, 0.56, 0.5)),
    goldTrimMat: registerMat("goldTrimMat", new Color3(0.92, 0.76, 0.34), {
      emissive: new Color3(0.18, 0.13, 0.03),
    }),
    windowGlowMat: registerMat("windowGlowMat", new Color3(1.0, 0.9, 0.62), {
      emissive: new Color3(0.65, 0.5, 0.2),
    }),
    lampGlowMat: registerMat("lampGlowMat", new Color3(0.75, 0.95, 1.0), {
      emissive: new Color3(0.45, 0.82, 1.0),
    }),
    magicCyanMat: registerMat("magicCyanMat", new Color3(0.38, 0.82, 1.0), {
      emissive: new Color3(0.22, 0.62, 0.95),
    }),
    magicVioletMat: registerMat("magicVioletMat", new Color3(0.68, 0.45, 1.0), {
      emissive: new Color3(0.4, 0.22, 0.85),
    }),
    portalMat: registerMat("portalMat", new Color3(0.42, 0.72, 1.0), {
      emissive: new Color3(0.38, 0.28, 0.95),
      alpha: 0.86,
      backFaceCulling: false,
    }),
    waterMat: registerMat("waterMat", new Color3(0.22, 0.64, 0.86), {
      emissive: new Color3(0.06, 0.22, 0.36),
      specular: new Color3(0.45, 0.65, 0.8),
      alpha: 0.85,
    }),
    barkMat: registerMat("barkMat", new Color3(0.38, 0.26, 0.18)),
    foliageEmeraldMat: registerMat("foliageEmeraldMat", new Color3(0.22, 0.62, 0.44)),
    foliageSpiritMat: registerMat("foliageSpiritMat", new Color3(0.58, 0.48, 0.86), {
      emissive: new Color3(0.12, 0.08, 0.22),
    }),
    flowerPinkMat: registerMat("flowerPinkMat", new Color3(0.96, 0.56, 0.76), {
      emissive: new Color3(0.18, 0.06, 0.12),
    }),
    flowerGoldMat: registerMat("flowerGoldMat", new Color3(0.98, 0.84, 0.34), {
      emissive: new Color3(0.16, 0.12, 0.02),
    }),
    clockFaceMat,
    distantMountainMat: registerMat("distantMountainMat", new Color3(0.24, 0.34, 0.52)),
    dispose: () => {
      for (const mat of materials) {
        mat.dispose();
      }
      for (const tex of textures) {
        tex.dispose();
      }
    },
  };
}
