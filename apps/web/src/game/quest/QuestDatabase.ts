import { QUEST_CONFIGS } from "./config/QuestConfig";
import type { QuestDefinition } from "./types/Quest.types";

/**
 * Read-only Quest registry enforcing unique Quest IDs.
 */
export class QuestDatabase {
  private readonly questsById = new Map<string, QuestDefinition>();

  constructor(definitions: readonly QuestDefinition[] = QUEST_CONFIGS) {
    for (const def of definitions) {
      if (this.questsById.has(def.id)) {
        console.warn(`[quest] Duplicate quest id "${def.id}" ignored.`);
        continue;
      }
      this.questsById.set(def.id, def);
    }
  }

  public getQuest(questId: string): QuestDefinition | null {
    return this.questsById.get(questId) ?? null;
  }

  public hasQuest(questId: string): boolean {
    return this.questsById.has(questId);
  }

  public getAllQuests(): readonly QuestDefinition[] {
    return Array.from(this.questsById.values());
  }

  public getQuestsByGiverNpc(npcId: string): readonly QuestDefinition[] {
    return this.getAllQuests().filter((q) => q.giverNpcId === npcId);
  }
}

export const DEFAULT_QUEST_DATABASE = new QuestDatabase();
