import type { NPCEntity } from "./NPCEntity";
import type { NPCManager } from "./NPCManager";
import type { NearbyNPCInfo, NPCConfig } from "./types/NPC.types";

/**
 * Minimal candidate interface so nearest-NPC detection can be unit-tested cleanly without a WebGL scene.
 */
export interface InteractableNPCCandidate {
  readonly config: Pick<
    NPCConfig,
    "id" | "name" | "title" | "type" | "icon" | "accentColor" | "interactionRadius"
  >;
  isDisposed(): boolean;
  getDistanceXZ(x: number, z: number): number;
}

export interface NearestNPCMatch<T extends InteractableNPCCandidate> {
  readonly npc: T;
  readonly info: NearbyNPCInfo;
}

/**
 * Pure nearest-NPC selector:
 * - Ignores disposed NPCs
 * - Ignores NPCs outside their interactionRadius
 * - Selects the strictly closest NPC (deterministic tie-break by id)
 */
export function findNearestInteractableNPC<T extends InteractableNPCCandidate>(
  playerX: number,
  playerZ: number,
  candidates: readonly T[],
  isInteractionBlocked: boolean,
): NearestNPCMatch<T> | null {
  if (isInteractionBlocked) {
    return null;
  }

  let bestNpc: T | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;

  for (const candidate of candidates) {
    if (candidate.isDisposed()) {
      continue;
    }

    const distance = candidate.getDistanceXZ(playerX, playerZ);
    if (distance > candidate.config.interactionRadius) {
      continue;
    }

    const isCloser =
      distance < bestDistance - 1e-6 ||
      (Math.abs(distance - bestDistance) <= 1e-6 &&
        bestNpc !== null &&
        candidate.config.id < bestNpc.config.id);

    if (isCloser) {
      bestDistance = distance;
      bestNpc = candidate;
    }
  }

  if (!bestNpc) {
    return null;
  }

  return {
    npc: bestNpc,
    info: {
      id: bestNpc.config.id,
      name: bestNpc.config.name,
      title: bestNpc.config.title,
      type: bestNpc.config.type,
      icon: bestNpc.config.icon,
      accentColor: bestNpc.config.accentColor,
      distance: bestDistance,
      interactionRadius: bestNpc.config.interactionRadius,
      promptText: "Press E to interact",
    },
  };
}

/**
 * Tracks proximity between the player and active NPCs in the world,
 * selecting the nearest valid NPC and maintaining per-NPC interaction states.
 */
export class NPCInteractionManager {
  private readonly npcManager: NPCManager;
  private currentNearestNpc: NPCEntity | null = null;
  private currentNearbyInfo: NearbyNPCInfo | null = null;

  constructor(npcManager: NPCManager) {
    this.npcManager = npcManager;
  }

  public update(
    playerX: number,
    playerZ: number,
    activeDialogueNpcId: string | null,
  ): NearbyNPCInfo | null {
    const activeNpcs = this.npcManager.getActiveNPCs();
    const isDialogueOpen = activeDialogueNpcId !== null;
    const match = findNearestInteractableNPC(playerX, playerZ, activeNpcs, isDialogueOpen);

    this.currentNearestNpc = match?.npc ?? null;
    this.currentNearbyInfo = match?.info ?? null;

    for (const npc of activeNpcs) {
      if (npc.isDisposed()) {
        continue;
      }
      if (activeDialogueNpcId === npc.getId()) {
        npc.setInteractionState("TALKING");
      } else if (match?.npc === npc) {
        npc.setInteractionState("PLAYER_IN_RANGE");
      } else {
        npc.setInteractionState("IDLE");
      }
    }

    return this.currentNearbyInfo;
  }

  public getNearestInteractableEntity(): NPCEntity | null {
    if (!this.currentNearestNpc || this.currentNearestNpc.isDisposed()) {
      return null;
    }
    return this.currentNearestNpc;
  }

  public getCurrentNearbyInfo(): NearbyNPCInfo | null {
    return this.currentNearbyInfo;
  }

  public reset(): void {
    this.currentNearestNpc = null;
    this.currentNearbyInfo = null;
  }
}
