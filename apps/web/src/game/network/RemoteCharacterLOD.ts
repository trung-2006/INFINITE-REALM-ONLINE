import { BoundingInfo, Camera, Vector3 } from "@babylonjs/core";

export type RemoteCharacterLODTier = "NEAR" | "MID" | "FAR" | "CULLED";

export interface RemoteCharacterLODConfig {
  /** 0..nearMaxDistance: full animation rate, full gear, nameplate ON, shadow-budget eligible. */
  readonly nearMaxDistance: number;
  /** nearMaxDistance..midMaxDistance: ~24 Hz animation, full gear, nameplate ON, shadows OFF. */
  readonly midMaxDistance: number;
  /** midMaxDistance..farMaxDistance: ~10 Hz animation, full gear, nameplate OFF, shadows OFF. */
  readonly farMaxDistance: number;
  /** Distance hysteresis band preventing tier oscillation on boundaries. */
  readonly hysteresisMeters: number;
  /** Animation update step interval (seconds) in MID tier (default ~24 Hz). */
  readonly midAnimIntervalSec: number;
  /** Animation update step interval (seconds) in FAR tier (default ~10 Hz). */
  readonly farAnimIntervalSec: number;
  /** Whether to show floating DynamicTexture nameplates in FAR tier (default false). */
  readonly showNameplateInFar: boolean;
  /** Whether to cull remote players completely outside camera frustum. */
  readonly useFrustumCulling: boolean;
  /** Generous character bounding sphere radius for frustum test so limbs/weapons never clip at edges. */
  readonly frustumRadiusMeters: number;
}

export const DEFAULT_REMOTE_LOD_CONFIG: RemoteCharacterLODConfig = {
  nearMaxDistance: 15,
  midMaxDistance: 35,
  farMaxDistance: 70,
  hysteresisMeters: 1.5,
  midAnimIntervalSec: 1 / 24,
  farAnimIntervalSec: 1 / 10,
  showNameplateInFar: false,
  useFrustumCulling: true,
  frustumRadiusMeters: 2.2,
};

export interface RemoteLODPolicy {
  readonly tier: RemoteCharacterLODTier;
  readonly visible: boolean;
  readonly animPaused: boolean;
  readonly animStepIntervalSec: number;
  readonly showNameplate: boolean;
  readonly shadowEligible: boolean;
  readonly allowDamageOverlay: boolean;
}

/**
 * Pure deterministic LOD tier evaluation with boundary hysteresis.
 * Never touches gameplay hitboxes or local player quality.
 */
export function evaluateRemoteLODTier(
  previousTier: RemoteCharacterLODTier | null,
  distanceMeters: number,
  inFrustum: boolean,
  config: RemoteCharacterLODConfig = DEFAULT_REMOTE_LOD_CONFIG,
): RemoteCharacterLODTier {
  const h = config.hysteresisMeters;

  // Outside maximum render distance (with hysteresis when already visible vs culled)
  const cullThreshold =
    previousTier === "CULLED" ? config.farMaxDistance - h : config.farMaxDistance;
  if (distanceMeters > cullThreshold) {
    return "CULLED";
  }

  // Outside camera frustum (keep very close players <= 3.5m active so sudden camera spins never pop)
  if (config.useFrustumCulling && !inFrustum && distanceMeters > 3.5) {
    return "CULLED";
  }

  const nearThreshold =
    previousTier === "MID" || previousTier === "FAR" || previousTier === "CULLED"
      ? config.nearMaxDistance - h
      : config.nearMaxDistance;
  if (distanceMeters <= nearThreshold) {
    return "NEAR";
  }

  const midThreshold =
    previousTier === "FAR" || previousTier === "CULLED"
      ? config.midMaxDistance - h
      : config.midMaxDistance;
  if (distanceMeters <= midThreshold) {
    return "MID";
  }

  return "FAR";
}

export function getPolicyForRemoteLODTier(
  tier: RemoteCharacterLODTier,
  config: RemoteCharacterLODConfig = DEFAULT_REMOTE_LOD_CONFIG,
): RemoteLODPolicy {
  switch (tier) {
    case "NEAR":
      return {
        tier,
        visible: true,
        animPaused: false,
        animStepIntervalSec: 0,
        showNameplate: true,
        shadowEligible: true,
        allowDamageOverlay: true,
      };
    case "MID":
      return {
        tier,
        visible: true,
        animPaused: false,
        animStepIntervalSec: config.midAnimIntervalSec,
        showNameplate: true,
        shadowEligible: false,
        allowDamageOverlay: true,
      };
    case "FAR":
      return {
        tier,
        visible: true,
        animPaused: false,
        animStepIntervalSec: config.farAnimIntervalSec,
        showNameplate: config.showNameplateInFar,
        shadowEligible: false,
        allowDamageOverlay: false,
      };
    case "CULLED":
      return {
        tier,
        visible: false,
        animPaused: true,
        animStepIntervalSec: 0,
        showNameplate: false,
        shadowEligible: false,
        allowDamageOverlay: false,
      };
  }
}

const _minVec = new Vector3();
const _maxVec = new Vector3();

/**
 * Checks whether a remote character's conservative world-space bounding sphere intersects
 * the active camera frustum. Allocates zero per-frame garbage beyond Babylon's light BoundingSphere.
 */
export function isRemoteCharacterInFrustum(
  camera: Camera | null | undefined,
  pos: Vector3,
  radiusMeters: number,
): boolean {
  if (!camera) return true;
  const centerY = pos.y + 1.0;
  _minVec.set(pos.x - radiusMeters, centerY - radiusMeters, pos.z - radiusMeters);
  _maxVec.set(pos.x + radiusMeters, centerY + radiusMeters, pos.z + radiusMeters);
  const bounds = new BoundingInfo(_minVec, _maxVec);
  return camera.isInFrustum(bounds);
}
