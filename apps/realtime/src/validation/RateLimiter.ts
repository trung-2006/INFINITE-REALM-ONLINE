export interface RateLimitRule {
  readonly maxRequests: number;
  readonly windowMs: number;
}

export const DEFAULT_MESSAGE_RATE_LIMITS: Readonly<Record<string, RateLimitRule>> = {
  player_input: { maxRequests: 45, windowMs: 1000 },
  player_attack: { maxRequests: 8, windowMs: 1000 },
  player_skill: { maxRequests: 6, windowMs: 1000 },
  loot_pickup: { maxRequests: 10, windowMs: 1000 },
  npc_interact: { maxRequests: 5, windowMs: 1000 },
  dungeon_enter: { maxRequests: 4, windowMs: 5000 },
  dungeon_exit: { maxRequests: 4, windowMs: 5000 },
  player_respawn: { maxRequests: 3, windowMs: 5000 },
  // Task 016 — Party & Social rate limits (anti-spam)
  party_create: { maxRequests: 4, windowMs: 10000 },
  party_invite: { maxRequests: 5, windowMs: 10000 },
  party_accept: { maxRequests: 6, windowMs: 5000 },
  party_decline: { maxRequests: 6, windowMs: 5000 },
  party_leave: { maxRequests: 4, windowMs: 5000 },
  party_kick: { maxRequests: 6, windowMs: 10000 },
  party_transfer_leader: { maxRequests: 4, windowMs: 10000 },
  party_disband: { maxRequests: 4, windowMs: 10000 },
  party_chat_send: { maxRequests: 5, windowMs: 4000 },
  party_dungeon_start: { maxRequests: 3, windowMs: 5000 },
  party_dungeon_join: { maxRequests: 4, windowMs: 5000 },
  // Task 017 — Map Transition & Party Travel rate limits
  map_transition_request: { maxRequests: 4, windowMs: 5000 },
  map_transfer_ack: { maxRequests: 6, windowMs: 5000 },
  party_travel_request: { maxRequests: 3, windowMs: 10000 },
  party_travel_respond: { maxRequests: 6, windowMs: 5000 },
  // Task 018 — Guild Realtime rate limits
  guild_chat_send: { maxRequests: 5, windowMs: 4000 },
  guild_sync_request: { maxRequests: 6, windowMs: 5000 },
  // Task 019-B-HF — Dedicated Equipment Sync rate limit (isolated from Guild bucket)
  equipment_sync_request: { maxRequests: 10, windowMs: 5000 },
  // Task 019-I — World Interaction & Exploration rate limits
  world_interact_start: { maxRequests: 8, windowMs: 5000 },
  world_interact_complete: { maxRequests: 8, windowMs: 5000 },
  world_discovery_sync_request: { maxRequests: 6, windowMs: 5000 },
  // Task 020-B — Dedicated Character/Quest State Sync rate limit
  character_state_sync_request: { maxRequests: 10, windowMs: 5000 },
  // Task 020-D-PRE — Authoritative Consumable & Attribute Allocation rate limits
  use_consumable: { maxRequests: 8, windowMs: 3000 },
  allocate_attribute: { maxRequests: 15, windowMs: 5000 },
  // Task 020-D-PRE-HF3 — Authoritative Online Equipment rate limits
  equip_item: { maxRequests: 10, windowMs: 5000 },
  unequip_slot: { maxRequests: 10, windowMs: 5000 },
  default: { maxRequests: 25, windowMs: 1000 },
};

/**
 * Per-client sliding-window message rate limiter protecting Colyseus simulation from spam/DoS.
 */
export class MessageRateLimiter {
  private readonly buckets = new Map<string, number[]>();

  public allow(sessionId: string, messageType: string, nowMs = Date.now()): boolean {
    const rule = DEFAULT_MESSAGE_RATE_LIMITS[messageType] ?? DEFAULT_MESSAGE_RATE_LIMITS.default!;
    const key = `${sessionId}:${messageType}`;
    const timestamps = this.buckets.get(key) ?? [];
    const cutoff = nowMs - rule.windowMs;

    let writeIdx = 0;
    for (let i = 0; i < timestamps.length; i++) {
      const ts = timestamps[i]!;
      if (ts > cutoff) {
        timestamps[writeIdx++] = ts;
      }
    }
    timestamps.length = writeIdx;

    if (timestamps.length >= rule.maxRequests) {
      this.buckets.set(key, timestamps);
      return false;
    }

    timestamps.push(nowMs);
    this.buckets.set(key, timestamps);
    return true;
  }

  public clearSession(sessionId: string): void {
    const prefix = `${sessionId}:`;
    for (const key of this.buckets.keys()) {
      if (key.startsWith(prefix)) {
        this.buckets.delete(key);
      }
    }
  }
}
