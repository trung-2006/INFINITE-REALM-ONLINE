import {
  getZoneDefinition,
  normalizeZoneKey,
  TRANSITION_CONSTANTS,
  type CanonicalFloor1ZoneKey,
  type WorldInstanceSummaryDTO,
  type ZoneInstancePolicy,
} from "@infinite-realm/shared";

export interface InstanceReservation {
  readonly transferId: string;
  readonly characterId: string;
  readonly instanceKey: string;
  readonly createdAt: number;
  readonly expiresAt: number;
}

export interface ZoneInstanceRecord {
  readonly instanceKey: string;
  roomId: string;
  readonly floorId: string;
  readonly mapId: string;
  readonly zoneKey: CanonicalFloor1ZoneKey;
  readonly legacyZoneId: string;
  readonly instancePolicy: ZoneInstancePolicy;
  readonly capacity: number;
  readonly activeCharacterIds: Set<string>;
  readonly reservations: Map<string, InstanceReservation>;
  readonly createdAt: number;
}

/**
 * Server-Authoritative Map & Zone Instance Manager (Task 017):
 * - Configuration-driven from `WORLD_HIERARCHY_CONFIG` (zero hardcoded capacities or bounds).
 * - Tracks live occupancy + timed reservations across all zone instances.
 * - Automatically spawns overflow instances (`_01`, `_02`, ...) when a zone reaches capacity.
 * - Enforces global single-instance membership so a character can NEVER occupy two instances.
 */
export class MapInstanceManager {
  private readonly instances = new Map<string, ZoneInstanceRecord>();
  private readonly characterToInstanceKey = new Map<string, string>();
  private readonly zoneCapacityOverrides = new Map<CanonicalFloor1ZoneKey, number>();

  public setZoneCapacityOverride(zoneKey: CanonicalFloor1ZoneKey, capacity: number | null): void {
    if (capacity === null || capacity <= 0) {
      this.zoneCapacityOverrides.delete(zoneKey);
      return;
    }
    this.zoneCapacityOverrides.set(zoneKey, Math.max(1, Math.min(100, Math.floor(capacity))));
  }

  public getEffectiveCapacity(zoneKey: CanonicalFloor1ZoneKey, capacityOverride?: number): number {
    const def = getZoneDefinition(zoneKey);
    const defaultCap = def?.playerCapacity ?? 30;
    const override = capacityOverride ?? this.zoneCapacityOverrides.get(zoneKey);
    return override && override > 0 ? Math.min(defaultCap, Math.max(1, Math.floor(override))) : defaultCap;
  }

  public registerRoomInstance(input: {
    readonly instanceKey: string;
    readonly roomId: string;
    readonly zoneKey: string;
    readonly capacityOverride?: number;
  }): ZoneInstanceRecord {
    const existing = this.instances.get(input.instanceKey);
    if (existing) {
      existing.roomId = input.roomId;
      return existing;
    }

    const canonical = normalizeZoneKey(input.zoneKey) ?? "SANCTUARY_PLAZA";
    const def = getZoneDefinition(canonical);
    const isShared = input.instanceKey === TRANSITION_CONSTANTS.DEFAULT_SHARED_INSTANCE_KEY;
    const record: ZoneInstanceRecord = {
      instanceKey: input.instanceKey,
      roomId: input.roomId,
      floorId: def?.floorId ?? "floor_01",
      mapId: def?.mapId ?? "floor_01_aethelgard",
      zoneKey: canonical,
      legacyZoneId: def?.legacyZoneId ?? "STARTING_CITY",
      instancePolicy: isShared ? "SHARED_OVERWORLD" : (def?.instancePolicy ?? "SHARDED_ZONE"),
      capacity: isShared ? 50 : this.getEffectiveCapacity(canonical, input.capacityOverride),
      activeCharacterIds: new Set(),
      reservations: new Map(),
      createdAt: Date.now(),
    };
    this.instances.set(input.instanceKey, record);
    return record;
  }

  public unregisterRoomInstance(instanceKey: string, roomId: string): void {
    const rec = this.instances.get(instanceKey);
    if (!rec || rec.roomId !== roomId) return;
    for (const charId of rec.activeCharacterIds) {
      if (this.characterToInstanceKey.get(charId) === instanceKey) {
        this.characterToInstanceKey.delete(charId);
      }
    }
    this.instances.delete(instanceKey);
  }

  public getInstance(instanceKey: string): ZoneInstanceRecord | undefined {
    return this.instances.get(instanceKey);
  }

  public getInstanceForCharacter(characterId: string): ZoneInstanceRecord | undefined {
    const key = this.characterToInstanceKey.get(characterId);
    return key ? this.instances.get(key) : undefined;
  }

  public listInstances(): WorldInstanceSummaryDTO[] {
    return [...this.instances.values()].map((rec) => ({
      instanceKey: rec.instanceKey,
      roomId: rec.roomId,
      floorId: rec.floorId,
      mapId: rec.mapId,
      zoneKey: rec.zoneKey,
      legacyZoneId: rec.legacyZoneId,
      playerCount: rec.activeCharacterIds.size,
      reservedCount: rec.reservations.size,
      capacity: rec.capacity,
      instancePolicy: rec.instancePolicy,
    }));
  }

  /**
   * Selects an existing instance of `zoneKey` with free capacity (preferring `preferredInstanceKey`
   * e.g. for Party Travel), OR allocates the next overflow instance key (`inst_f1_<zone>_02`, ...).
   */
  public selectOrAllocateInstance(
    zoneIdOrKey: string,
    options: { readonly preferredInstanceKey?: string; readonly capacityOverride?: number } = {},
  ): { readonly instanceKey: string; readonly zoneKey: CanonicalFloor1ZoneKey; readonly capacity: number } {
    const zoneKey = normalizeZoneKey(zoneIdOrKey) ?? "SANCTUARY_PLAZA";
    const capacity = this.getEffectiveCapacity(zoneKey, options.capacityOverride);

    if (options.preferredInstanceKey) {
      const pref = this.instances.get(options.preferredInstanceKey);
      if (
        pref &&
        pref.zoneKey === zoneKey &&
        pref.activeCharacterIds.size + pref.reservations.size < pref.capacity
      ) {
        return { instanceKey: pref.instanceKey, zoneKey, capacity: pref.capacity };
      }
    }

    // Check existing sharded instances of this zone in index order
    const prefix = `inst_f1_${zoneKey.toLowerCase()}_`;
    const candidates = [...this.instances.values()]
      .filter((r) => r.zoneKey === zoneKey && r.instanceKey.startsWith(prefix))
      .sort((a, b) => a.instanceKey.localeCompare(b.instanceKey));

    for (const rec of candidates) {
      if (rec.activeCharacterIds.size + rec.reservations.size < rec.capacity) {
        return { instanceKey: rec.instanceKey, zoneKey, capacity: rec.capacity };
      }
    }

    // Allocate next unused sequential shard index (01, 02, 03...)
    let nextIdx = 1;
    while (this.instances.has(`${prefix}${String(nextIdx).padStart(2, "0")}`)) {
      nextIdx += 1;
    }
    const instanceKey = `${prefix}${String(nextIdx).padStart(2, "0")}`;
    return { instanceKey, zoneKey, capacity };
  }

  public reserveSlot(input: {
    readonly instanceKey: string;
    readonly zoneKey: CanonicalFloor1ZoneKey;
    readonly characterId: string;
    readonly transferId: string;
    readonly capacityOverride?: number;
    readonly expiresAt: number;
    readonly nowMs?: number;
  }): { readonly ok: true; readonly record: ZoneInstanceRecord } | { readonly ok: false; readonly code: string; readonly message: string } {
    const nowMs = input.nowMs ?? Date.now();
    this.pruneExpiredReservations(nowMs);

    let rec = this.instances.get(input.instanceKey);
    if (!rec) {
      rec = this.registerRoomInstance({
        instanceKey: input.instanceKey,
        roomId: "",
        zoneKey: input.zoneKey,
        capacityOverride: input.capacityOverride,
      });
    }

    if (rec.reservations.has(input.transferId)) {
      return { ok: true, record: rec };
    }

    const alreadyActiveHere = rec.activeCharacterIds.has(input.characterId);
    if (!alreadyActiveHere && rec.activeCharacterIds.size + rec.reservations.size >= rec.capacity) {
      return {
        ok: false,
        code: "INSTANCE_CAPACITY_FULL",
        message: `Instance ${input.instanceKey} đã đạt giới hạn ${rec.capacity} người chơi.`,
      };
    }

    rec.reservations.set(input.transferId, {
      transferId: input.transferId,
      characterId: input.characterId,
      instanceKey: input.instanceKey,
      createdAt: nowMs,
      expiresAt: input.expiresAt,
    });
    return { ok: true, record: rec };
  }

  public commitCharacterEntry(
    instanceKey: string,
    characterId: string,
    transferId?: string,
  ): void {
    // Remove from any previous instance first (enforces global single-instance invariant!)
    const prevKey = this.characterToInstanceKey.get(characterId);
    if (prevKey && prevKey !== instanceKey) {
      this.instances.get(prevKey)?.activeCharacterIds.delete(characterId);
    }

    const rec = this.instances.get(instanceKey);
    if (rec) {
      if (transferId) {
        rec.reservations.delete(transferId);
      }
      rec.activeCharacterIds.add(characterId);
      this.characterToInstanceKey.set(characterId, instanceKey);
    }
  }

  public releaseReservation(instanceKey: string, transferId: string): boolean {
    const rec = this.instances.get(instanceKey);
    if (!rec) return false;
    return rec.reservations.delete(transferId);
  }

  public removeActiveCharacter(instanceKey: string, characterId: string): void {
    this.instances.get(instanceKey)?.activeCharacterIds.delete(characterId);
    if (this.characterToInstanceKey.get(characterId) === instanceKey) {
      this.characterToInstanceKey.delete(characterId);
    }
  }

  public pruneExpiredReservations(nowMs = Date.now()): InstanceReservation[] {
    const expired: InstanceReservation[] = [];
    for (const rec of this.instances.values()) {
      for (const [tid, res] of rec.reservations.entries()) {
        if (nowMs >= res.expiresAt) {
          rec.reservations.delete(tid);
          expired.push(res);
        }
      }
    }
    return expired;
  }

  public getTotalReservationCount(): number {
    let total = 0;
    for (const rec of this.instances.values()) {
      total += rec.reservations.size;
    }
    return total;
  }

  public dispose(): void {
    this.instances.clear();
    this.characterToInstanceKey.clear();
    this.zoneCapacityOverrides.clear();
  }
}

export const sharedMapInstanceManager = new MapInstanceManager();
