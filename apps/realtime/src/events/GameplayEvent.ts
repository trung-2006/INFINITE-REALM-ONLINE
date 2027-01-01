import type {
  ServerBossTelegraphEventDTO,
  ServerCombatHitEventDTO,
  ServerSkillCastEventDTO,
} from "@infinite-realm/shared";

export type GameplayEvent =
  | {
      readonly type: "COMBAT_HIT";
      readonly eventId: string;
      readonly dungeonInstanceId: string;
      readonly payload: ServerCombatHitEventDTO;
    }
  | {
      readonly type: "SKILL_CAST";
      readonly eventId: string;
      readonly dungeonInstanceId: string;
      readonly payload: ServerSkillCastEventDTO;
    }
  | {
      readonly type: "BOSS_TELEGRAPH";
      readonly eventId: string;
      readonly dungeonInstanceId: string;
      readonly payload: ServerBossTelegraphEventDTO;
    }
  | {
      readonly type: "ENEMY_KILLED";
      readonly eventId: string;
      readonly killerSessionId: string;
      readonly killerCharacterId: string;
      readonly killerAuthenticated: boolean;
      readonly enemyId: string;
      readonly enemyPreset: string;
      readonly enemyName: string;
      readonly expReward: number;
      readonly x: number;
      readonly z: number;
      readonly dungeonInstanceId: string;
      readonly isBoss: boolean;
      readonly timestamp: number;
    }
  | {
      readonly type: "LOOT_SPAWNED";
      readonly eventId: string;
      readonly dropId: string;
      readonly itemId: string;
      readonly itemName: string;
      readonly quantity: number;
      readonly x: number;
      readonly z: number;
      readonly ownerCharacterId: string;
      readonly dungeonInstanceId: string;
      readonly timestamp: number;
    }
  | {
      readonly type: "LOOT_CLAIMED";
      readonly eventId: string;
      readonly dropId: string;
      readonly claimerSessionId: string;
      readonly claimerCharacterId: string;
      readonly claimerAuthenticated: boolean;
      readonly itemId: string;
      readonly itemName: string;
      readonly quantity: number;
      readonly dungeonInstanceId: string;
      readonly timestamp: number;
    }
  | {
      readonly type: "NPC_INTERACT";
      readonly eventId: string;
      readonly sessionId: string;
      readonly characterId: string;
      readonly authenticated: boolean;
      readonly npcId: string;
      readonly timestamp: number;
    }
  | {
      readonly type: "DUNGEON_STARTED";
      readonly eventId: string;
      readonly sessionId: string;
      readonly characterId: string;
      readonly authenticated: boolean;
      readonly instanceId: string;
      readonly dungeonId: string;
      readonly timestamp: number;
    }
  | {
      readonly type: "DUNGEON_WAVE_CLEARED";
      readonly eventId: string;
      readonly characterId: string;
      readonly authenticated: boolean;
      readonly instanceId: string;
      readonly waveNumber: number;
      readonly unlockedGateId?: string;
      readonly timestamp: number;
    }
  | {
      readonly type: "DUNGEON_BOSS_DEFEATED";
      readonly eventId: string;
      readonly simulationInstanceId: string;
      readonly dungeonId: string;
      readonly isPartyRun: boolean;
      readonly participants: readonly {
        readonly characterId: string;
        readonly dbInstanceId: string;
      }[];
      readonly timestamp: number;
    }
  | {
      readonly type: "DUNGEON_COMPLETED";
      readonly eventId: string;
      readonly characterId: string;
      readonly authenticated: boolean;
      readonly instanceId: string;
      readonly simulationInstanceId?: string;
      readonly dungeonId: string;
      readonly completionTimeSeconds: number;
      readonly timestamp: number;
    }
  | {
      readonly type: "DUNGEON_EXITED";
      readonly eventId: string;
      readonly characterId: string;
      readonly authenticated: boolean;
      readonly instanceId: string;
      readonly simulationInstanceId?: string;
      readonly instanceClosed?: boolean;
      readonly timestamp: number;
    }
  | {
      readonly type: "PLAYER_DIED";
      readonly eventId: string;
      readonly sessionId: string;
      readonly characterId: string;
      readonly killerName: string;
      readonly timestamp: number;
    }
  | {
      readonly type: "PLAYER_CHECKPOINT";
      readonly eventId: string;
      readonly characterId: string;
      readonly authenticated: boolean;
      readonly mapId: string;
      readonly zoneId: string;
      readonly x: number;
      readonly y: number;
      readonly z: number;
      readonly rotY: number;
      readonly currentHp: number;
      readonly currentMp: number;
      readonly timestamp: number;
    };
