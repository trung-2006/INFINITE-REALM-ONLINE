import {
  ArcRotateCamera,
  Color3,
  Color4,
  DirectionalLight,
  Engine,
  HemisphericLight,
  Mesh,
  MeshBuilder,
  PointLight,
  Scene,
  ShadowGenerator,
  TransformNode,
  Vector3,
} from "@babylonjs/core";
import { AssetLoader } from "../AssetLoader";
import { AssetRegistry } from "../AssetRegistry";
import { EnvironmentAssetPipeline } from "../adapters/EnvironmentAssetPipeline";
import { GltfCharacterModel } from "../adapters/GltfCharacterModel";
import { GltfEnemyModel } from "../adapters/GltfEntityModel";
import type {
  AssetLoadProgress,
  AssetPipelineDiagnostics,
  InstantiatedAssetHandle,
} from "../types/Asset.types";

export interface ZoneCycleBenchmarkResult {
  readonly cycles: number;
  readonly avgCycleMs: number;
  readonly maxCycleMs: number;
  readonly beforeMeshes: number;
  readonly afterMeshes: number;
  readonly beforeMaterials: number;
  readonly afterMaterials: number;
  readonly beforeTextures: number;
  readonly afterTextures: number;
  readonly beforeSkeletons: number;
  readonly afterSkeletons: number;
  readonly beforeContainers: number;
  readonly afterContainers: number;
  readonly jsHeapBeforeMb: number | null;
  readonly jsHeapAfterMb: number | null;
  readonly zeroLeakVerified: boolean;
}

export interface ShowcaseTelemetrySnapshot {
  readonly status: "loading" | "ready" | "error";
  readonly errorMessage: string | null;
  readonly totalLoadTimeMs: number;
  readonly perAssetLoadMs: Readonly<Record<string, number>>;
  readonly fps: number;
  readonly activeFoxClip: string;
  readonly weaponAttached: boolean;
  readonly hitFlashActive: boolean;
  readonly humanoidMappedBones: number;
  readonly humanoidBoneSockets: number;
  readonly monsterMappedBones: number;
  readonly monsterClips: readonly string[];
  readonly fallbackTestPassed: boolean;
  readonly dedupeTestPassed: boolean;
  readonly diagnostics: AssetPipelineDiagnostics;
  readonly zoneBenchmark: ZoneCycleBenchmarkResult | null;
}

function getJsHeapMb(): number | null {
  const perf = performance as unknown as { memory?: { usedJSHeapSize?: number } };
  if (perf?.memory?.usedJSHeapSize) {
    return Number((perf.memory.usedJSHeapSize / 1024 / 1024).toFixed(2));
  }
  return null;
}

/**
 * Visual Quality Gate — Asset Showcase Scene (Task 019-A Section X).
 * Displays all 5 real binary .glb assets simultaneously with PBR lighting,
 * skeletal animation, weapon socket attachment, shared material calibration matrix,
 * duplicate-load prevention check, fallback test, and 20x Zone Load/Unload benchmark.
 */
export class AssetShowcaseScene {
  private readonly engine: Engine;
  private readonly scene: Scene;
  private readonly camera: ArcRotateCamera;
  private readonly shadowGenerator: ShadowGenerator;
  private readonly registry: AssetRegistry;
  private readonly loader: AssetLoader;
  private readonly envPipeline: EnvironmentAssetPipeline;
  private readonly onUpdate?: (snapshot: ShowcaseTelemetrySnapshot) => void;

  private humanoid: GltfCharacterModel | null = null;
  private monster: GltfEnemyModel | null = null;
  private weaponDisplay: InstantiatedAssetHandle | null = null;
  private bottleDisplay: InstantiatedAssetHandle | null = null;
  private studioMeshes: Mesh[] = [];
  private weaponPivot: TransformNode | null = null;
  private bottlePivot: TransformNode | null = null;

  private status: "loading" | "ready" | "error" = "loading";
  private errorMessage: string | null = null;
  private totalLoadTimeMs = 0;
  private perAssetLoadMs: Record<string, number> = {};
  private activeFoxClip = "Run";
  private weaponAttached = true;
  private hitFlashActive = false;
  private fallbackTestPassed = false;
  private dedupeTestPassed = false;
  private zoneBenchmark: ZoneCycleBenchmarkResult | null = null;
  private elapsedSeconds = 0;
  private telemetryTimer = 0;
  private disposed = false;

  private readonly handleResize = (): void => {
    if (!this.disposed) this.engine.resize();
  };

  constructor(
    canvas: HTMLCanvasElement,
    options?: {
      readonly onUpdate?: (snapshot: ShowcaseTelemetrySnapshot) => void;
      readonly onProgress?: (progress: AssetLoadProgress) => void;
    },
  ) {
    this.onUpdate = options?.onUpdate;

    this.engine = new Engine(canvas, true, {
      preserveDrawingBuffer: true,
      stencil: true,
      antialias: true,
    });
    this.scene = new Scene(this.engine);
    this.scene.clearColor = new Color4(0.05, 0.08, 0.16, 1.0);
    this.scene.fogMode = Scene.FOGMODE_EXP2;
    this.scene.fogColor = new Color3(0.06, 0.09, 0.18);
    this.scene.fogDensity = 0.015;

    // Studio Camera
    this.camera = new ArcRotateCamera(
      "showcaseCamera",
      -Math.PI / 2,
      1.18,
      12.4,
      new Vector3(0.9, 1.35, -0.4),
      this.scene,
    );
    this.camera.lowerBetaLimit = 0.35;
    this.camera.upperBetaLimit = 1.48;
    this.camera.lowerRadiusLimit = 4.0;
    this.camera.upperRadiusLimit = 22.0;
    this.camera.wheelPrecision = 30;
    this.camera.attachControl(canvas, true);

    // High-Quality Anime Fantasy PBR Studio Lighting (Hemispheric + Key Shadow + Warm/Cool Rim)
    const hemi = new HemisphericLight("showcaseHemi", new Vector3(0.15, 1, 0.2), this.scene);
    hemi.intensity = 0.85;
    hemi.diffuse = new Color3(0.86, 0.93, 1.0);
    hemi.groundColor = new Color3(0.18, 0.2, 0.28);

    const keyLight = new DirectionalLight(
      "showcaseKeyLight",
      new Vector3(-0.55, -1.1, 0.65),
      this.scene,
    );
    keyLight.position = new Vector3(10, 18, -10);
    keyLight.intensity = 2.1;
    keyLight.diffuse = new Color3(1.0, 0.96, 0.88);

    const rimLight = new PointLight("showcaseRimLight", new Vector3(-6, 5, 6), this.scene);
    rimLight.intensity = 1.2;
    rimLight.diffuse = new Color3(0.45, 0.78, 1.0);

    this.shadowGenerator = new ShadowGenerator(2048, keyLight);
    this.shadowGenerator.useBlurExponentialShadowMap = true;
    this.shadowGenerator.blurKernel = 16;

    this.registry = new AssetRegistry();
    this.loader = new AssetLoader(this.scene, this.registry, {
      maxRetries: 1,
      retryBaseDelayMs: 80,
      onProgress: options?.onProgress,
    });
    this.envPipeline = new EnvironmentAssetPipeline(this.loader);

    this.buildStudioStage();
    this.buildPbrMaterialCalibrationRack();

    window.addEventListener("resize", this.handleResize);
    this.engine.runRenderLoop(() => {
      if (this.disposed) return;
      const dt = Math.min(0.05, this.engine.getDeltaTime() / 1000);
      this.elapsedSeconds += dt;

      if (this.weaponPivot) {
        this.weaponPivot.rotation.y = this.elapsedSeconds * 1.1;
        this.weaponPivot.position.y = 1.2 + Math.sin(this.elapsedSeconds * 2.2) * 0.08;
      }
      if (this.bottlePivot) {
        this.bottlePivot.rotation.y = -this.elapsedSeconds * 0.7;
      }

      this.scene.render();
      this.telemetryTimer += dt;
      if (this.telemetryTimer >= 0.2) {
        this.telemetryTimer = 0;
        this.emitSnapshot();
      }
    });

    if (typeof window !== "undefined") {
      (window as unknown as Record<string, unknown>).__IRO_SHOWCASE__ = this;
    }

    void this.loadAllShowcaseAssets();
  }

  public getSnapshot(): ShowcaseTelemetrySnapshot {
    return {
      status: this.status,
      errorMessage: this.errorMessage,
      totalLoadTimeMs: this.totalLoadTimeMs,
      perAssetLoadMs: { ...this.perAssetLoadMs },
      fps: Math.round(this.engine.getFps()),
      activeFoxClip: this.activeFoxClip,
      weaponAttached: this.weaponAttached,
      hitFlashActive: this.hitFlashActive,
      humanoidMappedBones: this.humanoid?.skeletonMap.mappedCount ?? 0,
      humanoidBoneSockets: this.humanoid?.boneAttachedSocketCount ?? 0,
      monsterMappedBones: this.monster?.skeletonMap.mappedCount ?? 0,
      monsterClips: this.monster?.animationManager.getAvailableClipNames() ?? [],
      fallbackTestPassed: this.fallbackTestPassed,
      dedupeTestPassed: this.dedupeTestPassed,
      diagnostics: this.loader.getDiagnostics(),
      zoneBenchmark: this.zoneBenchmark,
    };
  }

  public setMonsterClip(clipName: "Survey" | "Walk" | "Run"): void {
    if (!this.monster || this.disposed) return;
    this.activeFoxClip = clipName;
    this.monster.animationManager.playClipByName(clipName, true, 1.0);
    this.emitSnapshot();
  }

  public async toggleWeaponAttachment(): Promise<void> {
    if (!this.humanoid || this.disposed) return;
    this.weaponAttached = !this.weaponAttached;
    if (this.weaponAttached) {
      await this.humanoid.attachEquipmentAsset(
        this.loader,
        "weaponSocket",
        "weapon_aether_broadsword",
      );
    } else {
      this.humanoid.detachEquipmentAsset("weaponSocket");
    }
    this.emitSnapshot();
  }

  public toggleHitFlash(): void {
    if (!this.monster || !this.humanoid || this.disposed) return;
    this.hitFlashActive = !this.hitFlashActive;
    this.monster.setHitFlash(this.hitFlashActive);
    this.humanoid.setDamageReaction(this.hitFlashActive);
    this.emitSnapshot();
  }

  /**
   * Executes 20 consecutive Zone Load/Unload streaming cycles and verifies zero leaks
   * across meshes, materials, textures, skeletons, and cached containers (Section IX).
   */
  public async runZoneStreamingStressTest(cycles = 20): Promise<ZoneCycleBenchmarkResult> {
    // Establish baseline after initial warmup of showcase
    this.envPipeline.unloadZone("SHOWCASE_ENV_STREAM", false);
    const diagBefore = this.loader.getDiagnostics();
    const heapBefore = getJsHeapMb();
    const cycleTimes: number[] = [];

    for (let i = 0; i < cycles; i++) {
      const zoneId = i % 2 === 0 ? "STREAM_ZONE_CITY" : "STREAM_ZONE_OUTSKIRTS";
      const xOffset = i % 2 === 0 ? 1.4 : 1.65;
      const t0 = performance.now();
      await this.envPipeline.switchActiveZone(
        zoneId,
        [
          {
            assetId: "env_fantasy_street_lantern",
            placements: [
              { position: { x: xOffset, y: 0.25, z: -0.6 }, rotationY: 0 },
              { position: { x: xOffset, y: 0.25, z: 1.6 }, rotationY: Math.PI },
            ],
            lodCullDistance: 55,
          },
        ],
        false,
      );
      this.envPipeline.unloadZone(zoneId, false);
      cycleTimes.push(performance.now() - t0);
    }

    const diagAfter = this.loader.getDiagnostics();
    const heapAfter = getJsHeapMb();

    // Restore showcase environment lantern after benchmark
    await this.envPipeline.loadZone("SHOWCASE_ENV_STREAM", [
      {
        assetId: "env_fantasy_street_lantern",
        placements: [
          { position: { x: 1.4, y: 0.22, z: 0.1 }, rotationY: 0 },
          { position: { x: 1.4, y: 0.22, z: 2.3 }, rotationY: Math.PI * 0.5 },
        ],
        lodCullDistance: 65,
      },
    ]);

    const avgCycleMs = Number(
      (cycleTimes.reduce((a, b) => a + b, 0) / Math.max(1, cycleTimes.length)).toFixed(2),
    );
    const maxCycleMs = Number(Math.max(0, ...cycleTimes).toFixed(2));

    const zeroLeakVerified =
      diagBefore.sceneMeshCount === diagAfter.sceneMeshCount &&
      diagBefore.sceneMaterialCount === diagAfter.sceneMaterialCount &&
      diagBefore.sceneTextureCount === diagAfter.sceneTextureCount &&
      diagBefore.sceneSkeletonCount === diagAfter.sceneSkeletonCount &&
      diagBefore.activeInstances === diagAfter.activeInstances;

    this.zoneBenchmark = {
      cycles,
      avgCycleMs,
      maxCycleMs,
      beforeMeshes: diagBefore.sceneMeshCount,
      afterMeshes: diagAfter.sceneMeshCount,
      beforeMaterials: diagBefore.sceneMaterialCount,
      afterMaterials: diagAfter.sceneMaterialCount,
      beforeTextures: diagBefore.sceneTextureCount,
      afterTextures: diagAfter.sceneTextureCount,
      beforeSkeletons: diagBefore.sceneSkeletonCount,
      afterSkeletons: diagAfter.sceneSkeletonCount,
      beforeContainers: diagBefore.cachedContainers,
      afterContainers: diagAfter.cachedContainers,
      jsHeapBeforeMb: heapBefore,
      jsHeapAfterMb: heapAfter,
      zeroLeakVerified,
    };

    this.emitSnapshot();
    return this.zoneBenchmark;
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    window.removeEventListener("resize", this.handleResize);
    this.engine.stopRenderLoop();
    if (typeof window !== "undefined") {
      delete (window as unknown as Record<string, unknown>).__IRO_SHOWCASE__;
    }
    this.humanoid?.dispose();
    this.monster?.dispose();
    this.weaponDisplay?.dispose();
    this.bottleDisplay?.dispose();
    this.envPipeline.dispose();
    this.loader.dispose();
    for (const m of this.studioMeshes) {
      if (!m.isDisposed()) m.dispose();
    }
    this.studioMeshes = [];
    this.shadowGenerator.dispose();
    this.camera.dispose();
    this.scene.dispose();
    this.engine.dispose();
  }

  private async loadAllShowcaseAssets(): Promise<void> {
    const t0 = performance.now();
    try {
      // 1. Verify concurrent duplicate-load deduplication (3 concurrent preload calls -> 1 fetch)
      const [r1, r2, r3] = await Promise.all([
        this.loader.preloadAsset("weapon_aether_broadsword"),
        this.loader.preloadAsset("weapon_aether_broadsword"),
        this.loader.preloadAsset("weapon_aether_broadsword"),
      ]);
      this.dedupeTestPassed = r1 === r2 && r2 === r3 && !r1.isFallback;

      // 2. Preload all 5 showcase GLB assets concurrently
      const allIds = [
        "char_humanoid_showcase",
        "monster_beast_fox",
        "env_fantasy_street_lantern",
        "weapon_aether_broadsword",
        "effect_pbr_calibration_bottle",
      ];
      const records = await this.loader.preloadMany(allIds);
      for (const rec of records) {
        this.perAssetLoadMs[rec.entry.id] = rec.loadDurationMs;
      }

      if (this.disposed) return;

      // 3. Instantiate Humanoid GLB + attach Weapon GLB onto weaponSocket (Right Hand bone)
      this.humanoid = await GltfCharacterModel.create(this.loader, "char_humanoid_showcase", null);
      this.humanoid.visualRoot.position.set(-4.2, 0.22, 0.2);
      this.humanoid.playAnimationState("WALK", 1.0);
      await this.humanoid.attachEquipmentAsset(
        this.loader,
        "weaponSocket",
        "weapon_aether_broadsword",
      );
      for (const m of this.humanoid.getShadowCasterMeshes()) {
        this.shadowGenerator.addShadowCaster(m);
      }

      // 4. Instantiate Monster GLB (Fox with Survey/Walk/Run)
      this.monster = await GltfEnemyModel.create(this.loader, { assetId: "monster_beast_fox" }, null);
      this.monster.visualRoot.position.set(-1.5, 0.22, 0.2);
      this.monster.animationManager.playClipByName("Run", true, 1.0);
      for (const m of this.monster.getShadowCasterMeshes()) {
        this.shadowGenerator.addShadowCaster(m);
      }

      // 5. Instantiate Environment GLB via Zone EnvironmentAssetPipeline (2 shared instances)
      await this.envPipeline.loadZone("SHOWCASE_ENV_STREAM", [
        {
          assetId: "env_fantasy_street_lantern",
          placements: [
            { position: { x: 1.4, y: 0.22, z: 0.1 }, rotationY: 0 },
            { position: { x: 1.4, y: 0.22, z: 2.3 }, rotationY: Math.PI * 0.5 },
          ],
          lodCullDistance: 65,
        },
      ]);

      // 6. Instantiate Rotating Weapon GLB Display
      this.weaponPivot = new TransformNode("showcaseWeaponPivot", this.scene);
      this.weaponPivot.position.set(4.1, 1.2, 0.2);
      this.weaponDisplay = this.loader.cache.instantiate("weapon_aether_broadsword", this.weaponPivot, {
        scaleOverride: 1.45,
      });
      for (const m of this.weaponDisplay.meshes) {
        this.shadowGenerator.addShadowCaster(m);
      }

      // 7. Instantiate PBR Material Calibration GLB Vessel
      this.bottlePivot = new TransformNode("showcaseBottlePivot", this.scene);
      this.bottlePivot.position.set(0, 0.45, -3.2);
      this.bottleDisplay = this.loader.cache.instantiate(
        "effect_pbr_calibration_bottle",
        this.bottlePivot,
      );

      // 8. Verify Retry + Fallback Resilience with a synthetic missing asset (cleaned up immediately)
      this.registry.register(
        {
          id: "__missing_fallback_probe__",
          name: "Fallback Resilience Probe",
          category: "effects",
          url: "/assets/effects/__nonexistent_probe__.glb",
          status: "CALIBRATION_TEST",
          license: "CC0-1.0",
          source: "Internal Test",
          scale: 1,
          rotationYOffset: 0,
          originOffsetY: 0,
          polygonCount: 0,
          textureSummary: "None",
          skeletonProfile: "NONE",
          animations: {},
          zones: [],
        },
        true,
      );
      const fbRec = await this.loader.preloadAsset("__missing_fallback_probe__");
      const fbInst = this.loader.cache.instantiate("__missing_fallback_probe__");
      this.fallbackTestPassed = fbRec.isFallback && fbInst.isFallback;
      fbInst.dispose();
      this.loader.releaseAsset("__missing_fallback_probe__", true);

      this.totalLoadTimeMs = Number((performance.now() - t0).toFixed(2));
      this.status = "ready";
      this.emitSnapshot();
    } catch (err) {
      this.status = "error";
      this.errorMessage = err instanceof Error ? err.message : String(err);
      this.emitSnapshot();
    }
  }

  private buildStudioStage(): void {
    const floorMat = this.loader.materialManager.getOrCreatePbrMaterial({
      key: "showcase_floor_pbr",
      baseColor: [0.12, 0.15, 0.24],
      metallic: 0.15,
      roughness: 0.68,
    });
    const pedestalMat = this.loader.materialManager.getOrCreatePbrMaterial({
      key: "showcase_pedestal_pbr",
      baseColor: [0.18, 0.22, 0.34],
      metallic: 0.35,
      roughness: 0.42,
    });
    const trimMat = this.loader.materialManager.getOrCreatePbrMaterial({
      key: "showcase_trim_gold_pbr",
      baseColor: [0.92, 0.74, 0.28],
      metallic: 0.88,
      roughness: 0.26,
      emissive: [0.14, 0.1, 0.02],
    });

    const ground = MeshBuilder.CreateGround("showcaseGround", { width: 28, height: 22 }, this.scene);
    ground.material = floorMat;
    ground.receiveShadows = true;
    this.studioMeshes.push(ground);

    const pedestalXs = [-4.2, -1.5, 1.4, 4.1];
    for (let i = 0; i < pedestalXs.length; i++) {
      const px = pedestalXs[i]!;
      const base = MeshBuilder.CreateCylinder(
        `showcasePedestal_${i}`,
        { height: 0.22, diameter: 2.1, tessellation: 28 },
        this.scene,
      );
      base.position.set(px, 0.11, 0.2);
      base.material = pedestalMat;
      base.receiveShadows = true;
      this.studioMeshes.push(base);

      const ring = MeshBuilder.CreateTorus(
        `showcasePedestalRing_${i}`,
        { diameter: 2.12, thickness: 0.04, tessellation: 32 },
        this.scene,
      );
      ring.position.set(px, 0.22, 0.2);
      ring.material = trimMat;
      this.studioMeshes.push(ring);
    }
  }

  private buildPbrMaterialCalibrationRack(): void {
    // 4 Metallic levels (0.0, 0.35, 0.7, 1.0) x 3 Roughness levels (0.12, 0.48, 0.88) via shared MaterialManager
    const metallics = [0.0, 0.35, 0.7, 1.0];
    const roughnesses = [0.12, 0.48, 0.88];

    for (let r = 0; r < roughnesses.length; r++) {
      for (let m = 0; m < metallics.length; m++) {
        const met = metallics[m]!;
        const rgh = roughnesses[r]!;
        const mat = this.loader.materialManager.getOrCreatePbrMaterial({
          key: `pbr_calib_m${met}_r${rgh}`,
          baseColor: [0.62, 0.76, 0.96],
          metallic: met,
          roughness: rgh,
        });
        const sphere = MeshBuilder.CreateSphere(
          `pbrCalibSphere_${m}_${r}`,
          { diameter: 0.36, segments: 18 },
          this.scene,
        );
        sphere.position.set(-2.4 + m * 0.56, 0.55 + r * 0.52, -3.2);
        sphere.material = mat;
        this.studioMeshes.push(sphere);
      }
    }
  }

  private emitSnapshot(): void {
    this.onUpdate?.(this.getSnapshot());
  }
}
