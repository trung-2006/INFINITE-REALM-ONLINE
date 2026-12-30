import {
  ArcRotateCamera,
  Color3,
  Color4,
  DirectionalLight,
  Engine,
  HemisphericLight,
  MeshBuilder,
  Scene,
  SceneInstrumentation,
  ShadowGenerator,
  SkeletonViewer,
  StandardMaterial,
  TransformNode,
  Vector3,
} from "@babylonjs/core";
import { AssetLoader } from "../AssetLoader";
import { GltfEnemyModel, GltfNpcModel } from "../adapters/GltfEntityModel";
import { TASK019C_ENTITY_ASSET_IDS } from "../config/AssetManifest";
import type { CanonicalAnimationState } from "../types/Asset.types";

export type EntityShowcaseAssetId = (typeof TASK019C_ENTITY_ASSET_IDS)[number];

export type EntityShowcaseCameraPreset = "FRONT" | "BACK" | "LEFT" | "RIGHT";
export type EntityShowcaseLightingPreset = "DAYLIGHT" | "DUNGEON";
export type EntityBenchmarkScenarioId =
  | "3_NPC"
  | "10_FOREST_WOLVES"
  | "10_SKELETON_WARRIORS"
  | "5_ELITE_SKELETONS"
  | "1_BOSS"
  | "MIXED_ARENA";

export interface EntityShowcaseOption {
  readonly id: EntityShowcaseAssetId;
  readonly label: string;
  readonly role: "NPC" | "MONSTER" | "BOSS";
  readonly defaultCameraRadius: number;
  readonly defaultTargetY: number;
  readonly auraKind: "none" | "elite" | "boss";
}

export const ENTITY_SHOWCASE_OPTIONS: readonly EntityShowcaseOption[] = [
  { id: "npc_aeliana_guide", label: "Aeliana (Guide NPC)", role: "NPC", defaultCameraRadius: 3.1, defaultTargetY: 0.95, auraKind: "none" },
  { id: "npc_blacksmith", label: "Blacksmith (NPC)", role: "NPC", defaultCameraRadius: 3.2, defaultTargetY: 0.95, auraKind: "none" },
  { id: "npc_scholar", label: "Scholar (NPC)", role: "NPC", defaultCameraRadius: 3.2, defaultTargetY: 0.95, auraKind: "none" },
  { id: "monster_forest_wolf", label: "Forest Wolf (Monster)", role: "MONSTER", defaultCameraRadius: 3.0, defaultTargetY: 0.65, auraKind: "none" },
  { id: "monster_skeleton_warrior", label: "Skeleton Warrior (Monster)", role: "MONSTER", defaultCameraRadius: 3.2, defaultTargetY: 0.95, auraKind: "none" },
  { id: "monster_elite_skeleton", label: "Elite Skeleton (Elite)", role: "MONSTER", defaultCameraRadius: 3.6, defaultTargetY: 1.05, auraKind: "elite" },
  { id: "boss_ancient_ruin_guardian", label: "Ancient Ruin Guardian (Boss)", role: "BOSS", defaultCameraRadius: 5.4, defaultTargetY: 1.75, auraKind: "boss" },
];

export interface EntityShowcaseSnapshot {
  readonly status: "loading" | "ready" | "error";
  readonly errorMessage: string | null;
  readonly activeAssetId: EntityShowcaseAssetId;
  readonly activeLabel: string;
  readonly activeRole: "NPC" | "MONSTER" | "BOSS";
  readonly loadTimeMs: number;
  readonly polygonCount: number;
  readonly boneCount: number;
  readonly materialCount: number;
  readonly textureSummary: string;
  readonly license: string;
  readonly source: string;
  readonly availableClips: readonly string[];
  readonly activeClip: string;
  readonly wireframe: boolean;
  readonly showSkeleton: boolean;
  readonly showBoundingBox: boolean;
  readonly hitFlash: boolean;
  readonly bossPhase: 1 | 2 | 3;
  readonly cameraPreset: EntityShowcaseCameraPreset;
  readonly turntable: boolean;
  readonly lighting: EntityShowcaseLightingPreset;
  readonly fps: number;
  readonly drawCalls: number;
  readonly sceneMeshCount: number;
  readonly sceneMaterialCount: number;
  readonly sceneTextureCount: number;
  readonly sceneSkeletonCount: number;
  readonly sceneAnimationGroupCount: number;
  readonly benchmarkActive: EntityBenchmarkScenarioId | null;
  readonly benchmarkEntityCount: number;
}

export interface EntityBenchmarkMetrics {
  readonly scenario: EntityBenchmarkScenarioId;
  readonly entityCount: number;
  readonly loadTimeMs: number;
  readonly avgFps: number;
  readonly minFps: number;
  readonly drawCalls: number;
  readonly sceneMeshCount: number;
  readonly sceneMaterialCount: number;
  readonly sceneTextureCount: number;
  readonly sceneSkeletonCount: number;
  readonly sceneAnimationGroupCount: number;
  readonly jsHeapMB: number | null;
  readonly cleanupDelta: {
    readonly meshes: number;
    readonly materials: number;
    readonly textures: number;
    readonly skeletons: number;
    readonly animationGroups: number;
  };
}

declare global {
  interface Window {
    __entityShowcase?: EntityShowcaseScene;
  }
}

/**
 * Interactive Babylon.js Entity Showcase & Benchmark Harness for Task 019-C (`/#entity-showcase`).
 * Supports all 7 production CC0 GLBs (3 NPCs, 3 Monsters, 1 Boss), 360° camera, real animation selector,
 * Wireframe, Babylon SkeletonViewer, Bounding Box debug, Boss Phase 1/2/3, Hit Flash isolation test,
 * and automated 5-scenario performance benchmarks.
 */
export class EntityShowcaseScene {
  private readonly engine: Engine;
  private readonly scene: Scene;
  private readonly camera: ArcRotateCamera;
  private readonly hemiLight: HemisphericLight;
  private readonly dirLight: DirectionalLight;
  private readonly shadowGenerator: ShadowGenerator;
  private readonly assetLoader: AssetLoader;
  private readonly instrumentation: SceneInstrumentation;
  private readonly onSnapshot: (snap: EntityShowcaseSnapshot) => void;

  private activeAssetId: EntityShowcaseAssetId = "npc_aeliana_guide";
  private activeModel: GltfNpcModel | GltfEnemyModel | null = null;
  private activeRoot: TransformNode | null = null;
  private skeletonViewer: SkeletonViewer | null = null;

  private benchmarkModels: Array<GltfNpcModel | GltfEnemyModel> = [];
  private benchmarkRoots: TransformNode[] = [];
  private benchmarkActive: EntityBenchmarkScenarioId | null = null;
  private preBenchmarkBaseline: {
    meshes: number;
    materials: number;
    textures: number;
    skeletons: number;
    animationGroups: number;
  } | null = null;

  private status: "loading" | "ready" | "error" = "loading";
  private errorMessage: string | null = null;
  private loadTimeMs = 0;
  private polygonCount = 0;
  private boneCount = 0;
  private materialCount = 0;
  private availableClips: string[] = [];
  private activeClip = "IDLE";
  private wireframe = false;
  private showSkeleton = false;
  private showBoundingBox = false;
  private hitFlash = false;
  private bossPhase: 1 | 2 | 3 = 1;
  private cameraPreset: EntityShowcaseCameraPreset = "FRONT";
  private turntable = false;
  private lighting: EntityShowcaseLightingPreset = "DAYLIGHT";
  private loadGeneration = 0;
  private elapsedSeconds = 0;
  private lastHudEmit = 0;
  private disposed = false;

  private readonly handleResize = (): void => {
    if (!this.disposed) this.engine.resize();
  };

  constructor(canvas: HTMLCanvasElement, onSnapshot: (snap: EntityShowcaseSnapshot) => void) {
    this.onSnapshot = onSnapshot;
    this.engine = new Engine(canvas, true, { stencil: true, antialias: true });
    this.scene = new Scene(this.engine);
    this.scene.clearColor = new Color4(0.08, 0.12, 0.22, 1);

    this.camera = new ArcRotateCamera(
      "entityShowcaseCam",
      Math.PI * 0.5,
      Math.PI * 0.43,
      3.2,
      new Vector3(0, 0.95, 0),
      this.scene,
    );
    this.camera.attachControl(canvas, true);
    this.camera.lowerRadiusLimit = 1.4;
    this.camera.upperRadiusLimit = 22.0;
    this.camera.lowerBetaLimit = 0.2;
    this.camera.upperBetaLimit = Math.PI * 0.49;
    this.camera.wheelDeltaPercentage = 0.025;

    this.hemiLight = new HemisphericLight("entityHemi", new Vector3(0, 1, 0.25), this.scene);
    this.hemiLight.intensity = 1.05;
    this.hemiLight.groundColor = new Color3(0.18, 0.22, 0.3);

    this.dirLight = new DirectionalLight("entityDir", new Vector3(-0.55, -1.0, -0.65), this.scene);
    this.dirLight.position = new Vector3(6, 12, 8);
    this.dirLight.intensity = 1.35;

    this.shadowGenerator = new ShadowGenerator(1024, this.dirLight);
    this.shadowGenerator.usePercentageCloserFiltering = true;

    // Ground pedestal with subtle fantasy rune ring
    const floor = MeshBuilder.CreateDisc("showcaseFloor", { radius: 14, tessellation: 48 }, this.scene);
    floor.rotation.x = Math.PI / 2;
    floor.receiveShadows = true;
    const floorMat = new StandardMaterial("showcaseFloorMat", this.scene);
    floorMat.diffuseColor = new Color3(0.14, 0.18, 0.27);
    floorMat.specularColor = new Color3(0.08, 0.1, 0.14);
    floor.material = floorMat;

    const ring = MeshBuilder.CreateTorus("showcaseRing", { diameter: 3.4, thickness: 0.04, tessellation: 48 }, this.scene);
    ring.position.y = 0.02;
    const ringMat = new StandardMaterial("showcaseRingMat", this.scene);
    ringMat.disableLighting = true;
    ringMat.emissiveColor = new Color3(0.22, 0.72, 0.96);
    ringMat.alpha = 0.65;
    ring.material = ringMat;

    this.assetLoader = new AssetLoader(this.scene);
    this.instrumentation = new SceneInstrumentation(this.scene);
    this.instrumentation.captureFrameTime = true;

    this.engine.runRenderLoop(() => {
      if (this.disposed) return;
      const dt = Math.min(0.05, this.engine.getDeltaTime() / 1000);
      this.elapsedSeconds += dt;

      if (this.turntable) {
        this.camera.alpha += dt * 0.65;
      }

      if (this.activeModel) {
        if (this.activeModel instanceof GltfNpcModel) {
          this.activeModel.animationManager.update(dt);
        } else {
          this.activeModel.animationManager.update(dt);
        }
      }
      for (const bm of this.benchmarkModels) {
        bm.animationManager.update(dt);
      }

      this.scene.render();

      if (this.elapsedSeconds - this.lastHudEmit >= 0.25) {
        this.lastHudEmit = this.elapsedSeconds;
        this.emitSnapshot();
      }
    });

    window.addEventListener("resize", this.handleResize);
    window.__entityShowcase = this;

    void this.selectEntity("npc_aeliana_guide");
  }

  public async selectEntity(assetId: EntityShowcaseAssetId): Promise<void> {
    if (this.disposed) return;
    this.clearBenchmarkEntities();
    this.clearActiveModel();

    const opt = ENTITY_SHOWCASE_OPTIONS.find((o) => o.id === assetId) ?? ENTITY_SHOWCASE_OPTIONS[0]!;
    this.activeAssetId = opt.id;
    this.status = "loading";
    this.errorMessage = null;
    this.hitFlash = false;
    this.bossPhase = 1;
    const gen = ++this.loadGeneration;
    this.emitSnapshot();

    const t0 = performance.now();
    try {
      const root = new TransformNode(`showcaseRoot_${opt.id}`, this.scene);
      let model: GltfNpcModel | GltfEnemyModel;
      if (opt.role === "NPC") {
        model = await GltfNpcModel.create(this.assetLoader, { assetId: opt.id }, root);
      } else {
        model = await GltfEnemyModel.create(
          this.assetLoader,
          { assetId: opt.id, auraKind: opt.auraKind },
          root,
        );
      }

      if (this.disposed || gen !== this.loadGeneration) {
        model.dispose();
        root.dispose();
        return;
      }

      this.loadTimeMs = Math.round(performance.now() - t0);
      this.activeRoot = root;
      this.activeModel = model;

      for (const m of model.getShadowCasterMeshes()) {
        this.shadowGenerator.addShadowCaster(m);
      }

      // Measure actual live geometry & clips from Babylon
      let tris = 0;
      const mats = new Set<unknown>();
      for (const m of model.handle.meshes) {
        tris += Math.floor(m.getTotalIndices() / 3);
        if (m.material) mats.add(m.material);
      }
      this.polygonCount = tris;
      this.materialCount = mats.size;
      this.boneCount = model.handle.skeletons[0]?.bones.length ?? 0;
      this.availableClips = [...model.animationManager.getAvailableClipNames()];
      this.activeClip = this.availableClips[0] ?? "IDLE";
      model.animationManager.playState("IDLE", 1.0, 0);

      // Frame camera cleanly
      this.camera.target = new Vector3(0, opt.defaultTargetY, 0);
      this.camera.radius = opt.defaultCameraRadius;
      this.setCameraPreset(this.cameraPreset);

      this.applyDebugVisuals();
      this.status = "ready";
      this.emitSnapshot();
    } catch (err) {
      if (this.disposed || gen !== this.loadGeneration) return;
      this.status = "error";
      this.errorMessage = err instanceof Error ? err.message : String(err);
      this.emitSnapshot();
    }
  }

  public playClip(clipName: string): void {
    if (!this.activeModel) return;
    this.activeClip = clipName;
    const state = (clipName === "DEATH" ? "DEAD" : clipName) as CanonicalAnimationState;
    this.activeModel.animationManager.playState(state, 1.0, 0.14);
    this.emitSnapshot();
  }

  public setCameraPreset(preset: EntityShowcaseCameraPreset): void {
    this.cameraPreset = preset;
    this.turntable = false;
    switch (preset) {
      case "FRONT":
        this.camera.alpha = Math.PI * 0.5;
        break;
      case "BACK":
        this.camera.alpha = -Math.PI * 0.5;
        break;
      case "LEFT":
        this.camera.alpha = Math.PI;
        break;
      case "RIGHT":
        this.camera.alpha = 0;
        break;
    }
    this.emitSnapshot();
  }

  public setTurntable(enabled: boolean): void {
    this.turntable = enabled;
    this.emitSnapshot();
  }

  public setLighting(preset: EntityShowcaseLightingPreset): void {
    this.lighting = preset;
    if (preset === "DAYLIGHT") {
      this.scene.clearColor = new Color4(0.1, 0.16, 0.28, 1);
      this.hemiLight.intensity = 1.08;
      this.dirLight.intensity = 1.35;
      this.dirLight.diffuse = new Color3(1, 0.97, 0.92);
    } else {
      this.scene.clearColor = new Color4(0.04, 0.04, 0.09, 1);
      this.hemiLight.intensity = 0.62;
      this.dirLight.intensity = 0.95;
      this.dirLight.diffuse = new Color3(0.68, 0.78, 1.0);
    }
    this.emitSnapshot();
  }

  public setWireframe(enabled: boolean): void {
    this.wireframe = enabled;
    this.applyDebugVisuals();
    this.emitSnapshot();
  }

  public setShowSkeleton(enabled: boolean): void {
    this.showSkeleton = enabled;
    this.applyDebugVisuals();
    this.emitSnapshot();
  }

  public setShowBoundingBox(enabled: boolean): void {
    this.showBoundingBox = enabled;
    this.applyDebugVisuals();
    this.emitSnapshot();
  }

  public setHitFlash(enabled: boolean): void {
    this.hitFlash = enabled;
    if (this.activeModel instanceof GltfEnemyModel) {
      this.activeModel.setHitFlash(enabled);
    }
    this.emitSnapshot();
  }

  public setBossPhase(phase: 1 | 2 | 3): void {
    this.bossPhase = phase;
    if (this.activeModel instanceof GltfEnemyModel) {
      this.activeModel.setPhaseTint(phase);
    }
    this.emitSnapshot();
  }

  /**
   * Regression test verifying that `GltfEnemyModel.setHitFlash(true)` NEVER mutates shared ModelCache materials.
   */
  public async runSharedMaterialHitFlashTest(): Promise<{
    readonly passed: boolean;
    readonly wolf1Overlay: boolean;
    readonly wolf2Overlay: boolean;
    readonly sharedMatUntouched: boolean;
  }> {
    this.clearBenchmarkEntities();
    const r1 = new TransformNode("testWolf1", this.scene);
    r1.position.x = -1.5;
    const r2 = new TransformNode("testWolf2", this.scene);
    r2.position.x = 1.5;

    const w1 = await GltfEnemyModel.create(this.assetLoader, { assetId: "monster_forest_wolf" }, r1);
    const w2 = await GltfEnemyModel.create(this.assetLoader, { assetId: "monster_forest_wolf" }, r2);
    const matBefore = w1.handle.meshes[0]?.material ? JSON.stringify((w1.handle.meshes[0].material as { emissiveColor?: unknown }).emissiveColor ?? null) : null;

    w1.setHitFlash(true);
    const wolf1Overlay = w1.handle.meshes.some((m) => m.renderOverlay);
    const wolf2Overlay = w2.handle.meshes.some((m) => m.renderOverlay);
    const matAfter = w1.handle.meshes[0]?.material ? JSON.stringify((w1.handle.meshes[0].material as { emissiveColor?: unknown }).emissiveColor ?? null) : null;
    const sharedMatUntouched = matBefore === matAfter;

    w1.setHitFlash(false);
    w1.dispose();
    w2.dispose();
    r1.dispose();
    r2.dispose();

    return {
      passed: wolf1Overlay && !wolf2Overlay && sharedMatUntouched,
      wolf1Overlay,
      wolf2Overlay,
      sharedMatUntouched,
    };
  }

  /**
   * Pre-warms all 7 entity GLB AssetContainers into ModelCache before running benchmarks,
   * so scenario cleanupDelta measures pure per-instance lifecycle without conflating cold container loads.
   */
  public async prewarmAllEntities(): Promise<{
    readonly count: number;
    readonly totalLoadMs: number;
    readonly containersLoaded: number;
    readonly baseline: { meshes: number; materials: number; textures: number; skeletons: number; animationGroups: number };
  }> {
    this.clearBenchmarkEntities();
    this.clearActiveModel();
    this.assetLoader.cache.releaseContainer("npc_aeliana_guide", true);
    await new Promise((r) => setTimeout(r, 40));
    this.preBenchmarkBaseline = {
      meshes: this.scene.meshes.length,
      materials: this.scene.materials.length,
      textures: this.scene.textures.length,
      skeletons: this.scene.skeletons.length,
      animationGroups: this.scene.animationGroups.length,
    };
    const ids = ENTITY_SHOWCASE_OPTIONS.map((o) => o.id);
    const t0 = performance.now();
    await this.assetLoader.preloadMany(ids);
    // Instantiate & dispose 1 transient instance per asset so container shared materials
    // are registered into scene.materials BEFORE benchmark baseline, while releaseAll checks preBenchmarkBaseline.
    for (const opt of ENTITY_SHOWCASE_OPTIONS) {
      const warmupRoot = new TransformNode(`warmup_${opt.id}`, this.scene);
      const model =
        opt.role === "NPC"
          ? await GltfNpcModel.create(this.assetLoader, { assetId: opt.id }, warmupRoot)
          : await GltfEnemyModel.create(this.assetLoader, { assetId: opt.id, auraKind: opt.auraKind }, warmupRoot);
      model.dispose();
      warmupRoot.dispose();
    }
    const totalLoadMs = Math.round(performance.now() - t0);
    return {
      count: ids.length,
      totalLoadMs,
      containersLoaded: this.assetLoader.getDiagnostics().cachedContainers,
      baseline: this.preBenchmarkBaseline,
    };
  }

  /**
   * Releases all cached entity AssetContainers and checks scene resource counts against preBenchmarkBaseline.
   */
  public releaseAllCachedContainers(): {
    readonly releasedCount: number;
    readonly remainingContainers: number;
    readonly disposedContainers: number;
    readonly releaseDelta: { meshes: number; materials: number; textures: number; skeletons: number; animationGroups: number };
  } {
    this.clearBenchmarkEntities();
    this.clearActiveModel();
    let releasedCount = 0;
    for (const o of ENTITY_SHOWCASE_OPTIONS) {
      if (this.assetLoader.releaseAsset(o.id, false)) {
        releasedCount += 1;
      }
    }
    const base = this.preBenchmarkBaseline ?? {
      meshes: 2,
      materials: 2,
      textures: 0,
      skeletons: 0,
      animationGroups: 0,
    };
    const diag = this.assetLoader.getDiagnostics();
    return {
      releasedCount,
      remainingContainers: diag.cachedContainers,
      disposedContainers: diag.disposedContainers,
      releaseDelta: {
        meshes: this.scene.meshes.length - base.meshes,
        materials: this.scene.materials.length - base.materials,
        textures: this.scene.textures.length - base.textures,
        skeletons: this.scene.skeletons.length - base.skeletons,
        animationGroups: this.scene.animationGroups.length - base.animationGroups,
      },
    };
  }

  /**
   * Runs one of the 6 official Task 019-C benchmark scenarios, samples real FPS/drawCalls/counts,
   * then cleans up and reports exact post-cleanup leak deltas.
   */
  public async runBenchmarkScenario(
    scenario: EntityBenchmarkScenarioId,
    sampleDurationMs = 3000,
  ): Promise<EntityBenchmarkMetrics> {
    this.clearActiveModel();
    this.clearBenchmarkEntities();
    this.benchmarkActive = scenario;

    // Warmup/clean baseline counts before spawning
    const baseline = {
      meshes: this.scene.meshes.length,
      materials: this.scene.materials.length,
      textures: this.scene.textures.length,
      skeletons: this.scene.skeletons.length,
      animationGroups: this.scene.animationGroups.length,
    };

    type SpawnSpec = { assetId: EntityShowcaseAssetId; role: "NPC" | "MONSTER" | "BOSS"; x: number; z: number; aura: "none" | "elite" | "boss" };
    const specs: SpawnSpec[] = [];
    if (scenario === "3_NPC") {
      specs.push(
        { assetId: "npc_aeliana_guide", role: "NPC", x: -2.6, z: 0, aura: "none" },
        { assetId: "npc_blacksmith", role: "NPC", x: 0, z: 0, aura: "none" },
        { assetId: "npc_scholar", role: "NPC", x: 2.6, z: 0, aura: "none" },
      );
      this.camera.target = new Vector3(0, 1.0, 0);
      this.camera.radius = 6.2;
      this.camera.alpha = Math.PI * 0.5;
    } else if (scenario === "10_FOREST_WOLVES") {
      for (let i = 0; i < 10; i++) {
        const col = (i % 5) - 2;
        const row = Math.floor(i / 5) - 0.5;
        specs.push({ assetId: "monster_forest_wolf", role: "MONSTER", x: col * 2.1, z: row * 2.4, aura: "none" });
      }
      this.camera.target = new Vector3(0, 0.7, 0);
      this.camera.radius = 10.5;
      this.camera.alpha = Math.PI * 0.5;
    } else if (scenario === "10_SKELETON_WARRIORS") {
      for (let i = 0; i < 10; i++) {
        const col = (i % 5) - 2;
        const row = Math.floor(i / 5) - 0.5;
        specs.push({ assetId: "monster_skeleton_warrior", role: "MONSTER", x: col * 2.1, z: row * 2.4, aura: "none" });
      }
      this.camera.target = new Vector3(0, 1.0, 0);
      this.camera.radius = 11.0;
      this.camera.alpha = Math.PI * 0.5;
    } else if (scenario === "5_ELITE_SKELETONS") {
      for (let i = 0; i < 5; i++) {
        const x = (i - 2) * 2.4;
        specs.push({ assetId: "monster_elite_skeleton", role: "MONSTER", x, z: 0, aura: "elite" });
      }
      this.camera.target = new Vector3(0, 1.05, 0);
      this.camera.radius = 9.5;
      this.camera.alpha = Math.PI * 0.5;
    } else if (scenario === "1_BOSS") {
      specs.push({ assetId: "boss_ancient_ruin_guardian", role: "BOSS", x: 0, z: 0, aura: "boss" });
      this.camera.target = new Vector3(0, 1.8, 0);
      this.camera.radius = 5.6;
      this.camera.alpha = Math.PI * 0.5;
    } else {
      // MIXED_ARENA: 3 NPC + 10 Monsters (4 Wolves + 4 Skeleton Warriors + 2 Elite Skeletons) + 1 Boss
      specs.push(
        { assetId: "npc_aeliana_guide", role: "NPC", x: -4.2, z: -3.2, aura: "none" },
        { assetId: "npc_blacksmith", role: "NPC", x: 0, z: -3.2, aura: "none" },
        { assetId: "npc_scholar", role: "NPC", x: 4.2, z: -3.2, aura: "none" },
      );
      for (let i = 0; i < 4; i++) {
        specs.push({ assetId: "monster_forest_wolf", role: "MONSTER", x: -4.5 + i * 3.0, z: 0.4, aura: "none" });
      }
      for (let i = 0; i < 4; i++) {
        specs.push({ assetId: "monster_skeleton_warrior", role: "MONSTER", x: -4.5 + i * 3.0, z: 3.0, aura: "none" });
      }
      specs.push(
        { assetId: "monster_elite_skeleton", role: "MONSTER", x: -2.4, z: 5.5, aura: "elite" },
        { assetId: "monster_elite_skeleton", role: "MONSTER", x: 2.4, z: 5.5, aura: "elite" },
        { assetId: "boss_ancient_ruin_guardian", role: "BOSS", x: 0, z: 7.4, aura: "boss" },
      );
      this.camera.target = new Vector3(0, 1.2, 1.8);
      this.camera.radius = 15.0;
      this.camera.alpha = Math.PI * 0.5;
    }

    const t0 = performance.now();
    for (let i = 0; i < specs.length; i++) {
      const sp = specs[i]!;
      const root = new TransformNode(`benchRoot_${scenario}_${i}`, this.scene);
      root.position.set(sp.x, 0, sp.z);
      const model =
        sp.role === "NPC"
          ? await GltfNpcModel.create(this.assetLoader, { assetId: sp.assetId }, root)
          : await GltfEnemyModel.create(this.assetLoader, { assetId: sp.assetId, auraKind: sp.aura }, root);
      model.animationManager.playState(sp.role === "NPC" ? "IDLE" : "RUN", 1.0, 0);
      if (i < 4 || sp.role === "BOSS") {
        for (const m of model.getShadowCasterMeshes()) {
          this.shadowGenerator.addShadowCaster(m);
        }
      }
      this.benchmarkRoots.push(root);
      this.benchmarkModels.push(model);
    }
    const loadTimeMs = Math.round(performance.now() - t0);
    this.emitSnapshot();

    // Sample real FPS & draw calls over sampleDurationMs
    const fpsSamples: number[] = [];
    const drawCallSamples: number[] = [];
    const endAt = performance.now() + sampleDurationMs;
    while (performance.now() < endAt && !this.disposed) {
      await new Promise((r) => setTimeout(r, 120));
      const f = this.engine.getFps();
      if (Number.isFinite(f) && f > 0) fpsSamples.push(f);
      drawCallSamples.push(this.instrumentation.drawCallsCounter.current);
    }

    const activeSnapshot = {
      sceneMeshCount: this.scene.meshes.length,
      sceneMaterialCount: this.scene.materials.length,
      sceneTextureCount: this.scene.textures.length,
      sceneSkeletonCount: this.scene.skeletons.length,
      sceneAnimationGroupCount: this.scene.animationGroups.length,
      jsHeapMB:
        typeof performance !== "undefined" && "memory" in performance
          ? +(((performance as unknown as { memory: { usedJSHeapSize: number } }).memory.usedJSHeapSize) / (1024 * 1024)).toFixed(2)
          : null,
    };

    // Clean up benchmark entities and measure exact post-cleanup delta (containers remain cached cleanly)
    this.clearBenchmarkEntities();
    // Wait 1 frame for scene cleanup
    await new Promise((r) => setTimeout(r, 80));

    const cleanupDelta = {
      meshes: this.scene.meshes.length - baseline.meshes,
      materials: this.scene.materials.length - baseline.materials,
      textures: this.scene.textures.length - baseline.textures,
      skeletons: this.scene.skeletons.length - baseline.skeletons,
      animationGroups: this.scene.animationGroups.length - baseline.animationGroups,
    };

    const avgFps =
      fpsSamples.length > 0
        ? +(fpsSamples.reduce((a, b) => a + b, 0) / fpsSamples.length).toFixed(1)
        : 0;
    const minFps = fpsSamples.length > 0 ? +Math.min(...fpsSamples).toFixed(1) : 0;
    const drawCalls =
      drawCallSamples.length > 0
        ? Math.round(drawCallSamples.reduce((a, b) => a + b, 0) / drawCallSamples.length)
        : 0;

    return {
      scenario,
      entityCount: specs.length,
      loadTimeMs,
      avgFps,
      minFps,
      drawCalls,
      ...activeSnapshot,
      cleanupDelta,
    };
  }

  public clearBenchmarkEntities(): void {
    for (const m of this.benchmarkModels) {
      for (const mesh of m.getShadowCasterMeshes()) {
        this.shadowGenerator.removeShadowCaster(mesh);
      }
      m.dispose();
    }
    this.benchmarkModels = [];
    for (const r of this.benchmarkRoots) {
      if (!r.isDisposed()) r.dispose();
    }
    this.benchmarkRoots = [];
    this.benchmarkActive = null;
  }

  private clearActiveModel(): void {
    this.disposeSkeletonViewer();
    if (this.activeModel) {
      for (const m of this.activeModel.getShadowCasterMeshes()) {
        this.shadowGenerator.removeShadowCaster(m);
      }
      // Restore wireframe on shared material before disposal
      for (const m of this.activeModel.handle.meshes) {
        if (m.material) m.material.wireframe = false;
        m.showBoundingBox = false;
      }
      this.activeModel.dispose();
      this.activeModel = null;
    }
    if (this.activeRoot) {
      if (!this.activeRoot.isDisposed()) this.activeRoot.dispose();
      this.activeRoot = null;
    }
  }

  private disposeSkeletonViewer(): void {
    if (this.skeletonViewer) {
      this.skeletonViewer.dispose();
      this.skeletonViewer = null;
    }
  }

  private applyDebugVisuals(): void {
    this.disposeSkeletonViewer();
    if (!this.activeModel) return;

    for (const m of this.activeModel.handle.meshes) {
      if (m.material) {
        m.material.wireframe = this.wireframe;
      }
      m.showBoundingBox = this.showBoundingBox;
    }

    if (this.showSkeleton) {
      const skel = this.activeModel.handle.skeletons[0];
      const skinnedMesh =
        this.activeModel.handle.meshes.find((m) => m.skeleton === skel) ??
        this.activeModel.handle.meshes[0];
      if (skel && skinnedMesh) {
        this.skeletonViewer = new SkeletonViewer(skel, skinnedMesh, this.scene, false, 3, {
          pauseAnimations: false,
          returnToRest: false,
          displayMode: SkeletonViewer.DISPLAY_LINES,
        });
        this.skeletonViewer.isEnabled = true;
      }
    }
  }

  public getWebGLRendererInfo(): {
    readonly unmaskedVendor: string;
    readonly unmaskedRenderer: string;
    readonly glVersion: string;
  } {
    const gl = this.engine._gl as WebGLRenderingContext | WebGL2RenderingContext | undefined;
    if (!gl) {
      return { unmaskedVendor: "unknown", unmaskedRenderer: "unknown", glVersion: "unknown" };
    }
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    return {
      unmaskedVendor: ext ? String(gl.getParameter(ext.UNMASKED_VENDOR_WEBGL)) : String(gl.getParameter(gl.VENDOR)),
      unmaskedRenderer: ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : String(gl.getParameter(gl.RENDERER)),
      glVersion: String(gl.getParameter(gl.VERSION)),
    };
  }

  public getSnapshot(): EntityShowcaseSnapshot {
    const opt =
      ENTITY_SHOWCASE_OPTIONS.find((o) => o.id === this.activeAssetId) ??
      ENTITY_SHOWCASE_OPTIONS[0]!;
    const entry = this.assetLoader.registry.get(this.activeAssetId);
    return {
      status: this.status,
      errorMessage: this.errorMessage,
      activeAssetId: this.activeAssetId,
      activeLabel: opt.label,
      activeRole: opt.role,
      loadTimeMs: this.loadTimeMs,
      polygonCount: this.polygonCount || entry?.polygonCount || 0,
      boneCount: this.boneCount,
      materialCount: this.materialCount,
      textureSummary: entry?.textureSummary ?? "",
      license: entry?.license ?? "CC0-1.0",
      source: entry?.source ?? "",
      availableClips: this.availableClips,
      activeClip: this.activeClip,
      wireframe: this.wireframe,
      showSkeleton: this.showSkeleton,
      showBoundingBox: this.showBoundingBox,
      hitFlash: this.hitFlash,
      bossPhase: this.bossPhase,
      cameraPreset: this.cameraPreset,
      turntable: this.turntable,
      lighting: this.lighting,
      fps: Math.round(this.engine.getFps()),
      drawCalls: this.instrumentation.drawCallsCounter.current,
      sceneMeshCount: this.scene.meshes.length,
      sceneMaterialCount: this.scene.materials.length,
      sceneTextureCount: this.scene.textures.length,
      sceneSkeletonCount: this.scene.skeletons.length,
      sceneAnimationGroupCount: this.scene.animationGroups.length,
      benchmarkActive: this.benchmarkActive,
      benchmarkEntityCount: this.benchmarkModels.length,
    };
  }

  private emitSnapshot(): void {
    if (!this.disposed) {
      this.onSnapshot(this.getSnapshot());
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    window.removeEventListener("resize", this.handleResize);
    if (window.__entityShowcase === this) {
      delete window.__entityShowcase;
    }
    this.clearBenchmarkEntities();
    this.clearActiveModel();
    this.instrumentation.dispose();
    this.assetLoader.dispose();
    this.shadowGenerator.dispose();
    this.scene.dispose();
    this.engine.dispose();
  }
}
