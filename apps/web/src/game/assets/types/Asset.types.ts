import type {
  AbstractMesh,
  AnimationGroup,
  AssetContainer,
  InstantiatedEntries,
  Skeleton,
  TransformNode,
} from "@babylonjs/core";

export type AssetCategory =
  | "characters"
  | "npcs"
  | "monsters"
  | "bosses"
  | "weapons"
  | "armor"
  | "environments"
  | "vegetation"
  | "buildings"
  | "effects"
  | "textures"
  | "ui";

export type AssetStatus =
  | "PRODUCTION_CANDIDATE"
  | "PLACEHOLDER_VERIFIED"
  | "PLACEHOLDER_SELF_AUTHORED"
  | "CALIBRATION_TEST";

export type SkeletonProfileId =
  | "NONE"
  | "HUMANOID_STANDARD"
  | "HUMANOID_ANIME_PLAYER"
  | "HUMANOID_KAYKIT"
  | "HUMANOID_CESIUM"
  | "HUMANOID_MIXAMO"
  | "QUADRUPED_WOLF"
  | "QUADRUPED_FOX";

export type CanonicalBoneRole =
  | "ROOT"
  | "HIPS"
  | "SPINE"
  | "CHEST"
  | "NECK"
  | "HEAD"
  | "LEFT_UPPER_ARM"
  | "LEFT_FOREARM"
  | "LEFT_HAND"
  | "RIGHT_UPPER_ARM"
  | "RIGHT_FOREARM"
  | "RIGHT_HAND"
  | "LEFT_THIGH"
  | "LEFT_SHIN"
  | "LEFT_FOOT"
  | "RIGHT_THIGH"
  | "RIGHT_SHIN"
  | "RIGHT_FOOT";

export type CanonicalAnimationState =
  | "IDLE"
  | "WALK"
  | "RUN"
  | "JUMP"
  | "FALL"
  | "LAND"
  | "ATTACK"
  | "ATTACK_2"
  | "HEAVY_ATTACK"
  | "SKILL"
  | "HURT"
  | "DEAD"
  | "PATROL"
  | "CHASE"
  | "RETURN"
  | "TALK"
  | "GESTURE"
  | "INTERACT"
  | "PHASE_2"
  | "PHASE_3";

export interface AssetManifestEntry {
  readonly id: string;
  readonly name: string;
  readonly category: AssetCategory;
  readonly url: string;
  readonly status: AssetStatus;
  readonly license: string;
  readonly source: string;
  readonly scale: number;
  readonly rotationYOffset: number;
  readonly originOffsetY: number;
  readonly polygonCount: number;
  readonly textureSummary: string;
  readonly skeletonProfile: SkeletonProfileId;
  readonly animations: Readonly<Partial<Record<CanonicalAnimationState, string>>>;
  readonly zones: readonly string[];
}

export interface AssetLoadProgress {
  readonly assetId: string;
  readonly loadedBytes: number;
  readonly totalBytes: number;
  readonly ratio: number;
  readonly attempt: number;
}

export interface CachedAssetRecord {
  readonly entry: AssetManifestEntry;
  readonly container: AssetContainer | null;
  readonly isFallback: boolean;
  readonly loadedAtMs: number;
  readonly loadDurationMs: number;
  refCount: number;
}

export interface InstantiatedAssetHandle {
  readonly assetId: string;
  readonly instanceId: string;
  readonly rootNode: TransformNode;
  readonly meshes: AbstractMesh[];
  readonly skeletons: Skeleton[];
  readonly animationGroups: AnimationGroup[];
  readonly entries: InstantiatedEntries | null;
  readonly isFallback: boolean;
  dispose(): void;
}

export interface CachedContainerDiagnostic {
  readonly assetId: string;
  readonly refCount: number;
  readonly isFallback: boolean;
  readonly containerPresent: boolean;
  readonly loadDurationMs: number;
}

export interface AssetPipelineDiagnostics {
  readonly registeredAssets: number;
  readonly cachedContainers: number;
  readonly activeInstances: number;
  readonly fallbackInstances: number;
  readonly inFlightLoads: number;
  readonly cacheHits: number;
  readonly cacheMisses: number;
  readonly duplicatePutBlockedCount: number;
  readonly disposedContainers: number;
  readonly fallbackLoads: number;
  readonly sharedMaterials: number;
  readonly sharedTextures: number;
  readonly containers: Readonly<Record<string, CachedContainerDiagnostic>>;
  readonly sceneMeshCount: number;
  readonly sceneMaterialCount: number;
  readonly sceneTextureCount: number;
  readonly sceneSkeletonCount: number;
  readonly sceneAnimationGroupCount: number;
}
