import type {
  ActiveDialogueSnapshot,
  INPCNetworkSyncAdapter,
  NPCConfig,
  NPCInteractionState,
} from "./types/NPC.types";

/**
 * Minimal entity contract required by NPCDialogueManager so it can be unit-tested independently.
 */
export interface DialogueCapableNPC {
  readonly config: Pick<
    NPCConfig,
    "id" | "name" | "title" | "type" | "icon" | "accentColor" | "dialogue"
  >;
  isDisposed(): boolean;
  setInteractionState(state: NPCInteractionState): void;
}

export type DialogueChangeListener = (snapshot: ActiveDialogueSnapshot | null) => void;

/**
 * Data-driven dialogue session manager.
 * Guarantees:
 * - Only one dialogue session can be active at a time
 * - Disposed NPCs cannot start or sustain dialogue
 * - Supports multi-node branching, returning to root, and clean termination
 */
export class NPCDialogueManager {
  private activeNpc: DialogueCapableNPC | null = null;
  private activeNodeId: string | null = null;
  private readonly listeners = new Set<DialogueChangeListener>();
  private readonly syncAdapter: INPCNetworkSyncAdapter;

  constructor(syncAdapter: INPCNetworkSyncAdapter = { mode: "client-only" }) {
    this.syncAdapter = syncAdapter;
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
    return this.activeNpc !== null && this.activeNodeId !== null;
  }

  public getActiveNPCId(): string | null {
    return this.isDialogueOpen() ? (this.activeNpc?.config.id ?? null) : null;
  }

  public openDialogue(npc: DialogueCapableNPC): boolean {
    // Reject if another dialogue is already open or NPC is disposed
    if (this.isDialogueOpen()) {
      return false;
    }
    if (npc.isDisposed()) {
      return false;
    }

    const rootNodeId = npc.config.dialogue.rootNodeId;
    const rootNode = npc.config.dialogue.nodes[rootNodeId];
    if (!rootNode) {
      return false;
    }

    this.activeNpc = npc;
    this.activeNodeId = rootNodeId;
    npc.setInteractionState("TALKING");
    this.syncAdapter.onDialogueOpened?.(npc.config.id);
    this.emitChange();
    return true;
  }

  public selectChoice(choiceId: string): boolean {
    if (!this.isDialogueOpen() || !this.activeNpc || !this.activeNodeId) {
      return false;
    }

    const tree = this.activeNpc.config.dialogue;
    const currentNode = tree.nodes[this.activeNodeId];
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
      if (!tree.nodes[tree.rootNodeId]) {
        return this.closeDialogue();
      }
      this.activeNodeId = tree.rootNodeId;
      this.emitChange();
      return true;
    }

    if (choice.nextNodeId && tree.nodes[choice.nextNodeId]) {
      this.activeNodeId = choice.nextNodeId;
      this.emitChange();
      return true;
    }

    // Fallback: close dialogue if choice has no target node
    return this.closeDialogue();
  }

  public closeDialogue(): boolean {
    if (!this.activeNpc && !this.activeNodeId) {
      return false;
    }

    const prevNpc = this.activeNpc;
    this.activeNpc = null;
    this.activeNodeId = null;

    if (prevNpc && !prevNpc.isDisposed()) {
      prevNpc.setInteractionState("IDLE");
    }
    if (prevNpc) {
      this.syncAdapter.onDialogueClosed?.(prevNpc.config.id);
    }

    this.emitChange();
    return true;
  }

  public getSnapshot(): ActiveDialogueSnapshot | null {
    if (!this.isDialogueOpen() || !this.activeNpc || !this.activeNodeId) {
      return null;
    }

    const tree = this.activeNpc.config.dialogue;
    const node = tree.nodes[this.activeNodeId];
    if (!node) {
      return null;
    }

    return {
      npcId: this.activeNpc.config.id,
      npcName: this.activeNpc.config.name,
      npcTitle: this.activeNpc.config.title,
      npcType: this.activeNpc.config.type,
      npcIcon: this.activeNpc.config.icon,
      accentColor: this.activeNpc.config.accentColor,
      nodeId: node.id,
      text: node.text,
      choices: node.choices,
      isRootNode: node.id === tree.rootNodeId,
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
