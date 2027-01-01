import type {
  WorldDiscoveryProgressDTO,
  WorldInteractableDefinition,
  WorldInteractableKind,
  WorldInteractableState,
  WorldInteractionRewardItemDTO,
} from "@infinite-realm/shared";

export interface NearbyWorldInteractableInfo {
  readonly id: string;
  readonly name: string;
  readonly subtitle: string;
  readonly kind: WorldInteractableKind;
  readonly state: WorldInteractableState;
  readonly promptAction: string;
  readonly promptText: string;
  readonly distance: number;
  readonly interactionRadius: number;
  readonly priority: number;
  readonly gatherDurationMs: number;
  readonly canInteract: boolean;
  readonly statusHint?: string;
}

export interface ActiveGatherState {
  readonly interactableId: string;
  readonly name: string;
  readonly promptAction: string;
  readonly requestId: string;
  readonly startedAt: number;
  readonly durationMs: number;
  readonly progress: number;
}

export interface ActiveLoreModal {
  readonly interactableId: string;
  readonly title: string;
  readonly body: string;
  readonly subtitle: string;
  readonly firstDiscovery: boolean;
  readonly expGained: number;
  readonly goldGained: number;
}

export interface WorldInteractionToast {
  readonly id: string;
  readonly title: string;
  readonly detail: string;
  readonly tone: "success" | "info" | "warning";
  readonly items?: readonly WorldInteractionRewardItemDTO[];
  readonly expiresAt: number;
}

export interface WorldInteractionHUDState {
  readonly nearby: NearbyWorldInteractableInfo | null;
  readonly gathering: ActiveGatherState | null;
  readonly activeLore: ActiveLoreModal | null;
  readonly toast: WorldInteractionToast | null;
  readonly discovery: WorldDiscoveryProgressDTO;
}

export interface WorldInteractableCandidate {
  readonly definition: WorldInteractableDefinition;
  getState(): WorldInteractableState;
  isDisposed(): boolean;
  getDistanceXZ(x: number, z: number): number;
  getRespawnRemainingSeconds(nowMs?: number): number;
}
