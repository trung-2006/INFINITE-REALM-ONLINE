import type { GroundPhysics } from "../physics/GroundPhysics";
import type { NPCEntity } from "./NPCEntity";
import type { NPCManager } from "./NPCManager";
import type { NearbyNPCInfo, NPCConfig } from "./types/NPC.types";

/**
 * Minimal candidate interface so nearest-NPC detection & wall line-of-sight
 * can be unit-tested cleanly without a WebGL scene.
 */
export interface InteractableNPCCandidate {
  readonly config: Pick<
    NPCConfig,
    "id" | "name" | "title" | "type" | "position" | "interactionRadius" | "visual"
  >;
  isDisposed(): boolean;
  getDistanceXZ(x: number, z: number): number;
}

export interface NearestNPCMatch<T extends InteractableNPCCandidate> {
  readonly npc: T;
  readonly info: NearbyNPCInfo;
}

export type LineOfSightChecker = (x1: number, z1: number, x2: number, z2: number) => boolean;

/**
 * Pure nearest-NPC selector:
 * - Ignores disposed NPCs
 * - Ignores NPCs outside their interactionRadius
 * - Prevents interacting through walls when a line-of-sight checker is provided
 * - Selects the strictly closest NPC (deterministic tie-break by id)
 */
export function findNearestInteractableNPC<T extends InteractableNPCCandidate>(
  playerX: number,
  playerZ: number,
  candidates: readonly T[],
  isInteractionBlocked: boolean,
  hasLineOfSight?: LineOfSightChecker,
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

    if (
      hasLineOfSight &&
      !hasLineOfSight(playerX, playerZ, candidate.config.position.x, candidate.config.position.z)
    ) {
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
      icon: bestNpc.config.visual.icon,
      accentColor: bestNpc.config.visual.accentColor,
      distance: bestDistance,
      interactionRadius: bestNpc.config.interactionRadius,
      promptText: "[E] Tương tác",
    },
  };
}

/**
 * Tracks proximity between the player and active NPCs in the world,
 * prevents interacting through solid walls, selects the nearest valid NPC,
 * and maintains per-NPC interaction states.
 */
export class NPCInteractionManager {
  private readonly npcManager: NPCManager;
  private readonly physics?: GroundPhysics;
  private currentNearestNpc: NPCEntity | null = null;
  private currentNearbyInfo: NearbyNPCInfo | null = null;

  constructor(npcManager: NPCManager, physics?: GroundPhysics) {
    this.npcManager = npcManager;
    this.physics = physics;
  }

  public update(
    playerX: number,
    playerZ: number,
    activeDialogueNpcId: string | null,
  ): NearbyNPCInfo | null {
    const activeNpcs = this.npcManager.getActiveNPCs();
    const isDialogueOpen = activeDialogueNpcId !== null;
    const losChecker: LineOfSightChecker | undefined = this.physics
      ? (x1, z1, x2, z2) => this.physics!.hasLineOfSightXZ(x1, z1, x2, z2)
      : undefined;

    const match = findNearestInteractableNPC(
      playerX,
      playerZ,
      activeNpcs,
      isDialogueOpen,
      losChecker,
    );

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
