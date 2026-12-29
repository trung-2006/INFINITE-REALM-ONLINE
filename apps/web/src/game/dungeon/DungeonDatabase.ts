import { ANCIENT_RUIN_GUARDIAN_BOSS_CONFIG } from "./config/BossConfig";
import { DUNGEON_DEFINITIONS } from "./config/DungeonConfig";
import type { BossConfig } from "./types/Boss.types";
import type { DungeonDefinition } from "./types/Dungeon.types";

/**
 * Read-only registry for all Floor Dungeons and Boss definitions.
 */
export class DungeonDatabase {
  private readonly dungeonsById = new Map<string, DungeonDefinition>();
  private readonly dungeonsByPortalMarker = new Map<string, DungeonDefinition>();
  private readonly bossesById = new Map<string, BossConfig>();

  constructor(
    dungeons: readonly DungeonDefinition[] = DUNGEON_DEFINITIONS,
    bosses: readonly BossConfig[] = [ANCIENT_RUIN_GUARDIAN_BOSS_CONFIG],
  ) {
    for (const dungeon of dungeons) {
      this.dungeonsById.set(dungeon.id, dungeon);
      this.dungeonsByPortalMarker.set(dungeon.entryPortalMarkerId, dungeon);
    }
    for (const boss of bosses) {
      this.bossesById.set(boss.id, boss);
    }
  }

  public getDungeonById(id: string): DungeonDefinition | null {
    return this.dungeonsById.get(id) ?? null;
  }

  public getDungeonByPortalMarker(markerId: string): DungeonDefinition | null {
    return this.dungeonsByPortalMarker.get(markerId) ?? null;
  }

  public getAllDungeons(): readonly DungeonDefinition[] {
    return Array.from(this.dungeonsById.values());
  }

  public getBossById(id: string): BossConfig | null {
    return this.bossesById.get(id) ?? null;
  }
}
