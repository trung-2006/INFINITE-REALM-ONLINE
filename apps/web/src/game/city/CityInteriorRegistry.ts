import type { CityInteriorSlot } from "./CityTypes";

/**
 * Registry of enterable building doorways & future interior instance seams.
 * Keeps doorways unobstructed and prepares clean hooks for interior transitions.
 */
export class CityInteriorRegistry {
  private readonly slots = new Map<string, CityInteriorSlot>();

  constructor(initialSlots: readonly CityInteriorSlot[] = []) {
    for (const slot of initialSlots) {
      this.slots.set(slot.id, slot);
    }
  }

  public getAll(): readonly CityInteriorSlot[] {
    return Array.from(this.slots.values());
  }

  public getById(id: string): CityInteriorSlot | null {
    return this.slots.get(id) ?? null;
  }

  public getCount(): number {
    return this.slots.size;
  }

  public findNearest(x: number, z: number, maxRadius = 3.5): CityInteriorSlot | null {
    let best: CityInteriorSlot | null = null;
    let bestDist = maxRadius;
    for (const slot of this.slots.values()) {
      const d = Math.hypot(slot.doorX - x, slot.doorZ - z);
      if (d <= bestDist) {
        bestDist = d;
        best = slot;
      }
    }
    return best;
  }
}
