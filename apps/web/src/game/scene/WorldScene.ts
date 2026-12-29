import {
  Color3,
  Color4,
  DirectionalLight,
  DynamicTexture,
  HemisphericLight,
  Mesh,
  MeshBuilder,
  Scene,
  ShadowGenerator,
  StandardMaterial,
  Vector3,
} from "@babylonjs/core";
import type { GroundPhysics } from "../physics/GroundPhysics";

export interface WorldSceneHandles {
  readonly shadowGenerator: ShadowGenerator;
  readonly updateAmbient: (elapsedSeconds: number) => void;
  readonly dispose: () => void;
}

export function createWorldScene(scene: Scene, physics: GroundPhysics): WorldSceneHandles {
  // Stylized Anime Fantasy twilight-azure atmosphere
  scene.clearColor = new Color4(0.08, 0.14, 0.28, 1);
  scene.fogMode = Scene.FOGMODE_EXP2;
  scene.fogDensity = 0.0085;
  scene.fogColor = new Color3(0.11, 0.19, 0.36);

  const hemiLight = new HemisphericLight("worldHemiLight", new Vector3(0.1, 1, 0.15), scene);
  hemiLight.intensity = 0.9;
  hemiLight.diffuse = new Color3(0.84, 0.92, 1.0);
  hemiLight.groundColor = new Color3(0.16, 0.24, 0.3);

  const sunLight = new DirectionalLight("worldSunLight", new Vector3(-0.6, -1.2, -0.5), scene);
  sunLight.position = new Vector3(18, 32, 16);
  sunLight.intensity = 1.05;
  sunLight.diffuse = new Color3(1.0, 0.95, 0.86);

  const shadowGenerator = new ShadowGenerator(1024, sunLight);
  shadowGenerator.useBlurExponentialShadowMap = true;
  shadowGenerator.blurKernel = 16;

  const disposableMeshes: Mesh[] = [];
  const disposableMaterials: StandardMaterial[] = [];

  // Procedural Anime Meadow Tile Texture (zero external assets)
  const groundTex = new DynamicTexture("worldGroundTex", { width: 512, height: 512 }, scene, true);
  const ctx = groundTex.getContext();
  ctx.fillStyle = "#264d47";
  ctx.fillRect(0, 0, 512, 512);

  // Subtle checkerboard + fantasy grass tufts for clear motion perception
  ctx.fillStyle = "#2b5750";
  for (let gx = 0; gx < 8; gx++) {
    for (let gy = 0; gy < 8; gy++) {
      if ((gx + gy) % 2 === 0) {
        ctx.fillRect(gx * 64, gy * 64, 64, 64);
      }
    }
  }
  ctx.strokeStyle = "rgba(130, 210, 200, 0.14)";
  ctx.lineWidth = 2;
  for (let i = 0; i <= 512; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }
  groundTex.update();
  groundTex.uScale = 14;
  groundTex.vScale = 14;

  const groundMat = new StandardMaterial("worldGroundMat", scene);
  groundMat.diffuseTexture = groundTex;
  groundMat.specularColor = new Color3(0.06, 0.08, 0.1);
  disposableMaterials.push(groundMat);

  const ground = MeshBuilder.CreateGround(
    "worldGround",
    { width: 90, height: 90, subdivisions: 4 },
    scene,
  );
  ground.material = groundMat;
  ground.receiveShadows = true;
  ground.isPickable = false;
  disposableMeshes.push(ground);

  // Flush Sanctuary Plaza Circle at spawn
  const plazaMat = new StandardMaterial("plazaMat", scene);
  plazaMat.diffuseColor = new Color3(0.24, 0.29, 0.42);
  plazaMat.specularColor = new Color3(0.12, 0.14, 0.2);
  disposableMaterials.push(plazaMat);

  const plazaDisc = MeshBuilder.CreateDisc(
    "sanctuaryPlaza",
    { radius: 9.5, tessellation: 36 },
    scene,
  );
  plazaDisc.rotation.x = Math.PI / 2;
  plazaDisc.position.y = 0.015;
  plazaDisc.material = plazaMat;
  plazaDisc.receiveShadows = true;
  plazaDisc.isPickable = false;
  disposableMeshes.push(plazaDisc);

  const runeRingMat = new StandardMaterial("runeRingMat", scene);
  runeRingMat.diffuseColor = new Color3(0.35, 0.78, 1.0);
  runeRingMat.emissiveColor = new Color3(0.16, 0.45, 0.78);
  disposableMaterials.push(runeRingMat);

  const runeRing = MeshBuilder.CreateTorus(
    "sanctuaryRing",
    { diameter: 18.6, thickness: 0.12, tessellation: 48 },
    scene,
  );
  runeRing.position.y = 0.04;
  runeRing.material = runeRingMat;
  runeRing.isPickable = false;
  disposableMeshes.push(runeRing);

  // Four Rune Pillars + Floating Crystals around the plaza for spatial landmarks
  const stoneMat = new StandardMaterial("stoneMat", scene);
  stoneMat.diffuseColor = new Color3(0.32, 0.36, 0.48);
  stoneMat.specularColor = new Color3(0.15, 0.16, 0.22);
  disposableMaterials.push(stoneMat);

  const crystalMat = new StandardMaterial("landmarkCrystalMat", scene);
  crystalMat.diffuseColor = new Color3(0.45, 0.78, 1.0);
  crystalMat.emissiveColor = new Color3(0.22, 0.52, 0.92);
  disposableMaterials.push(crystalMat);

  const floatingCrystals: { mesh: Mesh; baseY: number; phase: number }[] = [];
  const pillarRadius = 11.5;
  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI) / 2 + Math.PI / 4;
    const px = Math.cos(angle) * pillarRadius;
    const pz = Math.sin(angle) * pillarRadius;

    const pillar = MeshBuilder.CreateCylinder(
      `runePillar_${i}`,
      { height: 3.4, diameterTop: 0.62, diameterBottom: 0.9, tessellation: 8 },
      scene,
    );
    pillar.position = new Vector3(px, 1.7, pz);
    pillar.material = stoneMat;
    pillar.receiveShadows = true;
    pillar.isPickable = false;
    shadowGenerator.addShadowCaster(pillar);
    disposableMeshes.push(pillar);

    const crystal = MeshBuilder.CreatePolyhedron(
      `landmarkCrystal_${i}`,
      { type: 1, size: 0.45 },
      scene,
    );
    const baseY = 4.25;
    crystal.position = new Vector3(px, baseY, pz);
    crystal.material = crystalMat;
    crystal.isPickable = false;
    disposableMeshes.push(crystal);
    floatingCrystals.push({ mesh: crystal, baseY, phase: i * 1.4 });
  }

  // Two low walkable stone platforms (registered in GroundPhysics for jump/fall testing)
  const stepSpecs = [
    { id: "step_low", x: 5.2, z: 3.0, width: 3.2, depth: 3.2, height: 0.65 },
    { id: "step_high", x: 8.6, z: 3.0, width: 3.2, depth: 3.2, height: 1.25 },
  ] as const;

  for (const spec of stepSpecs) {
    const block = MeshBuilder.CreateBox(
      spec.id,
      { width: spec.width, height: spec.height, depth: spec.depth },
      scene,
    );
    block.position = new Vector3(spec.x, spec.height / 2, spec.z);
    block.material = stoneMat;
    block.receiveShadows = true;
    block.isPickable = false;
    shadowGenerator.addShadowCaster(block);
    disposableMeshes.push(block);

    physics.addPlatform({
      id: spec.id,
      minX: spec.x - spec.width / 2,
      maxX: spec.x + spec.width / 2,
      minZ: spec.z - spec.depth / 2,
      maxZ: spec.z + spec.depth / 2,
      topY: spec.height,
    });
  }

  return {
    shadowGenerator,
    updateAmbient: (elapsedSeconds: number) => {
      for (const item of floatingCrystals) {
        item.mesh.rotation.y = elapsedSeconds * 0.8 + item.phase;
        item.mesh.position.y = item.baseY + Math.sin(elapsedSeconds * 2.1 + item.phase) * 0.22;
      }
    },
    dispose: () => {
      for (const mesh of disposableMeshes) {
        mesh.dispose();
      }
      for (const mat of disposableMaterials) {
        mat.dispose();
      }
      groundTex.dispose();
      shadowGenerator.dispose();
      hemiLight.dispose();
      sunLight.dispose();
    },
  };
}
