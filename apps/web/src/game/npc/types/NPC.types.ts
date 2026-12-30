import type { AbstractMesh, AnimationGroup, TransformNode } from "@babylonjs/core";
import type { ZoneId } from "../../world/config/ZoneConfig";

/**
 * Extensible NPC archetypes ready for future Quest, Shop, Crafting, and Story systems.
 */
export type NPCType = "GUIDE" | "BLACKSMITH" | "SCHOLAR" | "MERCHANT" | "QUEST_GIVER";

export type NPCInteractionState = "IDLE" | "PLAYER_IN_RANGE" | "TALKING" | "DISPOSED";

export type NPCVisualPreset = "aeliana_guide" | "blacksmith" | "scholar";

export interface NPCVisualConfig {
  readonly preset: NPCVisualPreset;
  readonly accentColor: string;
  readonly icon: string;
  readonly nameplateHeight: number;
  /** Optional future GLB/GLTF asset path when production models replace procedural meshes. */
  readonly gltfAssetPath?: string;
}

export type DialogueChoiceAction = "NEXT_NODE" | "RETURN_ROOT" | "END_DIALOGUE";

export interface DialogueChoice {
  readonly id: string;
  readonly label: string;
  readonly nextNodeId?: string;
  readonly action?: DialogueChoiceAction;
}

export interface DialogueNode {
  readonly id: string;
  readonly speaker?: string;
  readonly text: string;
  readonly choices: readonly DialogueChoice[];
}

export interface DialogueDefinition {
  readonly dialogueId: string;
  readonly npcId: string;
  readonly speaker: string;
  readonly rootNodeId: string;
  readonly nodes: Readonly<Record<string, DialogueNode>>;
}

export interface NPCConfig {
  readonly id: string;
  readonly mapId: string;
  readonly zoneId: ZoneId;
  readonly name: string;
  readonly title: string;
  readonly description: string;
  readonly type: NPCType;
  readonly position: {
    readonly x: number;
    readonly y: number;
    readonly z: number;
  };
  readonly rotationY: number;
  readonly interactionRadius: number;
  readonly colliderRadius: number;
  readonly dialogueId: string;
  readonly visual: NPCVisualConfig;
}

/**
 * Visual abstraction for NPC 3D models.
 * Allows replacing procedural meshes with GLB/GLTF models without modifying NPCManager or NPCEntity.
 */
export interface INPCModel {
  readonly modelType: "procedural" | "gltf";
  readonly visualRoot: TransformNode;
  readonly animationGroups?: Map<string, AnimationGroup>;
  updateIdle(dt: number, elapsedSeconds: number, state: NPCInteractionState): void;
  /** Optional LOD animation throttling/pause hook (Task 019-C). */
  setLodAnimationConfig?(paused: boolean, stepIntervalSec: number): void;
  /** Optional LOD visibility toggle hook (Task 019-C). */
  setLodVisible?(visible: boolean): void;
  getShadowCasterMeshes(): AbstractMesh[];
  dispose(): void;
}

export interface NearbyNPCInfo {
  readonly id: string;
  readonly name: string;
  readonly title: string;
  readonly type: NPCType;
  readonly icon: string;
  readonly accentColor: string;
  readonly distance: number;
  readonly interactionRadius: number;
  readonly promptText: string;
}

export interface ActiveDialogueSnapshot {
  readonly dialogueId: string;
  readonly npcId: string;
  readonly speaker: string;
  readonly npcName: string;
  readonly npcTitle: string;
  readonly npcType: NPCType;
  readonly npcIcon: string;
  readonly accentColor: string;
  readonly nodeId: string;
  readonly text: string;
  readonly choices: readonly DialogueChoice[];
  readonly isRootNode: boolean;
  readonly canContinueWithKey: boolean;
}

/**
 * Client-side synchronization seam for future Colyseus NPC state synchronization.
 * In Task 006 NPCs run strictly client-side; no multiplayer sync is faked.
 */
export interface INPCNetworkSyncAdapter {
  readonly mode: "client-only" | "colyseus-synced";
  onDialogueOpened?(npcId: string, dialogueId: string): void;
  onDialogueClosed?(npcId: string, dialogueId: string): void;
}
