import { doesQuestEventMatchObjective } from "@infinite-realm/shared";
import type {
  QuestDefinition,
  QuestEvent,
  QuestObjectiveProgressSnapshot,
  QuestStatus,
} from "./types/Quest.types";

/**
 * Tracks objective progress for all quests and reacts strictly to QuestEventBus events.
 */
export class QuestObjectiveTracker {
  private readonly countsByQuest = new Map<string, Map<string, number>>();

  public initializeQuest(quest: QuestDefinition): void {
    const map = new Map<string, number>();
    for (const obj of quest.objectives) {
      map.set(obj.id, 0);
    }
    this.countsByQuest.set(quest.id, map);
  }

  /**
   * Synchronizes COMPLETE_QUEST objectives (and optional countExistingInventoryOnAccept)
   * when a quest becomes ACTIVE.
   */
  public syncOnAccept(
    quest: QuestDefinition,
    statuses: ReadonlyMap<string, QuestStatus>,
    inventoryCountLookup: (itemId: string) => number,
  ): void {
    const objMap = this.ensureQuestMap(quest);
    for (const obj of quest.objectives) {
      if (obj.type === "COMPLETE_QUEST") {
        const targetStatus = statuses.get(obj.targetId);
        if (targetStatus === "COMPLETED" || targetStatus === "CLAIMED") {
          objMap.set(obj.id, obj.requiredCount);
        }
      } else if (obj.type === "COLLECT_ITEM" && obj.countExistingInventoryOnAccept) {
        const existing = Math.max(0, inventoryCountLookup(obj.targetId));
        objMap.set(obj.id, Math.min(obj.requiredCount, existing));
      } else {
        // Explicitly start at 0 so pre-existing items do NOT complete fresh COLLECT_ITEM quests
        objMap.set(obj.id, 0);
      }
    }
  }

  /**
   * Applies a single QuestEvent to an ACTIVE quest. Returns true if any objective count increased.
   */
  public applyEvent(quest: QuestDefinition, event: QuestEvent): boolean {
    const objMap = this.ensureQuestMap(quest);
    let changed = false;

    for (const obj of quest.objectives) {
      const current = objMap.get(obj.id) ?? 0;
      if (current >= obj.requiredCount) {
        continue;
      }

      let delta = 0;
      if (event.type === "NPC_INTERACT" && obj.type === "TALK_TO_NPC") {
        if (obj.targetId === event.npcId) {
          delta = 1;
        }
      } else if (event.type === "ENEMY_KILLED" && obj.type === "KILL_ENEMY") {
        if (
          obj.targetId === event.enemyPreset ||
          obj.targetId.toLowerCase() === event.enemyName.toLowerCase()
        ) {
          delta = 1;
        }
      } else if (event.type === "ENEMY_KILLED" && event.isBoss && obj.type === "DEFEAT_BOSS") {
        if (
          doesQuestEventMatchObjective(
            { type: obj.type, targetId: obj.targetId },
            {
              type: "DEFEAT_BOSS",
              targetId: event.enemyPreset,
            },
          )
        ) {
          delta = 1;
        }
      } else if (event.type === "ITEM_COLLECTED" && obj.type === "COLLECT_ITEM") {
        if (obj.targetId === event.itemId && event.quantityAdded > 0) {
          delta = event.quantityAdded;
        }
      } else if (event.type === "ZONE_ENTERED" && obj.type === "REACH_ZONE") {
        if (obj.targetId === event.zoneId) {
          delta = 1;
        }
      } else if (event.type === "QUEST_COMPLETED" && obj.type === "COMPLETE_QUEST") {
        if (obj.targetId === event.questId) {
          delta = 1;
        }
      } else if (event.type === "RESOURCE_GATHERED" && obj.type === "GATHER_RESOURCE") {
        if (
          doesQuestEventMatchObjective(
            { type: obj.type, targetId: obj.targetId },
            {
              type: "GATHER_RESOURCE",
              targetId: event.interactableId,
              secondaryTargetId: event.kind,
            },
          )
        ) {
          delta = 1;
        }
      } else if (event.type === "LOCATION_DISCOVERED" && obj.type === "DISCOVER_LOCATION") {
        if (
          doesQuestEventMatchObjective(
            { type: obj.type, targetId: obj.targetId },
            {
              type: "DISCOVER_LOCATION",
              targetId: event.interactableId,
              secondaryTargetId: event.kind,
            },
          )
        ) {
          delta = 1;
        }
      } else if (event.type === "DUNGEON_CLEARED" && obj.type === "CLEAR_DUNGEON") {
        if (
          doesQuestEventMatchObjective(
            { type: obj.type, targetId: obj.targetId },
            {
              type: "CLEAR_DUNGEON",
              targetId: event.dungeonId,
            },
          )
        ) {
          delta = 1;
        }
      }

      if (delta > 0) {
        const next = Math.min(obj.requiredCount, current + delta);
        if (next !== current) {
          objMap.set(obj.id, next);
          changed = true;
        }
      }
    }

    return changed;
  }

  public isQuestComplete(quest: QuestDefinition): boolean {
    const objMap = this.countsByQuest.get(quest.id);
    if (!objMap || quest.objectives.length === 0) {
      return false;
    }
    for (const obj of quest.objectives) {
      if ((objMap.get(obj.id) ?? 0) < obj.requiredCount) {
        return false;
      }
    }
    return true;
  }

  public getObjectiveSnapshots(quest: QuestDefinition): readonly QuestObjectiveProgressSnapshot[] {
    const objMap = this.ensureQuestMap(quest);
    return quest.objectives.map((obj) => {
      const current = Math.min(obj.requiredCount, objMap.get(obj.id) ?? 0);
      return {
        id: obj.id,
        type: obj.type,
        description: obj.description,
        targetId: obj.targetId,
        currentCount: current,
        requiredCount: obj.requiredCount,
        isCompleted: current >= obj.requiredCount,
      };
    });
  }

  public clear(): void {
    this.countsByQuest.clear();
  }

  public setObjectiveCount(quest: QuestDefinition, objectiveId: string, count: number): void {
    const objMap = this.ensureQuestMap(quest);
    const def = quest.objectives.find((o) => o.id === objectiveId);
    if (!def) {
      return;
    }
    objMap.set(objectiveId, Math.max(0, Math.min(def.requiredCount, Math.floor(count))));
  }

  private ensureQuestMap(quest: QuestDefinition): Map<string, number> {
    let map = this.countsByQuest.get(quest.id);
    if (!map) {
      map = new Map<string, number>();
      for (const obj of quest.objectives) {
        map.set(obj.id, 0);
      }
      this.countsByQuest.set(quest.id, map);
    }
    return map;
  }
}
