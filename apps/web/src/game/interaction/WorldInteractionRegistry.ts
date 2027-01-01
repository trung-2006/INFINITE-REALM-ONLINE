import {
  getWorldInteractableById,
  getWorldInteractablesForMap,
  type WorldInteractableDefinition,
} from "@infinite-realm/shared";

/**
 * Reusable 100-Floor World Interaction Registry.
 * Delegates to @infinite-realm/shared so client & server share one single source of truth.
 */
export class WorldInteractionRegistry {
  public getForMap(mapId: string): readonly WorldInteractableDefinition[] {
    return getWorldInteractablesForMap(mapId);
  }

  public getById(id: string): WorldInteractableDefinition | null {
    return getWorldInteractableById(id);
  }
}

export const DEFAULT_WORLD_INTERACTION_REGISTRY = new WorldInteractionRegistry();
