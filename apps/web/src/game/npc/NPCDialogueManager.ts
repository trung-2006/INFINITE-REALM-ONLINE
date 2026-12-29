import { getDialogueById } from "./config/NPCConfig";
import type {
  ActiveDialogueSnapshot,
  DialogueDefinition,
  INPCNetworkSyncAdapter,
  NPCConfig,
  NPCInteractionState,
} from "./types/NPC.types";

/**
 * Minimal entity contract required by NPCDialogueManager so it can be unit-tested independently.
 */
export interface DialogueCapableNPC {
  readonly config: Pick<NPCConfig, "id" | "name" | "title" | "type" | "dialogueId" | "visual">;
  isDisposed(): boolean;
  setInteractionState(state: NPCInteractionState): void;
}

export type DialogueChangeListener = (snapshot: ActiveDialogueSnapshot | null) => void;
export type DialogueResolver = (dialogueId: string) => DialogueDefinition | null;

/**
 * Data-driven dialogue session manager keyed by dialogueId.
 * Guarantees:
 * - Only one dialogue session can be active at a time
 * - Disposed NPCs cannot start or sustain dialogue
 * - Supports multi-node branching, returning to root, E-key continuation on single-choice nodes, and clean termination
 */
export class NPCDialogueManager {
  private activeNpc: DialogueCapableNPC | null = null;
  private activeDialogue: DialogueDefinition | null = null;
  private activeNodeId: string | null = null;
  private readonly listeners = new Set<DialogueChangeListener>();
  private readonly syncAdapter: INPCNetworkSyncAdapter;
  private readonly resolveDialogue: DialogueResolver;

  constructor(
    syncAdapter: INPCNetworkSyncAdapter = { mode: "client-only" },
    resolveDialogue: DialogueResolver = getDialogueById,
  ) {
    this.syncAdapter = syncAdapter;
    this.resolveDialogue = resolveDialogue;
  }

  public subscribe(listener: DialogueChangeListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public isDialogueOpen(): boolean {
    if (this.activeNpc?.isDisposed()) {
      this.closeDialogue();
      return false;
    }
    return this.activeNpc !== null && this.activeDialogue !== null && this.activeNodeId !== null;
  }

  public getActiveNPCId(): string | null {
    return this.isDialogueOpen() ? (this.activeNpc?.config.id ?? null) : null;
  }

  public openDialogue(npc: DialogueCapableNPC): boolean {
    if (this.isDialogueOpen()) {
      return false;
    }
    if (npc.isDisposed()) {
      return false;
    }

    const definition = this.resolveDialogue(npc.config.dialogueId);
    if (!definition) {
      return false;
    }

    const rootNode = definition.nodes[definition.rootNodeId];
    if (!rootNode) {
      return false;
    }

    this.activeNpc = npc;
    this.activeDialogue = definition;
    this.activeNodeId = definition.rootNodeId;
    npc.setInteractionState("TALKING");
    this.syncAdapter.onDialogueOpened?.(npc.config.id, definition.dialogueId);
    this.emitChange();
    return true;
  }

  public selectChoice(choiceId: string): boolean {
    if (!this.isDialogueOpen() || !this.activeNpc || !this.activeDialogue || !this.activeNodeId) {
      return false;
    }

    const currentNode = this.activeDialogue.nodes[this.activeNodeId];
    if (!currentNode) {
      this.closeDialogue();
      return false;
    }

    const choice = currentNode.choices.find((item) => item.id === choiceId);
    if (!choice) {
      return false;
    }

    if (choice.action === "END_DIALOGUE") {
      return this.closeDialogue();
    }

    if (choice.action === "RETURN_ROOT") {
      if (!this.activeDialogue.nodes[this.activeDialogue.rootNodeId]) {
        return this.closeDialogue();
      }
      this.activeNodeId = this.activeDialogue.rootNodeId;
      this.emitChange();
      return true;
    }

    if (choice.nextNodeId && this.activeDialogue.nodes[choice.nextNodeId]) {
      this.activeNodeId = choice.nextNodeId;
      this.emitChange();
      return true;
    }

    return this.closeDialogue();
  }

  /**
   * Advances or closes dialogue when the player presses E on a single-choice / farewell node.
   * On multi-choice nodes, returns false so pressing E does not accidentally pick an option.
   */
  public continueWithKey(): boolean {
    if (!this.isDialogueOpen() || !this.activeDialogue || !this.activeNodeId) {
      return false;
    }
    const currentNode = this.activeDialogue.nodes[this.activeNodeId];
    if (!currentNode || currentNode.choices.length !== 1) {
      return false;
    }
    return this.selectChoice(currentNode.choices[0]!.id);
  }

  public closeDialogue(): boolean {
    if (!this.activeNpc && !this.activeDialogue && !this.activeNodeId) {
      return false;
    }

    const prevNpc = this.activeNpc;
    const prevDialogueId = this.activeDialogue?.dialogueId ?? "";
    this.activeNpc = null;
    this.activeDialogue = null;
    this.activeNodeId = null;

    if (prevNpc && !prevNpc.isDisposed()) {
      prevNpc.setInteractionState("IDLE");
    }
    if (prevNpc) {
      this.syncAdapter.onDialogueClosed?.(prevNpc.config.id, prevDialogueId);
    }

    this.emitChange();
    return true;
  }

  public getSnapshot(): ActiveDialogueSnapshot | null {
    if (!this.isDialogueOpen() || !this.activeNpc || !this.activeDialogue || !this.activeNodeId) {
      return null;
    }

    const node = this.activeDialogue.nodes[this.activeNodeId];
    if (!node) {
      return null;
    }

    return {
      dialogueId: this.activeDialogue.dialogueId,
      npcId: this.activeNpc.config.id,
      speaker: node.speaker ?? this.activeDialogue.speaker,
      npcName: this.activeNpc.config.name,
      npcTitle: this.activeNpc.config.title,
      npcType: this.activeNpc.config.type,
      npcIcon: this.activeNpc.config.visual.icon,
      accentColor: this.activeNpc.config.visual.accentColor,
      nodeId: node.id,
      text: node.text,
      choices: node.choices,
      isRootNode: node.id === this.activeDialogue.rootNodeId,
      canContinueWithKey: node.choices.length === 1,
    };
  }

  public dispose(): void {
    this.closeDialogue();
    this.listeners.clear();
  }

  private emitChange(): void {
    const snapshot = this.getSnapshot();
    for (const listener of this.listeners) {
      listener(snapshot);
    }
  }
}
