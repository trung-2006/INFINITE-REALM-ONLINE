import {
  ArcRotateCamera,
  Color3,
  Color4,
  DirectionalLight,
  Engine,
  HemisphericLight,
  MeshBuilder,
  PBRMaterial,
  PBRMetallicRoughnessMaterial,
  PointLight,
  Scene,
  ShadowGenerator,
  TransformNode,
  Vector3,
} from "@babylonjs/core";
import { DEFAULT_CHARACTER_CONFIG } from "../../character/CharacterConfig";
import { PlayerCharacter } from "../../character/PlayerCharacter";
import { EQUIPMENT_CONFIGS } from "../../equipment/config/EquipmentConfig";
import { EquipmentVisualManager } from "../../equipment/EquipmentVisualManager";
import type { EquipmentDefinition, EquipmentSlotType } from "../../equipment/types/Equipment.types";
import { AssetLoader } from "../AssetLoader";
import { GltfCharacterModel } from "../adapters/GltfCharacterModel";
import { AssetRegistry } from "../AssetRegistry";
import {
  DEFAULT_WEAPON_ASSET_ID,
  MAIN_PLAYER_CHARACTER_ASSET_ID,
} from "../config/AssetManifest";
import type { AssetPipelineDiagnostics, CanonicalAnimationState } from "../types/Asset.types";

export type ShowcaseCameraPreset = "FRONT" | "BACK" | "SIDE_LEFT" | "SIDE_RIGHT" | "CLOSEUP";
export type ShowcaseLightingPreset = "DAYLIGHT" | "DUNGEON";

export const PLAYER_SHOWCASE_ANIMATIONS: readonly CanonicalAnimationState[] = [
  "IDLE",
  "WALK",
  "RUN",
  "JUMP",
  "FALL",
  "LAND",
  "ATTACK",
  "ATTACK_2",
  "SKILL",
  "HURT",
  "DEAD",
];

const ALL_SLOTS: readonly EquipmentSlotType[] = [
  "WEAPON",
  "HELMET",
  "CHEST",
  "GLOVES",
  "BOOTS",
  "ACCESSORY",
];

const STARTER_DEF_BY_SLOT = new Map<EquipmentSlotType, EquipmentDefinition>(
  EQUIPMENT_CONFIGS.map((d) => [d.slot, d]),
);

export interface PreflightBugfixResults {
  readonly fallbackTrackedAndDisposed: boolean;
  readonly fallbackDetail: string;
  readonly damageReactionIsolated: boolean;
  readonly damageDetail: string;
  readonly equipmentAtomicAndRaceSafe: boolean;
  readonly equipmentDetail: string;
  readonly allPassed: boolean;
}

export interface PlayerLoadUnloadBenchmark {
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
  readonly beforeAnimGroups: number;
  readonly afterAnimGroups: number;
  readonly jsHeapBeforeMb: number | null;
  readonly jsHeapAfterMb: number | null;
  readonly zeroLeakVerified: boolean;
}

export interface PlayerShowcaseSnapshot {
  readonly status: "loading" | "ready" | "error";
  readonly errorMessage: string | null;
  readonly loadTimeMs: number;
  readonly fps: number;
  readonly cameraPreset: ShowcaseCameraPreset;
  readonly lightingPreset: ShowcaseLightingPreset;
  readonly turntableActive: boolean;
  readonly activeAnimation: CanonicalAnimationState;
  readonly availableClips: readonly string[];
  readonly mappedBones: number;
  readonly boneAttachedSockets: number;
  readonly skeletonProfile: string;
  readonly equippedSlots: readonly EquipmentSlotType[];
  readonly damageReactionActive: boolean;
  readonly isCrossfading: boolean;
  readonly diagnostics: AssetPipelineDiagnostics;
  readonly preflightResults: PreflightBugfixResults | null;
  readonly loadUnloadBenchmark: PlayerLoadUnloadBenchmark | null;
}

/**
 * Dedicated Player Character Visual Quality Gate Showcase (Task 019-B Section X).
 * Displays the real `anime_swordsman_player.glb` with Front/Back/Side/CloseUp/360° Turntable views,
 * all 11 skeletal animations with smooth crossfade, all 6 equipment slots, Daylight & Dungeon PBR lighting,
 * Pre-Flight Bugfix Regression Tests, and a 20x Load/Unload Zero-Leak Benchmark.
 */
export class PlayerCharacterShowcaseScene {
  private readonly engine: Engine;
  private readonly scene: Scene;
  private readonly camera: ArcRotateCamera;
  private readonly loader: AssetLoader;
  private readonly hemiLight: HemisphericLight;
  private readonly keyLight: DirectionalLight;
  private readonly rimLight: DirectionalLight;
  private readonly torchLight: PointLight;
  private readonly shadowGenerator: ShadowGenerator;
  private readonly daisMat: PBRMetallicRoughnessMaterial;
  private readonly floorMat: PBRMetallicRoughnessMaterial;

  private character: PlayerCharacter | null = null;
  private gltfModel: GltfCharacterModel | null = null;
  private equipmentVisuals: EquipmentVisualManager | null = null;

  private status: "loading" | "ready" | "error" = "loading";
  private errorMessage: string | null = null;
  private loadTimeMs = 0;
  private cameraPreset: ShowcaseCameraPreset = "FRONT";
  private lightingPreset: ShowcaseLightingPreset = "DAYLIGHT";
  private turntableActive = false;
  private activeAnimation: CanonicalAnimationState = "IDLE";
  private preflightResults: PreflightBugfixResults | null = null;
  private loadUnloadBenchmark: PlayerLoadUnloadBenchmark | null = null;
  private onChange?: (snap: PlayerShowcaseSnapshot) => void;
  private disposed = false;

  private readonly handleResize = (): void => {
    if (!this.disposed) this.engine.resize();
  };

  constructor(canvas: HTMLCanvasElement, onChange?: (snap: PlayerShowcaseSnapshot) => void) {
    this.onChange = onChange;
    this.engine = new Engine(canvas, true, {
      preserveDrawingBuffer: true,
      antialias: true,
      stencil: true,
    });
    this.scene = new Scene(this.engine);
    this.scene.clearColor = new Color4(0.11, 0.16, 0.28, 1);

    // Character faces +Z (rotationYOffset = PI), so alpha = +PI/2 looks straight at the anime face!
    this.camera = new ArcRotateCamera(
      "playerShowcaseCam",
      Math.PI / 2,
      1.36,
      3.55,
      new Vector3(0, 1.02, 0),
      this.scene,
    );
    this.camera.attachControl(canvas, true);
    this.camera.minZ = 0.08;
    this.camera.lowerRadiusLimit = 1.1;
    this.camera.upperRadiusLimit = 8.0;
    this.camera.upperBetaLimit = Math.PI / 2 - 0.04;
    this.camera.wheelDeltaPercentage = 0.025;

    // 3-Point Studio + Dungeon Torch PBR Lighting
    this.hemiLight = new HemisphericLight("pcHemi", new Vector3(0, 1, 0.2), this.scene);
    this.hemiLight.intensity = 0.95;
    this.hemiLight.diffuse = new Color3(0.95, 0.97, 1.0);
    this.hemiLight.groundColor = new Color3(0.24, 0.3, 0.44);

    this.keyLight = new DirectionalLight("pcKey", new Vector3(-0.45, -0.78, -0.45), this.scene);
    this.keyLight.position = new Vector3(3.5, 6.2, 4.0);
    this.keyLight.intensity = 1.65;
    this.keyLight.diffuse = new Color3(1.0, 0.97, 0.92);

    this.rimLight = new DirectionalLight("pcRim", new Vector3(0.5, -0.35, 0.8), this.scene);
    this.rimLight.intensity = 0.72;
    this.rimLight.diffuse = new Color3(0.42, 0.78, 1.0);

    this.torchLight = new PointLight("pcDungeonTorch", new Vector3(-1.8, 2.0, 1.6), this.scene);
    this.torchLight.diffuse = new Color3(1.0, 0.58, 0.24);
    this.torchLight.intensity = 0;

    this.shadowGenerator = new ShadowGenerator(2048, this.keyLight);
    this.shadowGenerator.useBlurExponentialShadowMap = true;
    this.shadowGenerator.blurKernel = 16;

    this.loader = new AssetLoader(this.scene, new AssetRegistry());

    // Aethelgard Stone Dais & Ground
    this.floorMat = new PBRMetallicRoughnessMaterial("pcFloorPbr", this.scene);
    this.floorMat.baseColor = new Color3(0.16, 0.21, 0.3);
    this.floorMat.metallic = 0.12;
    this.floorMat.roughness = 0.72;

    const floor = MeshBuilder.CreateDisc("pcStudioFloor", { radius: 14, tessellation: 48 }, this.scene);
    floor.rotation.x = Math.PI / 2;
    floor.material = this.floorMat;
    floor.receiveShadows = true;

    this.daisMat = new PBRMetallicRoughnessMaterial("pcDaisPbr", this.scene);
    this.daisMat.baseColor = new Color3(0.24, 0.3, 0.42);
    this.daisMat.metallic = 0.25;
    this.daisMat.roughness = 0.45;

    const dais = MeshBuilder.CreateCylinder(
      "pcStoneDais",
      { diameter: 2.35, height: 0.14, tessellation: 36 },
      this.scene,
    );
    dais.position.y = -0.07;
    dais.material = this.daisMat;
    dais.receiveShadows = true;

    const aetherRingMat = new PBRMetallicRoughnessMaterial("pcRingMat", this.scene);
    aetherRingMat.baseColor = new Color3(0.22, 0.74, 0.98);
    aetherRingMat.emissiveColor = new Color3(0.18, 0.62, 0.98);
    aetherRingMat.metallic = 0.6;
    aetherRingMat.roughness = 0.2;

    const aetherRing = MeshBuilder.CreateTorus(
      "pcAetherRing",
      { diameter: 2.32, thickness: 0.035, tessellation: 48 },
      this.scene,
    );
    aetherRing.position.y = 0.005;
    aetherRing.material = aetherRingMat;

    window.addEventListener("resize", this.handleResize);

    if (typeof window !== "undefined") {
      (window as unknown as Record<string, unknown>).__IRO_PLAYER_SHOWCASE__ = this;
    }

    let uiTimer = 0;
    this.engine.runRenderLoop(() => {
      if (this.disposed) return;
      const dt = Math.min(0.05, Math.max(0.001, this.engine.getDeltaTime() / 1000));
      this.gltfModel?.updateAnimation(dt);
      if (this.turntableActive && this.status === "ready") {
        this.camera.alpha += dt * 0.95;
      }
      this.scene.render();
      uiTimer += dt;
      if (uiTimer >= 0.2) {
        uiTimer = 0;
        this.emit();
      }
    });

    void this.loadMainCharacter();
  }

  private async loadMainCharacter(): Promise<void> {
    try {
      const t0 = performance.now();
      await this.loader.preloadMany([MAIN_PLAYER_CHARACTER_ASSET_ID, DEFAULT_WEAPON_ASSET_ID]);
      if (this.disposed) return;

      const gltf = await GltfCharacterModel.create(this.loader, MAIN_PLAYER_CHARACTER_ASSET_ID);
      if (this.disposed) {
        gltf.dispose();
        return;
      }
      this.loadTimeMs = Number((performance.now() - t0).toFixed(1));

      this.character = new PlayerCharacter(
        this.scene,
        {
          ...DEFAULT_CHARACTER_CONFIG,
          spawnPosition: { x: 0, y: 0, z: 0 },
        },
        this.shadowGenerator,
      );
      this.character.attachModel(gltf);
      this.gltfModel = gltf;

      this.equipmentVisuals = new EquipmentVisualManager(
        this.scene,
        this.character,
        this.shadowGenerator,
        this.loader,
      );

      // Start in Heroic IDLE holding the Aether Broadsword
      this.playAnimation("IDLE");
      this.setSlotEquipped("WEAPON", true);

      this.status = "ready";
      this.emit();
    } catch (err) {
      if (this.disposed) return;
      this.status = "error";
      this.errorMessage = err instanceof Error ? err.message : String(err);
      this.emit();
    }
  }

  public setCameraPreset(preset: ShowcaseCameraPreset): void {
    this.cameraPreset = preset;
    this.turntableActive = false;
    // IMPORTANT: Always setTarget FIRST in Babylon.js ArcRotateCamera so alpha/beta/radius are NOT overwritten!
    if (preset === "FRONT") {
      this.camera.setTarget(new Vector3(0, 1.0, 0));
      this.camera.alpha = Math.PI / 2;
      this.camera.beta = 1.38;
      this.camera.radius = 2.85;
    } else if (preset === "BACK") {
      this.camera.setTarget(new Vector3(0, 1.02, 0));
      this.camera.alpha = -Math.PI / 2;
      this.camera.beta = 1.36;
      this.camera.radius = 2.85;
    } else if (preset === "SIDE_LEFT") {
      this.camera.setTarget(new Vector3(0, 1.0, 0));
      this.camera.alpha = Math.PI;
      this.camera.beta = 1.38;
      this.camera.radius = 2.95;
    } else if (preset === "SIDE_RIGHT") {
      this.camera.setTarget(new Vector3(0, 1.0, 0));
      this.camera.alpha = 0;
      this.camera.beta = 1.38;
      this.camera.radius = 2.95;
    } else if (preset === "CLOSEUP") {
      this.camera.setTarget(new Vector3(0, 1.54, 0));
      this.camera.alpha = Math.PI / 2 + 0.12;
      this.camera.beta = 1.48;
      this.camera.radius = 0.82;
    }
    this.emit();
  }

  public setTurntable(active: boolean): void {
    this.turntableActive = active;
    this.emit();
  }

  public setLightingPreset(preset: ShowcaseLightingPreset): void {
    this.lightingPreset = preset;
    if (preset === "DAYLIGHT") {
      this.scene.clearColor = new Color4(0.16, 0.24, 0.4, 1);
      this.hemiLight.intensity = 0.98;
      this.hemiLight.diffuse = new Color3(0.95, 0.97, 1.0);
      this.keyLight.intensity = 1.65;
      this.keyLight.diffuse = new Color3(1.0, 0.97, 0.92);
      this.rimLight.intensity = 0.72;
      this.rimLight.diffuse = new Color3(0.42, 0.78, 1.0);
      this.torchLight.intensity = 0;
      this.daisMat.baseColor = new Color3(0.24, 0.3, 0.42);
    } else {
      // Torchlit Ancient Ruins Dungeon lighting verification
      this.scene.clearColor = new Color4(0.03, 0.04, 0.08, 1);
      this.hemiLight.intensity = 0.36;
      this.hemiLight.diffuse = new Color3(0.48, 0.56, 0.78);
      this.keyLight.intensity = 0.48;
      this.keyLight.diffuse = new Color3(0.52, 0.65, 0.95);
      this.rimLight.intensity = 1.05;
      this.rimLight.diffuse = new Color3(0.22, 0.74, 1.0);
      this.torchLight.intensity = 3.2;
      this.daisMat.baseColor = new Color3(0.11, 0.13, 0.19);
    }
    this.emit();
  }

  public playAnimation(state: CanonicalAnimationState): boolean {
    if (!this.gltfModel) return false;
    this.activeAnimation = state;
    if (state === "DEAD") {
      this.gltfModel.setDeadState(true);
    } else {
      this.gltfModel.setDeadState(false);
      this.gltfModel.playAnimationState(state, 1.0, 0.14);
    }
    this.emit();
    return true;
  }

  public setSlotEquipped(slot: EquipmentSlotType, equipped: boolean): void {
    if (!this.equipmentVisuals) return;
    const def = equipped ? STARTER_DEF_BY_SLOT.get(slot) ?? null : null;
    this.equipmentVisuals.updateSlotVisual(slot, def);
    this.emit();
  }

  public toggleSlotEquipped(slot: EquipmentSlotType): void {
    if (!this.equipmentVisuals) return;
    const currently = this.equipmentVisuals.hasVisualForSlot(slot);
    this.setSlotEquipped(slot, !currently);
  }

  public equipAllSlots(): void {
    for (const slot of ALL_SLOTS) {
      this.setSlotEquipped(slot, true);
    }
  }

  public unequipAllSlots(): void {
    for (const slot of ALL_SLOTS) {
      this.setSlotEquipped(slot, false);
    }
  }

  public setDamageReaction(active: boolean): void {
    this.gltfModel?.setDamageReaction(active);
    this.emit();
  }

  /**
   * Automated Regression Suite verifying all 3 Section II Pre-Flight Bugfixes live inside Babylon.js 9.
   */
  public async runPreflightBugfixTests(): Promise<PreflightBugfixResults> {
    // ── Fix #1: ModelCache.buildFallbackHandle registration & full disposal on AssetLoader.dispose()
    const meshesBefore1 = this.scene.meshes.length;
    const matsBefore1 = this.scene.materials.length;
    const tempReg = new AssetRegistry();
    tempReg.register({
      id: "__preflight_missing_fallback",
      name: "Preflight Missing Fallback",
      category: "effects",
      url: "/assets/effects/nonexistent_preflight_019b.glb",
      status: "CALIBRATION_TEST",
      license: "CC0-1.0",
      source: "Regression Test",
      scale: 1,
      rotationYOffset: 0,
      originOffsetY: 0,
      polygonCount: 12,
      textureSummary: "fallback",
      skeletonProfile: "NONE",
      animations: {},
      zones: ["SHOWCASE"],
    });
    const tempLoader = new AssetLoader(this.scene, tempReg, {
      maxRetries: 0,
      retryBaseDelayMs: 50,
    });
    const fbHandle = await tempLoader.loadAndInstantiate("__preflight_missing_fallback");
    const duringStats = tempLoader.getDiagnostics();
    tempLoader.dispose();
    const afterStats = tempLoader.getDiagnostics();
    const meshesAfter1 = this.scene.meshes.length;
    const matsAfter1 = this.scene.materials.length;

    const fallbackTrackedAndDisposed =
      fbHandle.isFallback &&
      duringStats.activeInstances === 1 &&
      duringStats.fallbackInstances === 1 &&
      afterStats.activeInstances === 0 &&
      afterStats.fallbackInstances === 0 &&
      afterStats.cachedContainers === 0 &&
      meshesAfter1 === meshesBefore1 &&
      matsAfter1 === matsBefore1;
    const fallbackDetail = `during(active=${duringStats.activeInstances},fb=${duringStats.fallbackInstances}) -> afterDispose(active=${afterStats.activeInstances},meshDelta=${meshesAfter1 - meshesBefore1},matDelta=${matsAfter1 - matsBefore1})`;

    // ── Fix #2: GltfCharacterModel.setDamageReaction does NOT mutate shared materials of other entities
    const anchorA = new TransformNode("__preflight_iso_A", this.scene);
    const anchorB = new TransformNode("__preflight_iso_B", this.scene);
    anchorA.position.set(10, 0, 0);
    anchorB.position.set(12, 0, 0);
    const modelA = await GltfCharacterModel.create(this.loader, MAIN_PLAYER_CHARACTER_ASSET_ID, anchorA);
    const modelB = await GltfCharacterModel.create(this.loader, MAIN_PLAYER_CHARACTER_ASSET_ID, anchorB);

    const meshA = modelA.getShadowCasterMeshes()[0];
    const meshB = modelB.getShadowCasterMeshes()[0];
    const sharedMatBefore =
      meshA?.material instanceof PBRMaterial ? meshA.material.emissiveColor.clone() : null;

    modelA.setDamageReaction(true);
    const aOverlayOn = Boolean(meshA?.renderOverlay);
    const bOverlayStillOff = Boolean(meshB && !meshB.renderOverlay);
    const sharedMatUnchanged =
      !sharedMatBefore ||
      (meshA?.material instanceof PBRMaterial &&
        meshA.material.emissiveColor.equals(sharedMatBefore));

    modelA.setDamageReaction(false);
    const aOverlayRestored = Boolean(meshA && !meshA.renderOverlay);

    modelA.dispose();
    modelB.dispose();
    anchorA.dispose();
    anchorB.dispose();

    const damageReactionIsolated =
      aOverlayOn && bOverlayStillOff && sharedMatUnchanged && aOverlayRestored;
    const damageDetail = `aOn=${aOverlayOn}, bUntouched=${bOverlayStillOff}, sharedMatUntouched=${sharedMatUnchanged}, aRestored=${aOverlayRestored}`;

    // ── Fix #3: GltfCharacterModel.attachEquipmentAsset concurrent race-safety & atomic swap
    const anchorC = new TransformNode("__preflight_eq_C", this.scene);
    anchorC.position.set(-10, 0, 0);
    const modelC = await GltfCharacterModel.create(this.loader, MAIN_PLAYER_CHARACTER_ASSET_ID, anchorC);
    const activeBefore3 = this.loader.getDiagnostics().activeInstances;
    const meshesBefore3 = this.scene.meshes.length;

    // Concurrent calls on the same weaponSocket -> only 1 final handle may remain (0 leaks!)
    const [r1, r2] = await Promise.all([
      modelC.attachEquipmentAsset(this.loader, "weaponSocket", DEFAULT_WEAPON_ASSET_ID),
      modelC.attachEquipmentAsset(this.loader, "weaponSocket", DEFAULT_WEAPON_ASSET_ID),
    ]);
    const activeAfterConcurrent = this.loader.getDiagnostics().activeInstances;
    const currentValidHandle = modelC.getAttachedEquipmentHandle("weaponSocket");

    // Atomic swap test: attempt replacing valid weapon with a failing fallback asset -> old weapon MUST remain intact!
    if (!this.loader.registry.has("__preflight_bad_weapon")) {
      this.loader.registry.register({
        id: "__preflight_bad_weapon",
        name: "Bad Weapon Test",
        category: "weapons",
        url: "/assets/weapons/nonexistent_sword_019b.glb",
        status: "CALIBRATION_TEST",
        license: "CC0-1.0",
        source: "Regression Test",
        scale: 1,
        rotationYOffset: 0,
        originOffsetY: 0,
        polygonCount: 12,
        textureSummary: "fallback",
        skeletonProfile: "NONE",
        animations: {},
        zones: ["SHOWCASE"],
      });
    }
    const failedSwapRes = await modelC.attachEquipmentAsset(
      this.loader,
      "weaponSocket",
      "__preflight_bad_weapon",
      { atomicSwap: true },
    );
    const stillHasOldWeapon =
      modelC.getAttachedEquipmentHandle("weaponSocket") === currentValidHandle &&
      currentValidHandle !== null;

    modelC.detachEquipmentAsset("weaponSocket");
    const activeAfterDetach = this.loader.getDiagnostics().activeInstances;
    const meshesAfterDetach = this.scene.meshes.length;

    modelC.dispose();
    anchorC.dispose();
    this.loader.releaseAsset("__preflight_bad_weapon", true);

    const equipmentAtomicAndRaceSafe =
      r1 === null &&
      r2 !== null &&
      activeAfterConcurrent === activeBefore3 + 1 &&
      failedSwapRes === null &&
      stillHasOldWeapon &&
      activeAfterDetach === activeBefore3 &&
      meshesAfterDetach === meshesBefore3;
    const equipmentDetail = `concurrent(r1Null=${r1 === null},r2Ok=${r2 !== null},deltaInst=${activeAfterConcurrent - activeBefore3}), atomicKeepOld=${stillHasOldWeapon}, detachDelta(inst=${activeAfterDetach - activeBefore3},mesh=${meshesAfterDetach - meshesBefore3})`;

    const result: PreflightBugfixResults = {
      fallbackTrackedAndDisposed,
      fallbackDetail,
      damageReactionIsolated,
      damageDetail,
      equipmentAtomicAndRaceSafe,
      equipmentDetail,
      allPassed:
        fallbackTrackedAndDisposed && damageReactionIsolated && equipmentAtomicAndRaceSafe,
    };
    this.preflightResults = result;
    this.emit();
    return result;
  }

  /**
   * 20x full Player Character + 6-Slot Equipment Load/Unload Benchmark (Section XII #23–#26).
   */
  public async runLoadUnloadBenchmark(cycles = 20): Promise<PlayerLoadUnloadBenchmark> {
    // Settle any pending async weapon attachment on the showcase character before taking baseline counts
    await new Promise((r) => setTimeout(r, 120));
    const readHeapMb = (): number | null => {
      const mem = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
      return mem ? Number((mem.usedJSHeapSize / (1024 * 1024)).toFixed(2)) : null;
    };

    const beforeMeshes = this.scene.meshes.length;
    const beforeMaterials = this.scene.materials.length;
    const beforeTextures = this.scene.textures.length;
    const beforeSkeletons = this.scene.skeletons.length;
    const beforeAnimGroups = this.scene.animationGroups.length;
    const jsHeapBeforeMb = readHeapMb();

    const times: number[] = [];
    for (let i = 0; i < cycles; i++) {
      const t0 = performance.now();
      const tempChar = new PlayerCharacter(this.scene, {
        ...DEFAULT_CHARACTER_CONFIG,
        spawnPosition: { x: 6, y: 0, z: 0 },
      });
      const tempGltf = await GltfCharacterModel.create(this.loader, MAIN_PLAYER_CHARACTER_ASSET_ID);
      tempChar.attachModel(tempGltf);
      const tempEq = new EquipmentVisualManager(this.scene, tempChar, undefined, this.loader);
      for (const slot of ALL_SLOTS) {
        tempEq.updateSlotVisual(slot, STARTER_DEF_BY_SLOT.get(slot) ?? null);
      }
      await new Promise((r) => setTimeout(r, 5));
      tempGltf.playAnimationState("RUN", 1.0, 0.1);
      tempGltf.updateAnimation(0.05);
      tempEq.dispose();
      tempChar.dispose();
      times.push(performance.now() - t0);
    }
    await new Promise((r) => setTimeout(r, 50));

    const afterMeshes = this.scene.meshes.length;
    const afterMaterials = this.scene.materials.length;
    const afterTextures = this.scene.textures.length;
    const afterSkeletons = this.scene.skeletons.length;
    const afterAnimGroups = this.scene.animationGroups.length;
    const jsHeapAfterMb = readHeapMb();

    const avgCycleMs = Number((times.reduce((a, b) => a + b, 0) / Math.max(1, times.length)).toFixed(2));
    const maxCycleMs = Number(Math.max(...times, 0).toFixed(2));
    const zeroLeakVerified =
      afterMeshes === beforeMeshes &&
      afterMaterials === beforeMaterials &&
      afterTextures === beforeTextures &&
      afterSkeletons === beforeSkeletons &&
      afterAnimGroups === beforeAnimGroups;

    const bench: PlayerLoadUnloadBenchmark = {
      cycles,
      avgCycleMs,
      maxCycleMs,
      beforeMeshes,
      afterMeshes,
      beforeMaterials,
      afterMaterials,
      beforeTextures,
      afterTextures,
      beforeSkeletons,
      afterSkeletons,
      beforeAnimGroups,
      afterAnimGroups,
      jsHeapBeforeMb,
      jsHeapAfterMb,
      zeroLeakVerified,
    };
    this.loadUnloadBenchmark = bench;
    this.emit();
    return bench;
  }

  public getSnapshot(): PlayerShowcaseSnapshot {
    return {
      status: this.status,
      errorMessage: this.errorMessage,
      loadTimeMs: this.loadTimeMs,
      fps: Math.round(this.engine.getFps()),
      cameraPreset: this.cameraPreset,
      lightingPreset: this.lightingPreset,
      turntableActive: this.turntableActive,
      activeAnimation: this.activeAnimation,
      availableClips: this.gltfModel?.animationManager.getAvailableClipNames() ?? [],
      mappedBones: this.gltfModel?.skeletonMap.mappedCount ?? 0,
      boneAttachedSockets: this.gltfModel?.boneAttachedSocketCount ?? 0,
      skeletonProfile: this.gltfModel?.skeletonMap.profile ?? "NONE",
      equippedSlots: this.equipmentVisuals?.getAttachedSlots() ?? [],
      damageReactionActive: this.gltfModel?.isDamageReactionActive() ?? false,
      isCrossfading: this.gltfModel?.animationManager.isCrossfading() ?? false,
      diagnostics: this.loader.getDiagnostics(),
      preflightResults: this.preflightResults,
      loadUnloadBenchmark: this.loadUnloadBenchmark,
    };
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    window.removeEventListener("resize", this.handleResize);
    if (typeof window !== "undefined") {
      delete (window as unknown as Record<string, unknown>).__IRO_PLAYER_SHOWCASE__;
    }
    this.engine.stopRenderLoop();
    this.equipmentVisuals?.dispose();
    this.character?.dispose();
    this.loader.dispose();
    this.scene.dispose();
    this.engine.dispose();
  }

  private emit(): void {
    if (!this.disposed) {
      this.onChange?.(this.getSnapshot());
    }
  }
}
