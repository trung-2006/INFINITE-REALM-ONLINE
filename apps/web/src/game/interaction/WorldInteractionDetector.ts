import type { LineOfSightChecker } from "../npc/NPCInteractionManager";
import type {
  NearbyWorldInteractableInfo,
  WorldInteractableCandidate,
} from "./WorldInteractionTypes";

export interface NearestWorldInteractableMatch<T extends WorldInteractableCandidate> {
  readonly interactable: T;
  readonly info: NearbyWorldInteractableInfo;
}

/**
 * Pure priority + distance + state + LOS detector (reusing Task 006 LineOfSightChecker).
 * Prefers actionable interactables over depleted/opened ones, then higher priority, then closer distance.
 */
export function findBestWorldInteractable<T extends WorldInteractableCandidate>(
  playerX: number,
  playerZ: number,
  candidates: readonly T[],
  isBlocked: boolean,
  hasLineOfSight?: LineOfSightChecker,
  nowMs = Date.now(),
): NearestWorldInteractableMatch<T> | null {
  if (isBlocked) return null;

  let best: T | null = null;
  let bestCanInteract = false;
  let bestPriority = -Infinity;
  let bestDistance = Infinity;

  for (const candidate of candidates) {
    if (candidate.isDisposed()) continue;
    const def = candidate.definition;
    const distance = candidate.getDistanceXZ(playerX, playerZ);
    if (distance > def.interactionRadius) continue;

    if (hasLineOfSight && !hasLineOfSight(playerX, playerZ, def.x, def.z)) {
      continue;
    }

    const state = candidate.getState();
    const canInteract = state === "AVAILABLE" || state === "UNLOCKED";

    const better =
      best === null ||
      (canInteract && !bestCanInteract) ||
      (canInteract === bestCanInteract && def.priority > bestPriority) ||
      (canInteract === bestCanInteract &&
        def.priority === bestPriority &&
        distance < bestDistance - 1e-6) ||
      (canInteract === bestCanInteract &&
        def.priority === bestPriority &&
        Math.abs(distance - bestDistance) <= 1e-6 &&
        def.id < best.definition.id);

    if (better) {
      best = candidate;
      bestCanInteract = canInteract;
      bestPriority = def.priority;
      bestDistance = distance;
    }
  }

  if (!best) return null;

  const def = best.definition;
  const state = best.getState();
  const respawnSec = best.getRespawnRemainingSeconds(nowMs);
  let statusHint: string | undefined;
  if (state === "DEPLETED") {
    statusHint = respawnSec > 0 ? `Đang hồi sinh (${respawnSec}s)` : "Đã cạn kiệt";
  } else if (state === "OPENED") {
    statusHint = "Đã mở rương";
  } else if (state === "DISCOVERED") {
    statusHint = "Đã khám phá";
  } else if (state === "GATHERING") {
    statusHint = "Đang thu thập...";
  } else if (state === "LOCKED") {
    statusHint = "Đã khóa";
  }

  return {
    interactable: best,
    info: {
      id: def.id,
      name: def.name,
      subtitle: def.subtitle,
      kind: def.kind,
      state,
      promptAction: def.promptAction,
      promptText: bestCanInteract ? `[E] ${def.promptAction}` : statusHint ?? state,
      distance: bestDistance,
      interactionRadius: def.interactionRadius,
      priority: def.priority,
      gatherDurationMs: def.gatherDurationMs,
      canInteract: bestCanInteract,
      ...(statusHint ? { statusHint } : {}),
    },
  };
}
