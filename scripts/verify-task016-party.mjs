/**
 * TASK 016 — PARTY & SOCIAL SYSTEM VERIFICATION SUITE (25 Mandatory Tests + Benchmarks + Chrome GPU E2E)
 *
 * Covers ALL 25 tests in Section X + ALL Performance benchmarks in Section XI:
 *  - Party Core (Create, Invite, Accept, Decline, Expire, Max 5, Single Party, Permissions, Transfer, Leave, Disband)
 *  - Party Reconnect, Leader Disconnect, 2-client & 5-client live HP/MP Sync
 *  - Private Party Chat (sanitization, isolation from outsiders, rate limit)
 *  - Anti-Spam & Anti-Duplicate Invitation + Forged Field Security
 *  - Party Dungeon (Leader start, Member join, Outsider block, Late-join block, Boss kill, Independent Double-Claim Protection)
 *  - Leak Check (20 Party lifecycle cycles + Chrome GPU E2E with 0 console/page errors & screenshots)
 *  - Benchmarks: 2 clients (1 Party), 5 clients (1 full Party), 10 clients (2 active Parties simultaneously)
 *
 * Usage: node scripts/verify-task016-party.mjs
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { Client as ColyseusClient } from "@colyseus/sdk";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, "..");

await import("../apps/realtime/dist/config/env.js");
const { prisma, disconnectDatabase } = await import("../packages/database/dist/index.js");
const { PartyManager } = await import("../apps/realtime/dist/party/PartyManager.js");
const {
  CLIENT_MESSAGE_TYPES,
  PARTY_CONSTANTS,
  REALTIME_ROOM_NAME,
  SERVER_EVENT_TYPES,
} = await import("../packages/shared/dist/index.js");

const API_URL = "http://localhost:3001";
const WS_URL = "ws://localhost:2567";
const RT_HTTP_URL = "http://localhost:2567";
const WEB_URL = "http://localhost:5173";
const CHROME_PATH = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const EVIDENCE_DIR = path.join(ROOT_DIR, "docs", "evidence", "task016");
const PROFILE_DIR = path.join(os.tmpdir(), `iro-chrome-task016-${Date.now()}`);

fs.mkdirSync(EVIDENCE_DIR, { recursive: true });

let passed = 0;
let failed = 0;
const results = [];
const benchmarks = [];
const createdUserIds = [];
const activeRooms = new Set();

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tag = Date.now().toString(36).slice(-5);

async function runTest(id, category, name, fn) {
  const t0 = Date.now();
  try {
    const detail = await fn();
    passed += 1;
    results.push({ id, category, name, status: "PASS", ms: Date.now() - t0, detail: detail ?? "" });
    console.log(`[PASS] #${String(id).padStart(2, "0")} [${category}] ${name}${detail ? ` — ${detail}` : ""}`);
  } catch (err) {
    failed += 1;
    const msg = err instanceof Error ? err.message : String(err);
    results.push({ id, category, name, status: "FAIL", ms: Date.now() - t0, detail: msg });
    console.error(`[FAIL] #${String(id).padStart(2, "0")} [${category}] ${name} — ${msg}`);
  }
}

async function apiJson(urlPath, { method = "GET", token, body } = {}) {
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${API_URL}${urlPath}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

async function createAccountAndChar(label, charName) {
  const email = `t16_${label}_${tag}@iro.test`;
  const username = `t16_${label}_${tag}`;
  const reg = await apiJson("/api/auth/register", {
    method: "POST",
    body: { email, username, password: "StrongPassword123!" },
  });
  assert.equal(reg.status, 201, `Register failed for ${username}: ${JSON.stringify(reg.data)}`);
  createdUserIds.push(reg.data.user.id);
  const ch = await apiJson("/api/characters", {
    method: "POST",
    token: reg.data.token,
    body: { name: charName, className: "Swordsman" },
  });
  assert.equal(ch.status, 201, `Create char failed for ${charName}: ${JSON.stringify(ch.data)}`);
  return {
    userId: reg.data.user.id,
    username,
    token: reg.data.token,
    character: ch.data.character,
  };
}

function createTrackedClient(account) {
  return {
    account,
    room: null,
    partyState: null,
    partyStateEvents: 0,
    invitations: [],
    resolvedInvitations: [],
    chatMessages: [],
    notifications: [],
    rejects: [],
    dungeonUpdates: [],
    async join() {
      const room = await new ColyseusClient(WS_URL).joinOrCreate(REALTIME_ROOM_NAME, {
        token: account.token,
        characterId: account.character.id,
      });
      this.room = room;
      activeRooms.add(room);

      for (const ev of Object.values(SERVER_EVENT_TYPES)) {
        room.onMessage(ev, () => {});
      }
      room.onMessage(SERVER_EVENT_TYPES.PARTY_STATE, (p) => {
        this.partyState = p;
        this.partyStateEvents += 1;
      });
      room.onMessage(SERVER_EVENT_TYPES.PARTY_INVITATION_RECEIVED, (inv) => {
        this.invitations.push(inv);
      });
      room.onMessage(SERVER_EVENT_TYPES.PARTY_INVITATION_RESOLVED, (r) => {
        this.resolvedInvitations.push(r);
      });
      room.onMessage(SERVER_EVENT_TYPES.PARTY_CHAT_MESSAGE, (m) => {
        this.chatMessages.push(m);
      });
      room.onMessage(SERVER_EVENT_TYPES.PARTY_NOTIFICATION, (n) => {
        this.notifications.push(n);
      });
      room.onMessage(SERVER_EVENT_TYPES.SERVER_REJECT, (r) => {
        this.rejects.push(r);
      });
      room.onMessage(SERVER_EVENT_TYPES.DUNGEON_UPDATE, (d) => {
        this.dungeonUpdates.push(d);
      });
      await sleep(120);
      return room;
    },
    async leave() {
      if (this.room) {
        activeRooms.delete(this.room);
        await this.room.leave(true).catch(() => {});
        this.room = null;
      }
    },
    lastReject() {
      return this.rejects[this.rejects.length - 1] ?? null;
    },
  };
}

async function walkTo(room, targetX, targetZ, startSeq, maxSteps = 220) {
  let seq = startSeq;
  for (let i = 0; i < maxSteps; i++) {
    const me = room.state.players.get(room.sessionId);
    if (!me) {
      await sleep(50);
      continue;
    }
    const dx = targetX - me.x;
    const dz = targetZ - me.z;
    const dist = Math.hypot(dx, dz);
    if (dist <= 1.35) {
      room.send(CLIENT_MESSAGE_TYPES.PLAYER_INPUT, {
        seq: ++seq,
        timestamp: Date.now(),
        moveX: 0,
        moveZ: 0,
        sprint: false,
        jump: false,
        facingYaw: Math.atan2(dx, dz),
      });
      await sleep(60);
      return seq;
    }
    room.send(CLIENT_MESSAGE_TYPES.PLAYER_INPUT, {
      seq: ++seq,
      timestamp: Date.now(),
      moveX: dx / dist,
      moveZ: dz / dist,
      sprint: true,
      jump: false,
    });
    await sleep(50);
  }
  return seq;
}

let chrome = null;
let cdpWs = null;

try {
  // Create 7 authenticated players: A, B, C, D, E (5-member party), F (6th player / overflow), O (outsider)
  const names = ["Kael", "Aria", "Sora", "Ren", "Yuki", "Vex", "Nox"];
  const accounts = [];
  for (let i = 0; i < names.length; i++) {
    accounts.push(await createAccountAndChar(`p${i}`, `${names[i]}_${tag}`));
  }
  const clients = accounts.map(createTrackedClient);
  const [cA, cB, cC, cD, cE, cF, cO] = clients;

  // Join all 7 into live WorldRoom
  for (const c of clients) {
    await c.join();
  }
  await sleep(180);

  // =========================================================================
  // #01 — Tạo Party thành công
  // =========================================================================
  await runTest(1, "Party/Core", "Tạo Party thành công", async () => {
    cA.room.send(CLIENT_MESSAGE_TYPES.PARTY_CREATE, {});
    await sleep(180);
    assert.ok(cA.partyState, "Leader A must receive PARTY_STATE");
    assert.equal(cA.partyState.leaderId, cA.account.character.id);
    assert.equal(cA.partyState.members.length, 1);
    assert.equal(cA.partyState.maxMembers, 5);
    assert.equal(cO.partyState, null, "Outsider must NOT receive Party A state");
    return `partyId=${cA.partyState.partyId}, leader=${cA.account.character.name}, members=1/5`;
  });

  // =========================================================================
  // #02 — Mời thành viên thành công + #18 Chống duplicate invitation
  // =========================================================================
  let inviteB = null;
  await runTest(2, "Party/Invite", "Mời thành viên thành công (hiển thị inviterName & expiresAt)", async () => {
    cA.room.send(CLIENT_MESSAGE_TYPES.PARTY_INVITE, { targetCharacterId: cB.account.character.id });
    await sleep(180);
    assert.equal(cB.invitations.length, 1);
    inviteB = cB.invitations[0];
    assert.equal(inviteB.inviterName, cA.account.character.name);
    assert.equal(inviteB.expiresAt - inviteB.createdAt, PARTY_CONSTANTS.INVITATION_TTL_MS);
    return `invId=${inviteB.invitationId}, inviter=${inviteB.inviterName}, ttl=${PARTY_CONSTANTS.INVITATION_TTL_MS}ms`;
  });

  await runTest(18, "Party/Security", "Chống duplicate invitation (mời trùng target đang pending)", async () => {
    const prevRejects = cA.rejects.length;
    cA.room.send(CLIENT_MESSAGE_TYPES.PARTY_INVITE, { targetCharacterId: cB.account.character.id });
    await sleep(160);
    assert.ok(cA.rejects.length > prevRejects);
    assert.equal(cA.lastReject().code, "INVITATION_ALREADY_PENDING");
    assert.equal(cB.invitations.length, 1, "Target B must still have strictly 1 pending invite");
    return `duplicate blocked with ${cA.lastReject().code}`;
  });

  // =========================================================================
  // #03 — Accept invitation (and verify cannot accept twice!)
  // =========================================================================
  await runTest(3, "Party/Core", "Accept invitation (và từ chối accept lần 2 idempotent)", async () => {
    cB.room.send(CLIENT_MESSAGE_TYPES.PARTY_ACCEPT, { invitationId: inviteB.invitationId });
    await sleep(180);
    assert.ok(cB.partyState);
    assert.equal(cB.partyState.partyId, cA.partyState.partyId);
    assert.equal(cA.partyState.members.length, 2);
    assert.equal(cB.partyState.members.length, 2);

    // Attempt 2nd accept on the same invitationId -> MUST reject
    const prevRej = cB.rejects.length;
    cB.room.send(CLIENT_MESSAGE_TYPES.PARTY_ACCEPT, { invitationId: inviteB.invitationId });
    await sleep(140);
    assert.ok(cB.rejects.length > prevRej);
    assert.equal(cB.lastReject().code, "INVITATION_NOT_FOUND");
    return `B joined (${cA.partyState.members.length}/5), 2nd accept rejected (${cB.lastReject().code})`;
  });

  // =========================================================================
  // #04 — Decline invitation + #17 Chống spam invitation
  // =========================================================================
  await runTest(4, "Party/Invite", "Decline invitation (không vào Party & xóa lời mời)", async () => {
    cA.room.send(CLIENT_MESSAGE_TYPES.PARTY_INVITE, { targetCharacterId: cC.account.character.id });
    await sleep(160);
    assert.equal(cC.invitations.length, 1);
    const invC = cC.invitations[0];
    cC.room.send(CLIENT_MESSAGE_TYPES.PARTY_DECLINE, { invitationId: invC.invitationId });
    await sleep(160);
    assert.equal(cC.partyState, null);
    assert.equal(cA.partyState.members.length, 2);
    assert.equal(cC.resolvedInvitations[0]?.status, "DECLINED");
    return `C declined ${invC.invitationId}, Party remains 2/5`;
  });

  await runTest(17, "Party/Security", "Chống spam invitation (per-target cooldown + burst rate limiter)", async () => {
    // Immediate re-invite to C within 5s cooldown -> INVITE_COOLDOWN
    const prevRej = cA.rejects.length;
    cA.room.send(CLIENT_MESSAGE_TYPES.PARTY_INVITE, { targetCharacterId: cC.account.character.id });
    await sleep(150);
    assert.ok(cA.rejects.length > prevRej);
    const code1 = cA.lastReject().code;
    assert.ok(code1 === "INVITE_COOLDOWN" || code1 === "RATE_LIMITED", `Expected cooldown/rate limit, got ${code1}`);

    // Burst 6 invites rapidly -> RATE_LIMITED
    let sawRateLimit = false;
    for (let i = 0; i < 6; i++) {
      cA.room.send(CLIENT_MESSAGE_TYPES.PARTY_INVITE, { targetCharacterId: cF.account.character.id });
    }
    await sleep(220);
    sawRateLimit = cA.rejects.some((r) => r.code === "RATE_LIMITED");
    assert.equal(sawRateLimit, true, "Burst invite spam must trigger RATE_LIMITED");
    // Decline F's pending invite if one got through so F is clean for Test #6
    if (cF.invitations.length > 0) {
      cF.room.send(CLIENT_MESSAGE_TYPES.PARTY_DECLINE, { invitationId: cF.invitations[0].invitationId });
      await sleep(120);
    }
    return `cooldown=${code1}, burstSpam=RATE_LIMITED`;
  });

  // =========================================================================
  // #05 — Invitation hết hạn (Unit + Live TTL check)
  // =========================================================================
  await runTest(5, "Party/Invite", "Invitation tự động hết hạn & từ chối accept sau TTL", async () => {
    const pm = new PartyManager({ invitationTtlMs: 120, inviteTargetCooldownMs: 50 });
    const fakeA = {
      sessionId: "sA", userId: "uA", characterId: "charA", authenticated: true, name: "A",
      mapId: "floor_01_aethelgard", zoneId: "STARTING_CITY", dungeonInstanceId: "",
      hp: 100, mp: 100, level: 1, isDead: false, disconnected: false, finalStats: { maxHp: 100, maxMp: 100 },
    };
    const fakeB = { ...fakeA, sessionId: "sB", userId: "uB", characterId: "charB", name: "B" };
    pm.createParty(fakeA, 1000);
    const invRes = pm.invitePlayer(fakeA, fakeB, 1000);
    assert.equal(invRes.ok, true);
    const expAccept = pm.acceptInvitation(fakeB, invRes.data.invitation.invitationId, 1150);
    assert.equal(expAccept.ok, false);
    assert.equal(expAccept.code, "INVITATION_EXPIRED");

    // Also verify tick() auto-expires and clears pending invitations
    const inv2 = pm.invitePlayer(fakeA, fakeB, 2000);
    assert.equal(inv2.ok, true);
    assert.equal(pm.getPendingInvitationCount(), 1);
    const tickRes = pm.tick(2200);
    assert.equal(tickRes.expiredInvitations.length, 1);
    assert.equal(pm.getPendingInvitationCount(), 0);
    pm.dispose();
    return `expired accept=INVITATION_EXPIRED, tick auto-pruned 1->0`;
  });

  // Wait for A's 10s invite rate window to reset cleanly before filling Party to 5 members
  await sleep(10_200);

  // =========================================================================
  // #06 — Không vượt quá 5 thành viên (fill A, B, C, D, E -> reject F!)
  // =========================================================================
  await runTest(6, "Party/Limits", "Không vượt quá 5 thành viên (5/5 OK, mời người thứ 6 bị chặn PARTY_FULL)", async () => {
    for (const member of [cC, cD, cE]) {
      const prevInv = member.invitations.length;
      cA.room.send(CLIENT_MESSAGE_TYPES.PARTY_INVITE, { targetCharacterId: member.account.character.id });
      await sleep(160);
      assert.ok(member.invitations.length > prevInv, `Expected invite for ${member.account.character.name}`);
      const inv = member.invitations[member.invitations.length - 1];
      member.room.send(CLIENT_MESSAGE_TYPES.PARTY_ACCEPT, { invitationId: inv.invitationId });
      await sleep(160);
    }
    assert.equal(cA.partyState.members.length, 5);

    // 6th player F cannot be invited -> PARTY_FULL
    const prevRej = cA.rejects.length;
    cA.room.send(CLIENT_MESSAGE_TYPES.PARTY_INVITE, { targetCharacterId: cF.account.character.id });
    await sleep(160);
    assert.ok(cA.rejects.length > prevRej);
    assert.equal(cA.lastReject().code, "PARTY_FULL");
    return `members=5/5, 6th player invite rejected (${cA.lastReject().code})`;
  });

  // =========================================================================
  // #07 — Không gia nhập hai Party
  // =========================================================================
  await runTest(7, "Party/Rules", "Không gia nhập hai Party (cả tạo mới lẫn mời từ Party khác)", async () => {
    const prevRejB = cB.rejects.length;
    cB.room.send(CLIENT_MESSAGE_TYPES.PARTY_CREATE, {});
    await sleep(150);
    assert.ok(cB.rejects.length > prevRejB);
    assert.equal(cB.lastReject().code, "ALREADY_IN_PARTY");

    // F creates Party 2 and tries inviting B (who is already in Party 1)
    cF.room.send(CLIENT_MESSAGE_TYPES.PARTY_CREATE, {});
    await sleep(150);
    assert.ok(cF.partyState);
    const prevRejF = cF.rejects.length;
    cF.room.send(CLIENT_MESSAGE_TYPES.PARTY_INVITE, { targetCharacterId: cB.account.character.id });
    await sleep(150);
    assert.ok(cF.rejects.length > prevRejF);
    assert.equal(cF.lastReject().code, "TARGET_ALREADY_IN_PARTY");
    cF.room.send(CLIENT_MESSAGE_TYPES.PARTY_DISBAND, {});
    await sleep(140);
    return `B create=${cB.lastReject().code}, F invite B=${cF.lastReject().code}`;
  });

  // =========================================================================
  // #08 — Không kick Leader trái phép + Anti-forge memberId/leaderId
  // =========================================================================
  await runTest(8, "Party/Security", "Không kick Leader trái phép, Leader không tự kick, chặn giả mạo memberId", async () => {
    // Non-leader B tries to kick Leader A -> NOT_PARTY_LEADER
    const rB0 = cB.rejects.length;
    cB.room.send(CLIENT_MESSAGE_TYPES.PARTY_KICK, { targetCharacterId: cA.account.character.id });
    await sleep(140);
    assert.ok(cB.rejects.length > rB0);
    assert.equal(cB.lastReject().code, "NOT_PARTY_LEADER");

    // Leader A tries to kick self -> CANNOT_KICK_SELF
    const rA0 = cA.rejects.length;
    cA.room.send(CLIENT_MESSAGE_TYPES.PARTY_KICK, { targetCharacterId: cA.account.character.id });
    await sleep(140);
    assert.ok(cA.rejects.length > rA0);
    assert.equal(cA.lastReject().code, "CANNOT_KICK_SELF");

    // Forged leaderId/memberId payload -> FORBIDDEN_CLIENT_FIELD
    const rB1 = cB.rejects.length;
    cB.room.send(CLIENT_MESSAGE_TYPES.PARTY_KICK, {
      targetCharacterId: cC.account.character.id,
      leaderId: cA.account.character.id,
    });
    await sleep(140);
    assert.ok(cB.rejects.length > rB1);
    assert.equal(cB.lastReject().code, "FORBIDDEN_CLIENT_FIELD");
    return `nonLeader=NOT_PARTY_LEADER, selfKick=CANNOT_KICK_SELF, forgedField=FORBIDDEN_CLIENT_FIELD`;
  });

  // =========================================================================
  // #15 & #16 — Party Chat hoạt động + Người ngoài không đọc được Party Chat
  // =========================================================================
  await runTest(15, "Party/Chat", "Party Chat hoạt động, sanitize XSS & gửi đầy đủ 5 thành viên", async () => {
    const rawMsg = "<script>alert(1)</script> Xin chào Party 5 người!";
    cA.room.send(CLIENT_MESSAGE_TYPES.PARTY_CHAT_SEND, { content: rawMsg });
    await sleep(180);
    for (const member of [cA, cB, cC, cD, cE]) {
      assert.equal(member.chatMessages.length, 1, `${member.account.character.name} must receive Party Chat`);
      assert.equal(member.chatMessages[0].senderName, cA.account.character.name);
      assert.ok(member.chatMessages[0].content.includes("&lt;script&gt;"), "HTML must be escaped");
      assert.ok(!member.chatMessages[0].content.includes("<script>"), "Raw <script> must never pass");
      assert.ok(member.chatMessages[0].timestamp > 0);
    }
    return `5/5 members received sanitized chat ("${cB.chatMessages[0].content.slice(0, 36)}...")`;
  });

  await runTest(16, "Party/Privacy", "Người ngoài không đọc được Party Chat & không nhận Party State", async () => {
    assert.equal(cO.chatMessages.length, 0, "Outsider O must receive ZERO Party Chat messages");
    assert.equal(cO.partyState, null, "Outsider O must receive ZERO Party A state");
    const rO0 = cO.rejects.length;
    cO.room.send(CLIENT_MESSAGE_TYPES.PARTY_CHAT_SEND, { content: "Hack chat" });
    await sleep(140);
    assert.ok(cO.rejects.length > rO0);
    assert.equal(cO.lastReject().code, "NOT_IN_PARTY");
    return `outsider chats=0, outsider state=null, unauthorized chat=${cO.lastReject().code}`;
  });

  // =========================================================================
  // #13 & #14 — Đồng bộ HP/MP thực tế giữa 2 clients & 5 clients!
  // =========================================================================
  await runTest(13, "Party/Sync", "Đồng bộ HP/MP giữa 2 clients trong Party (real combat damage)", async () => {
    // Move Player A to Outskirts wolf so wolf damages A OR A casts Crescent Slash (MP 100 -> 80) + wolf hits A
    let seqA = 1;
    // Cast skill slot 1 (Crescent Slash costs 20 MP -> immediately syncs MP 100->80 to all teammates!)
    cA.room.send(CLIENT_MESSAGE_TYPES.PLAYER_SKILL, {
      seq: seqA++,
      timestamp: Date.now(),
      slot: 1,
      facingYaw: 0,
    });
    await sleep(220);
    const aSeenByB = cB.partyState.members.find((m) => m.memberId === cA.account.character.id);
    assert.ok(aSeenByB);
    assert.ok(aSeenByB.mp < 100, `Expected B to see A's MP drop below 100, got ${aSeenByB.mp}`);

    // Now reposition A right beside a live Outskirts Forest Wolf so A takes REAL HP damage!
    await cA.leave();
    await sleep(300);
    const liveWolf = [...cB.room.state.enemies.values()].find(
      (e) => !e.dungeonInstanceId && e.hp > 0 && e.aiState !== "DEAD",
    );
    const wolfX = liveWolf ? liveWolf.x : 7.5;
    const wolfZ = liveWolf ? liveWolf.z : 49.6;
    await apiJson(`/api/characters/${cA.account.character.id}`, {
      method: "PATCH",
      token: cA.account.token,
      body: { zoneId: "OUTSKIRTS", posX: wolfX, posY: 0, posZ: wolfZ },
    });
    await cA.join();
    // Wait up to 4.5s for Forest Wolf melee hit to reduce A's HP < 100
    let syncedHpOnB = 100;
    for (let i = 0; i < 30; i++) {
      const m = cB.partyState?.members.find((x) => x.memberId === cA.account.character.id);
      if (m && m.hp < m.maxHp) {
        syncedHpOnB = m.hp;
        break;
      }
      await sleep(160);
    }
    assert.ok(syncedHpOnB < 100, `Expected B to observe A's real HP drop from Wolf, got ${syncedHpOnB}`);
    return `B observed A live HP=${syncedHpOnB}/100 & MP drop synced from server`;
  });

  await runTest(14, "Party/Sync", "Đồng bộ HP/MP giữa cả 5 clients cùng Party (0 bản sao trùng)", async () => {
    const snapshots = [cA, cB, cC, cD, cE].map((c) => {
      const mA = c.partyState?.members.find((m) => m.memberId === cA.account.character.id);
      return { name: c.account.character.name, count: c.partyState?.members.length ?? 0, aHp: mA?.hp ?? -1 };
    });
    for (const s of snapshots) {
      assert.equal(s.count, 5, `${s.name} must see 5 members`);
      assert.ok(s.aHp < 100 && s.aHp >= 0, `${s.name} must see A's reduced HP, got ${s.aHp}`);
    }
    return `all 5 clients synced: ${snapshots.map((s) => `${s.name}(HP_A=${s.aHp})`).join(", ")}`;
  });

  // =========================================================================
  // #12 & #22 — Reconnect thành viên & Không tạo duplicate member
  // =========================================================================
  await runTest(12, "Party/Reconnect", "Reconnect thành viên tự động khôi phục Party & isOnline (0 duplicate)", async () => {
    await cE.leave();
    await sleep(220);
    const eOffline = cA.partyState.members.find((m) => m.memberId === cE.account.character.id);
    assert.ok(eOffline, "Disconnected member E must remain in Party during grace window");
    assert.equal(eOffline.isOnline, false);

    await cE.join();
    await sleep(220);
    assert.ok(cE.partyState, "Reconnected E must receive PARTY_STATE automatically");
    assert.equal(cE.partyState.members.length, 5);
    const eOnline = cA.partyState.members.find((m) => m.memberId === cE.account.character.id);
    assert.equal(eOnline.isOnline, true);
    return `E offline->reconnected cleanly, Party=${cE.partyState.members.length}/5, isOnline=true`;
  });

  await runTest(22, "Party/Integrity", "Không tạo duplicate member sau reconnect & sync", async () => {
    const ids = cA.partyState.members.map((m) => m.memberId);
    assert.equal(new Set(ids).size, ids.length);
    assert.equal(ids.length, 5);
    return `5 unique memberIds verified (0 duplicates)`;
  });

  // =========================================================================
  // #09 — Transfer Leadership, #10 — Leader rời Party, #11 — Disband Party
  // =========================================================================
  await runTest(9, "Party/Core", "Transfer leadership (A -> B)", async () => {
    cA.room.send(CLIENT_MESSAGE_TYPES.PARTY_TRANSFER_LEADER, { targetCharacterId: cB.account.character.id });
    await sleep(180);
    assert.equal(cA.partyState.leaderId, cB.account.character.id);
    assert.equal(cB.partyState.leaderId, cB.account.character.id);
    return `new leader = ${cB.account.character.name}`;
  });

  await runTest(10, "Party/Core", "Leader rời Party -> tự động chuyển quyền Leader sang thành viên kế tiếp", async () => {
    cB.room.send(CLIENT_MESSAGE_TYPES.PARTY_LEAVE, {});
    await sleep(180);
    assert.equal(cB.partyState, null);
    assert.equal(cA.partyState.members.length, 4);
    assert.notEqual(cA.partyState.leaderId, cB.account.character.id);
    assert.ok(cA.partyState.members.some((m) => m.memberId === cA.partyState.leaderId && m.isLeader));
    return `B left, auto-promoted leaderId=${cA.partyState.leaderId.slice(0, 8)}, remaining=4/5`;
  });

  await runTest(11, "Party/Core", "Disband Party giải tán toàn bộ thành viên sạch sẽ", async () => {
    const currentLeaderClient = [cA, cC, cD, cE].find(
      (c) => c.account.character.id === cA.partyState.leaderId,
    );
    assert.ok(currentLeaderClient);
    currentLeaderClient.room.send(CLIENT_MESSAGE_TYPES.PARTY_DISBAND, {});
    await sleep(180);
    for (const c of [cA, cC, cD, cE]) {
      assert.equal(c.partyState, null, `${c.account.character.name} must have null partyState after disband`);
    }
    return `all 4 remaining members received PARTY_STATE=null`;
  });

  // =========================================================================
  // #19 & #20 — PARTY DUNGEON (Start, Join, Outsider Block, Late-Join Block, Boss Kill, Independent Double-Claim Protection)
  // =========================================================================
  // Task 020-C Dungeon Unlock prerequisite fixture: satisfy Q1 COMPLETED + Q6 ACTIVE for Party Dungeon testers
  for (const fighter of [cB, cC, cD, cF, cE]) {
    await prisma.characterQuest.upsert({
      where: {
        characterId_questId: {
          characterId: fighter.account.character.id,
          questId: "quest_welcome_aethelgard",
        },
      },
      update: { state: "COMPLETED" },
      create: {
        characterId: fighter.account.character.id,
        questId: "quest_welcome_aethelgard",
        state: "COMPLETED",
      },
    });
    await prisma.characterQuest.upsert({
      where: {
        characterId_questId: {
          characterId: fighter.account.character.id,
          questId: "quest_ancient_ruins_trial",
        },
      },
      update: { state: "ACTIVE" },
      create: {
        characterId: fighter.account.character.id,
        questId: "quest_ancient_ruins_trial",
        state: "ACTIVE",
      },
    });
  }

  // Equip starter gear on B, C, D, F via real PLAYER_ACTION API so a 4-member Party conquers Ancient Ruins cleanly!
  const starterGear = [
    "item_apprentice_sword",
    "item_novice_helmet",
    "item_novice_armor",
    "item_leather_gloves",
    "item_traveler_boots",
  ];
  for (const fighter of [cB, cC, cD, cF]) {
    await fighter.leave();
    for (const itemId of starterGear) {
      await apiJson(`/api/characters/${fighter.account.character.id}/equipment/equip`, {
        method: "POST",
        token: fighter.account.token,
        body: { itemId },
      });
    }
    await fighter.join();
  }
  await sleep(180);

  // Form fresh 5-member Party: B (Leader), C, D, F (enter Dungeon together!), E (stays outside to test late-join block!)
  cB.room.send(CLIENT_MESSAGE_TYPES.PARTY_CREATE, {});
  await sleep(140);
  for (const mem of [cC, cD, cF, cE]) {
    cB.room.send(CLIENT_MESSAGE_TYPES.PARTY_INVITE, { targetCharacterId: mem.account.character.id });
    await sleep(140);
    mem.room.send(CLIENT_MESSAGE_TYPES.PARTY_ACCEPT, { invitationId: mem.invitations[mem.invitations.length - 1].invitationId });
    await sleep(140);
  }

  let partyDungeonId = "";
  let bClaimId = "";
  let dClaimId = "";

  await runTest(19, "Party/Dungeon", "Party Dungeon: Leader start, Members join, Outsider blocked, Late-join blocked, 3 Waves + Boss clear", async () => {
    const fighters = [cB, cC, cD, cF];
    for (const f of fighters) f.dungeonUpdates.length = 0;

    // 1. Leader B starts Party Dungeon
    cB.room.send(CLIENT_MESSAGE_TYPES.PARTY_DUNGEON_START, {
      dungeonId: "dungeon_aethelgard_ancient_ruins",
    });
    await sleep(220);
    partyDungeonId = cB.room.state.players.get(cB.room.sessionId).dungeonInstanceId;
    assert.ok(partyDungeonId.startsWith("dng_pty_"), `Expected dng_pty_* instanceId, got ${partyDungeonId}`);
    assert.equal(cB.partyState.activeDungeonInstanceId, partyDungeonId);
    assert.equal(cB.partyState.dungeonJoinLocked, false);

    // 2. Outsider O tries joining -> MUST be rejected DUNGEON_NOT_IN_PARTY
    const rO0 = cO.rejects.length;
    cO.room.send(CLIENT_MESSAGE_TYPES.PARTY_DUNGEON_JOIN, { instanceId: partyDungeonId });
    await sleep(160);
    assert.ok(cO.rejects.length > rO0);
    assert.equal(cO.lastReject().code, "DUNGEON_NOT_IN_PARTY");

    // 3. Party members C, D, F join cleanly BEFORE combat starts
    for (const mem of [cC, cD, cF]) {
      mem.room.send(CLIENT_MESSAGE_TYPES.PARTY_DUNGEON_JOIN, { instanceId: partyDungeonId });
    }
    await sleep(240);
    for (const mem of fighters) {
      assert.equal(mem.room.state.players.get(mem.room.sessionId).dungeonInstanceId, partyDungeonId);
    }

    // 4. All 4 Party members fight through Waves 1->2->3 & Boss together!
    const moveSeqs = fighters.map(() => 50);
    const atkSeqs = fighters.map(() => 50);
    let lateJoinVerified = false;

    for (let wave = 1; wave <= 4; wave++) {
      for (let round = 0; round < 25; round++) {
        const aliveTargets = [...cB.room.state.enemies.values()].filter(
          (e) => e.dungeonInstanceId === partyDungeonId && e.hp > 0 && e.aiState !== "DEAD",
        );
        if (aliveTargets.length === 0) break;
        const target = aliveTargets[0];

        // Walk all living fighters to target in parallel (bounded steps)
        await Promise.all(
          fighters.map(async (f, idx) => {
            const pf = f.room.state.players.get(f.room.sessionId);
            if (!pf || pf.isDead) return;
            const offsetX = (idx - 1.5) * 0.55;
            moveSeqs[idx] = await walkTo(f.room, target.x + offsetX, target.z - 1.25, moveSeqs[idx], 75);
          }),
        );

        // Focus-fire target with Crescent Slash (slot 1) + Normal attacks
        for (let hit = 0; hit < 24; hit++) {
          const cur = cB.room.state.enemies.get(target.id);
          if (!cur || cur.hp <= 0 || cur.aiState === "DEAD") break;

          let livingCount = 0;
          for (let idx = 0; idx < fighters.length; idx++) {
            const f = fighters[idx];
            const pf = f.room.state.players.get(f.room.sessionId);
            if (!pf || pf.isDead) continue;
            livingCount += 1;
            const yaw = Math.atan2(cur.x - pf.x, cur.z - pf.z);
            if (hit % 4 === 0 && pf.mp >= 20) {
              f.room.send(CLIENT_MESSAGE_TYPES.PLAYER_SKILL, {
                seq: atkSeqs[idx]++,
                timestamp: Date.now(),
                slot: 1,
                facingYaw: yaw,
                targetEnemyId: cur.id,
              });
            } else {
              f.room.send(CLIENT_MESSAGE_TYPES.PLAYER_ATTACK, {
                seq: atkSeqs[idx]++,
                timestamp: Date.now(),
                facingYaw: yaw,
                targetEnemyId: cur.id,
              });
            }
          }
          if (livingCount === 0) break;
          await sleep(260);

          // Verify late join by E is strictly blocked once combat started!
          if (!lateJoinVerified) {
            lateJoinVerified = true;
            const rE0 = cE.rejects.length;
            cE.room.send(CLIENT_MESSAGE_TYPES.PARTY_DUNGEON_JOIN, { instanceId: partyDungeonId });
            await sleep(140);
            assert.ok(cE.rejects.length > rE0, "Late join by E after combat must be rejected");
            assert.equal(cE.lastReject().code, "DUNGEON_LATE_JOIN_FORBIDDEN");
          }
        }
        await sleep(180);
      }
      const dState = cB.room.state.dungeons.get(partyDungeonId);
      if (dState?.bossDefeated) break;
    }

    await sleep(400);
    const finalDungeon = cB.room.state.dungeons.get(partyDungeonId);
    assert.ok(finalDungeon && finalDungeon.bossDefeated, `Boss must be defeated by 4-player Party (state=${finalDungeon?.state}, wave=${finalDungeon?.currentWave}, bossHp=${finalDungeon?.bossHp})`);
    assert.equal(lateJoinVerified, true);

    const bComp = cB.dungeonUpdates.find((u) => u.type === "DUNGEON_COMPLETED");
    const dComp = cD.dungeonUpdates.find((u) => u.type === "DUNGEON_COMPLETED");
    assert.ok(bComp && dComp, "Both B and D must receive their personal DUNGEON_COMPLETED event");
    bClaimId = bComp.instanceId;
    dClaimId = dComp.instanceId;
    assert.notEqual(bClaimId, dClaimId, "Each party member must have a unique PG DungeonCompletion key");
    return `instance=${partyDungeonId}, 4-member clear, outsider=BLOCKED, lateJoin=BLOCKED, bossDefeated=true, keys=[${bClaimId.slice(-8)},${dClaimId.slice(-8)}]`;
  });

  await runTest(20, "Party/DungeonReward", "Phần thưởng Party Dungeon lưu PG cho từng thành viên & chống nhận 2 lần (409)", async () => {
    // Allow PersistenceQueue a brief moment to flush DUNGEON_COMPLETED into PostgreSQL
    await sleep(450);

    // Concurrent claim test for BOTH B and D (5 parallel requests each -> strictly 1x 200, 4x 409!)
    const claimB = await Promise.all(
      Array.from({ length: 5 }, () =>
        apiJson(`/api/characters/${cB.account.character.id}/dungeon/claim`, {
          method: "POST",
          token: cB.account.token,
          body: { instanceId: bClaimId },
        }),
      ),
    );
    const claimD = await Promise.all(
      Array.from({ length: 5 }, () =>
        apiJson(`/api/characters/${cD.account.character.id}/dungeon/claim`, {
          method: "POST",
          token: cD.account.token,
          body: { instanceId: dClaimId },
        }),
      ),
    );
    const b200 = claimB.filter((r) => r.status === 200).length;
    const b409 = claimB.filter((r) => r.status === 409).length;
    const d200 = claimD.filter((r) => r.status === 200).length;
    const d409 = claimD.filter((r) => r.status === 409).length;
    assert.equal(b200, 1, `Expected strictly 1x200 for B, got ${JSON.stringify(claimB.map((r) => r.status))}`);
    assert.equal(b409, 4);
    assert.equal(d200, 1, `Expected strictly 1x200 for D, got ${JSON.stringify(claimD.map((r) => r.status))}`);
    assert.equal(d409, 4);

    // Non-participant E cannot claim either B's or D's completion!
    const cheatE = await apiJson(`/api/characters/${cE.account.character.id}/dungeon/claim`, {
      method: "POST",
      token: cE.account.token,
      body: { instanceId: bClaimId },
    });
    assert.ok(cheatE.status === 403 || cheatE.status === 404 || cheatE.status === 409);

    cB.room.send(CLIENT_MESSAGE_TYPES.DUNGEON_EXIT, {});
    cC.room.send(CLIENT_MESSAGE_TYPES.DUNGEON_EXIT, {});
    cD.room.send(CLIENT_MESSAGE_TYPES.DUNGEON_EXIT, {});
    cF.room.send(CLIENT_MESSAGE_TYPES.DUNGEON_EXIT, {});
    await sleep(220);
    return `B claim=1x200/4x409, D claim=1x200/4x409, nonParticipantE=${cheatE.status}`;
  });

  // =========================================================================
  // #21 — Disconnect không crash Room
  // =========================================================================
  await runTest(21, "Party/Reliability", "Disconnect thành viên/Leader không làm crash Room", async () => {
    await cB.leave();
    await sleep(200);
    assert.ok(cD.room.state.players.has(cD.room.sessionId));
    const health = await fetch(`${RT_HTTP_URL}/health`).then((r) => r.json());
    assert.equal(health.status, "ok");
    // Leave cleanly before leak & benchmark phase
    for (const mem of [cC, cD, cF, cE]) {
      mem.room.send(CLIENT_MESSAGE_TYPES.PARTY_LEAVE, {});
    }
    await sleep(160);
    return `Leader B disconnected cleanly, D unaffected, realtime /health=ok`;
  });

  // =========================================================================
  // #23 — Không memory leak (20 Party lifecycle cycles + 0 orphan parties/invitations)
  // =========================================================================
  await runTest(23, "Party/LeakCheck", "20 chu kỳ Create/Invite/Accept/Chat/Disband -> 0 orphan parties & 0 leak", async () => {
    const pm = new PartyManager({ invitationTtlMs: 30000, inviteTargetCooldownMs: 0 });
    const mk = (id) => ({
      sessionId: `s_${id}`, userId: `u_${id}`, characterId: `c_${id}`, authenticated: true, name: `P${id}`,
      mapId: "floor_01_aethelgard", zoneId: "STARTING_CITY", dungeonInstanceId: "",
      hp: 100, mp: 100, level: 1, isDead: false, disconnected: false, finalStats: { maxHp: 100, maxMp: 100 },
    });
    const p1 = mk(1);
    const p2 = mk(2);
    for (let i = 0; i < 20; i++) {
      const cRes = pm.createParty(p1, 1000 + i * 100);
      assert.equal(cRes.ok, true);
      const iRes = pm.invitePlayer(p1, p2, 1010 + i * 100);
      assert.equal(iRes.ok, true);
      const aRes = pm.acceptInvitation(p2, iRes.data.invitation.invitationId, 1020 + i * 100);
      assert.equal(aRes.ok, true);
      const mRes = pm.createChatMessage(p1, `Cycle ${i}`, 1030 + i * 100);
      assert.equal(mRes.ok, true);
      const dRes = pm.disbandParty(p1);
      assert.equal(dRes.ok, true);
    }
    assert.equal(pm.getPartyCount(), 0);
    assert.equal(pm.getPendingInvitationCount(), 0);
    pm.dispose();
    return `20/20 lifecycle cycles clean: parties=0, pendingInvitations=0`;
  });

  // =========================================================================
  // #24 — Live Chrome GPU E2E (PartyHUD, Live Teammates, Invite, PartyChatBox, 0 Console Errors + Screenshots!)
  // =========================================================================
  for (const c of clients) {
    await c.leave();
  }
  await sleep(250);

  // Position A (Chrome browser), B (Aria), C (Sora) cleanly at Sanctuary Plaza
  await apiJson(`/api/characters/${cA.account.character.id}`, {
    method: "PATCH",
    token: cA.account.token,
    body: { zoneId: "STARTING_CITY", posX: 0, posY: 0, posZ: -7 },
  });
  await apiJson(`/api/characters/${cB.account.character.id}`, {
    method: "PATCH",
    token: cB.account.token,
    body: { zoneId: "STARTING_CITY", posX: 2.2, posY: 0, posZ: -4.5 },
  });
  await apiJson(`/api/characters/${cC.account.character.id}`, {
    method: "PATCH",
    token: cC.account.token,
    body: { zoneId: "STARTING_CITY", posX: -2.2, posY: 0, posZ: -4.5 },
  });

  await cB.join();
  await cC.join();
  await sleep(200);

  fs.rmSync(PROFILE_DIR, { recursive: true, force: true });
  fs.mkdirSync(PROFILE_DIR, { recursive: true });

  chrome = spawn(
    CHROME_PATH,
    [
      "--headless=new",
      "--use-gl=angle",
      "--use-angle=d3d11",
      "--enable-webgl",
      "--ignore-gpu-blocklist",
      "--no-first-run",
      "--no-default-browser-check",
      "--remote-debugging-port=9226",
      `--user-data-dir=${PROFILE_DIR}`,
      "--window-size=1280,800",
      "about:blank",
    ],
    { stdio: "ignore" },
  );

  let targetWsUrl = null;
  for (let i = 0; i < 40; i++) {
    try {
      const list = await fetch("http://127.0.0.1:9226/json").then((r) => r.json());
      const page = list.find((t) => t.type === "page");
      if (page?.webSocketDebuggerUrl) {
        targetWsUrl = page.webSocketDebuggerUrl;
        break;
      }
    } catch {}
    await sleep(250);
  }
  assert.ok(targetWsUrl, "Chrome CDP failed to start");

  let cdpMsgId = 0;
  const cdpPending = new Map();
  const consoleErrors = [];
  const pageErrors = [];

  cdpWs = new WebSocket(targetWsUrl);
  await new Promise((res, rej) => {
    cdpWs.addEventListener("open", res);
    cdpWs.addEventListener("error", rej);
  });
  cdpWs.addEventListener("message", (ev) => {
    const msg = JSON.parse(String(ev.data));
    if (msg.id && cdpPending.has(msg.id)) {
      const { resolve, reject } = cdpPending.get(msg.id);
      cdpPending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message));
      else resolve(msg.result);
    } else if (msg.method === "Runtime.exceptionThrown") {
      pageErrors.push(msg.params.exceptionDetails?.text || "Exception");
    } else if (msg.method === "Log.entryAdded" && msg.params.entry?.level === "error") {
      consoleErrors.push(msg.params.entry.text);
    }
  });

  const cdp = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = ++cdpMsgId;
      cdpPending.set(id, { resolve, reject });
      cdpWs.send(JSON.stringify({ id, method, params }));
    });
  const evalJS = async (expression) => {
    const res = await cdp("Runtime.evaluate", {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    if (res.exceptionDetails) {
      throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text);
    }
    return res.result?.value;
  };
  const capturePng = async (filename) => {
    const res = await cdp("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(path.join(EVIDENCE_DIR, filename), Buffer.from(res.data, "base64"));
  };

  await cdp("Page.enable");
  await cdp("Runtime.enable");
  await cdp("Log.enable");
  await cdp("Emulation.setDeviceMetricsOverride", {
    width: 1280,
    height: 800,
    deviceScaleFactor: 1,
    mobile: false,
  });

  await runTest(24, "Browser E2E/HUD", "Chrome GPU: PartyHUD (3/5), Invite UI, PartyChatBox, Member Menu & 0 console errors", async () => {
    await cdp("Page.navigate", { url: WEB_URL });
    for (let i = 0; i < 40; i++) {
      if (await evalJS(`Boolean(document.querySelector('[data-testid="login-identifier-input"]'))`)) break;
      await sleep(250);
    }

    await evalJS(`(() => {
      const set = (id, val) => {
        const el = document.querySelector('[data-testid="' + id + '"]');
        const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
        setter.call(el, val);
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
      };
      set('login-identifier-input', ${JSON.stringify(cA.account.username)});
      set('login-password-input', 'StrongPassword123!');
      document.querySelector('[data-testid="login-submit-btn"]').click();
    })()`);

    const enterBtn = `enter-world-btn-${cA.account.character.name}`;
    for (let i = 0; i < 40; i++) {
      if (await evalJS(`Boolean(document.querySelector('[data-testid="${enterBtn}"]'))`)) break;
      await sleep(250);
    }
    await evalJS(`document.querySelector('[data-testid="${enterBtn}"]').click()`);

    for (let i = 0; i < 60; i++) {
      const ok = await evalJS(`Boolean(window.__IRO_ENGINE__?.getAuthorityDiagnostics()?.mode === 'ONLINE' && document.querySelector('[data-testid="btn-create-party"]'))`);
      if (ok) break;
      await sleep(200);
    }
    await sleep(300);

    // First test incoming invitation popup: B creates a party and invites A (Chrome) -> capture invite popup!
    cB.room.send(CLIENT_MESSAGE_TYPES.PARTY_CREATE, {});
    await sleep(160);
    cB.room.send(CLIENT_MESSAGE_TYPES.PARTY_INVITE, { targetCharacterId: cA.account.character.id });
    await sleep(350);

    const hasInvitePopup = await evalJS(`Boolean(document.querySelector('[data-testid="btn-party-accept"]'))`);
    assert.equal(hasInvitePopup, true, "Chrome HUD must display incoming Party Invitation popup");
    await capturePng("01_party_invitation_popup.png");

    // Click Accept in Chrome UI -> joins B's party, then B invites C who accepts -> 3/5 Party!
    await evalJS(`document.querySelector('[data-testid="btn-party-accept"]').click()`);
    await sleep(250);
    cB.room.send(CLIENT_MESSAGE_TYPES.PARTY_INVITE, { targetCharacterId: cC.account.character.id });
    await sleep(180);
    cC.room.send(CLIENT_MESSAGE_TYPES.PARTY_ACCEPT, { invitationId: cC.invitations[cC.invitations.length - 1].invitationId });
    await sleep(250);

    // B transfers leadership to A (Chrome) so Chrome shows full Leader HUD + member action menu!
    cB.room.send(CLIENT_MESSAGE_TYPES.PARTY_TRANSFER_LEADER, { targetCharacterId: cA.account.character.id });
    await sleep(250);

    // Send live Party Chat messages from both B and Chrome UI!
    cB.room.send(CLIENT_MESSAGE_TYPES.PARTY_CHAT_SEND, { content: "Sẵn sàng đánh Boss Ancient Ruin Guardian!" });
    await sleep(160);
    await evalJS(`(() => {
      const input = document.querySelector('[data-testid="party-chat-input"]');
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
      setter.call(input, 'OK cả nhóm tập trung tại Sanctuary Plaza!');
      input.dispatchEvent(new Event('input', { bubbles: true }));
      document.querySelector('[data-testid="btn-party-chat-send"]').click();
    })()`);
    await sleep(250);

    // Click member Aria card to display Leader action menu (Transfer Leader / Kick)
    await evalJS(`document.querySelector('[data-testid="party-member-${cB.account.character.name}"]')?.click()`);
    await sleep(250);

    const uiCheck = await evalJS(`(() => {
      const st = window.__IRO_STORE__.getState();
      return {
        fps: st.telemetry.fps,
        memberCount: st.partyState?.members.length ?? 0,
        chatCount: st.partyChatMessages.length,
        hasMenu: Boolean(document.querySelector('[data-testid="party-member-menu-${cB.account.character.name}"]')),
      };
    })()`);

    assert.equal(uiCheck.memberCount, 3);
    assert.equal(uiCheck.chatCount, 2);
    assert.equal(uiCheck.hasMenu, true);

    await capturePng("02_party_hud_leader_chat_live.png");

    // Clean up browser party
    await evalJS(`document.querySelector('[data-testid="btn-party-disband"]')?.click()`);
    await sleep(200);

    assert.equal(consoleErrors.length, 0, `Console errors: ${JSON.stringify(consoleErrors)}`);
    assert.equal(pageErrors.length, 0, `Page errors: ${JSON.stringify(pageErrors)}`);
    return `fps=${uiCheck.fps}, members=3/5, chatMessages=2, leaderMenu=visible, consoleErrors=0, pageErrors=0`;
  });

  // Close Chrome before multi-client performance benchmarks
  try { cdpWs?.close(); } catch {}
  try { chrome?.kill(); } catch {}
  cdpWs = null;
  chrome = null;
  await cB.leave();
  await cC.leave();
  await sleep(300);

  // =========================================================================
  // #25 — Verify 5/5 workspace build artifacts exist
  // =========================================================================
  await runTest(25, "Build/Workspace", "Xác minh build artifacts toàn bộ 5 workspaces", async () => {
    const expected = [
      "packages/shared/dist/index.js",
      "packages/database/dist/index.js",
      "apps/api/dist/index.js",
      "apps/realtime/dist/index.js",
      "apps/web/dist/index.html",
    ];
    for (const rel of expected) {
      assert.equal(fs.existsSync(path.join(ROOT_DIR, rel)), true, `Missing build artifact: ${rel}`);
    }
    return `5/5 dist artifacts verified`;
  });

  // =========================================================================
  // SECTION XI — PERFORMANCE BENCHMARKS (2 clients, 5 clients, 10 clients / 2 active Parties)
  // =========================================================================
  async function runPartyBenchmark(label, clientCount, partyGroups) {
    const benchClients = [];
    for (let i = 0; i < clientCount; i++) {
      const acc = await createAccountAndChar(`bm_${label}_${i}`, `Bm${label}${i}_${tag}`);
      const c = createTrackedClient(acc);
      await c.join();
      benchClients.push(c);
    }

    // Form active Parties according to partyGroups (e.g., [[0,1]], [[0..4]], [[0..4], [5..9]])
    for (const group of partyGroups) {
      const leader = benchClients[group[0]];
      leader.room.send(CLIENT_MESSAGE_TYPES.PARTY_CREATE, {});
      await sleep(90);
      for (let k = 1; k < group.length; k++) {
        const mem = benchClients[group[k]];
        leader.room.send(CLIENT_MESSAGE_TYPES.PARTY_INVITE, { targetCharacterId: mem.account.character.id });
        await sleep(70);
        const inv = mem.invitations[mem.invitations.length - 1];
        if (inv) {
          mem.room.send(CLIENT_MESSAGE_TYPES.PARTY_ACCEPT, { invitationId: inv.invitationId });
          await sleep(70);
        }
      }
    }

    const tStart = Date.now();
    const rttSamples = [];
    let totalMsgsSent = 0;
    const seqs = new Array(clientCount).fill(1);

    for (const c of benchClients) {
      c.room.onMessage(SERVER_EVENT_TYPES.PONG, (p) => {
        if (typeof p?.clientTime === "number") rttSamples.push(Date.now() - p.clientTime);
      });
    }

    // Run 30 active ticks (1.5s) of concurrent movement + Party Chat + Skill MP updates + pings
    for (let tick = 0; tick < 30; tick++) {
      for (let i = 0; i < clientCount; i++) {
        const c = benchClients[i];
        c.room.send(CLIENT_MESSAGE_TYPES.PLAYER_INPUT, {
          seq: seqs[i]++,
          timestamp: Date.now(),
          moveX: Math.cos(tick * 0.2 + i),
          moveZ: Math.sin(tick * 0.2 + i),
          sprint: tick % 2 === 0,
          jump: false,
        });
        totalMsgsSent += 1;
        if (tick % 10 === 0) {
          c.room.send(CLIENT_MESSAGE_TYPES.PING, { clientTime: Date.now() });
          totalMsgsSent += 1;
        }
        if (tick === 15 && i % 5 === 0) {
          c.room.send(CLIENT_MESSAGE_TYPES.PARTY_CHAT_SEND, { content: `Bench msg from group ${i}` });
          totalMsgsSent += 1;
        }
      }
      await sleep(50);
    }

    const elapsedSec = Math.max(0.1, (Date.now() - tStart) / 1000);
    const metrics = await fetch(`${RT_HTTP_URL}/metrics`).then((r) => r.json());
    const roomM = metrics.rooms[0];
    const snapJson = JSON.stringify({
      players: [...benchClients[0].room.state.players.values()].map((p) => ({
        id: p.id, x: p.x, y: p.y, z: p.z, hp: p.hp, mp: p.mp, st: p.animState,
      })),
      party: benchClients[0].partyState,
    });
    const avgLatencyMs =
      rttSamples.length > 0
        ? Number((rttSamples.reduce((a, b) => a + b, 0) / rttSamples.length).toFixed(2))
        : 0;
    const row = {
      scenario: label,
      clients: clientCount,
      activeParties: partyGroups.length,
      avgTickMs: roomM.clock.avgTickMs,
      p95TickMs: roomM.clock.p95TickMs,
      maxTickMs: roomM.clock.maxTickMs,
      rssMb: metrics.memoryMb.rss,
      heapUsedMb: metrics.memoryMb.heapUsed,
      approxSnapshotBytes: Buffer.byteLength(snapJson, "utf8"),
      avgLatencyMs,
      msgsPerSec: Number((totalMsgsSent / elapsedSec).toFixed(1)),
    };
    benchmarks.push(row);

    // Cleanly disband & leave
    for (const group of partyGroups) {
      benchClients[group[0]].room.send(CLIENT_MESSAGE_TYPES.PARTY_DISBAND, {});
    }
    await sleep(100);
    for (const c of benchClients) {
      await c.leave();
    }
    await sleep(200);
    return row;
  }

  console.log("\n=== RUNNING SECTION XI PARTY PERFORMANCE BENCHMARKS ===");
  const b2 = await runPartyBenchmark("2c_1p", 2, [[0, 1]]);
  console.log("[BENCH] 2 clients (1 Party):", JSON.stringify(b2));
  const b5 = await runPartyBenchmark("5c_1p", 5, [[0, 1, 2, 3, 4]]);
  console.log("[BENCH] 5 clients (1 full Party):", JSON.stringify(b5));
  const b10 = await runPartyBenchmark("10c_2p", 10, [
    [0, 1, 2, 3, 4],
    [5, 6, 7, 8, 9],
  ]);
  console.log("[BENCH] 10 clients (2 active Parties):", JSON.stringify(b10));

  console.log("\n=== BENCHMARK TABLE JSON ===");
  console.log(JSON.stringify(benchmarks, null, 2));
} finally {
  for (const room of [...activeRooms]) {
    await room.leave(true).catch(() => {});
  }
  try { cdpWs?.close(); } catch {}
  try { chrome?.kill(); } catch {}
  await sleep(300);
  try { fs.rmSync(PROFILE_DIR, { recursive: true, force: true }); } catch {}
  if (createdUserIds.length > 0) {
    await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } }).catch(() => {});
  }
  await disconnectDatabase().catch(() => {});
}

console.log(`\n=== TASK 016 PARTY & SOCIAL SUITE SUMMARY: ${passed}/${passed + failed} PASSED (${failed} FAILED) ===`);
if (failed > 0) {
  process.exit(1);
}
