import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { performance } from "node:perf_hooks";
import { Client as ColyseusClient } from "@colyseus/sdk";

await import("../apps/realtime/dist/config/env.js");
const { prisma, disconnectDatabase } = await import("../packages/database/dist/index.js");

const CHROME_PATH = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const PROFILE_DIR = path.join(os.tmpdir(), "iro-task018-chrome-profile");

const API_BASE = "http://localhost:3001";
const RT_HTTP = "http://localhost:2567";
const RT_WS = "ws://localhost:2567";
const WEB_URL = "http://localhost:5173";
const ROOT_DIR = "C:\\Projects\\INFINITE-REALM-ONLINE";
const EVIDENCE_DIR = path.join(ROOT_DIR, "docs", "evidence", "task018");
fs.mkdirSync(EVIDENCE_DIR, { recursive: true });

const RUN_TAG = `g18_${Date.now().toString(36).slice(-5)}`;
const results = [];
const createdUserIds = [];
const createdGuildIds = [];

function record(id, name, pass, detail) {
  results.push({ id, name, pass: Boolean(pass), detail: String(detail) });
  console.log(`${pass ? "PASS" : "FAIL"} [${id}] ${name} — ${detail}`);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitFor(predicate, timeoutMs = 6000, intervalMs = 60) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const val = await predicate();
    if (val) return val;
    await sleep(intervalMs);
  }
  return null;
}

async function apiJson(urlPath, { method = "GET", token = null, body = undefined, base = API_BASE } = {}) {
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  const t0 = performance.now();
  const res = await fetch(`${base}${urlPath}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const ms = performance.now() - t0;
  const data = await res.json().catch(() => ({}));
  return { status: res.status, ok: res.ok, data, ms };
}

async function createAccountAndChar(suffix, base = API_BASE) {
  const username = `${RUN_TAG}_${suffix}`;
  const email = `${username}@test.iro.local`;
  const password = "GuildPassword123!";
  const reg = await apiJson("/api/auth/register", {
    method: "POST",
    body: { email, username, password },
    base,
  });
  if (!reg.ok) {
    throw new Error(`Register ${username} failed: ${reg.status} ${JSON.stringify(reg.data)}`);
  }
  createdUserIds.push(reg.data.user.id);
  const token = reg.data.token;
  const charName = `G${RUN_TAG.slice(-4)}_${suffix}`.slice(0, 20);
  const ch = await apiJson("/api/characters", {
    method: "POST",
    token,
    body: { name: charName, className: "Swordsman" },
    base,
  });
  if (!ch.ok) {
    throw new Error(`Create char ${charName} failed: ${ch.status} ${JSON.stringify(ch.data)}`);
  }
  return {
    userId: reg.data.user.id,
    username,
    email,
    password,
    token,
    charId: ch.data.character.id,
    charName: ch.data.character.name,
  };
}

async function connectRealtime(user, { instanceKey, zoneKey, wsUrl = RT_WS } = {}) {
  const client = new ColyseusClient(wsUrl);
  const room = await client.joinOrCreate("world", {
    token: user.token,
    characterId: user.charId,
    ...(instanceKey ? { instanceKey } : {}),
    ...(zoneKey ? { zoneKey } : {}),
  });
  const inbox = {
    guildChat: [],
    guildPresence: [],
    guildEvents: [],
    partyChat: [],
    partyStates: [],
    partyInvites: [],
    rejects: [],
    transferReady: [],
    transferComplete: [],
  };
  room.onMessage("guild_chat_message", (m) => inbox.guildChat.push({ ...m, recvAt: performance.now() }));
  room.onMessage("guild_presence_sync", (p) => inbox.guildPresence.push(p));
  room.onMessage("guild_event", (e) => inbox.guildEvents.push(e));
  room.onMessage("party_chat_message", (m) => inbox.partyChat.push(m));
  room.onMessage("party_state", (s) => inbox.partyStates.push(s));
  room.onMessage("party_invitation_received", (i) => inbox.partyInvites.push(i));
  room.onMessage("server_reject", (r) => inbox.rejects.push(r));
  room.onMessage("map_transfer_ready", (t) => inbox.transferReady.push(t));
  room.onMessage("map_transfer_complete", (c) => inbox.transferComplete.push(c));
  room.onMessage("party_notification", () => {});
  room.onMessage("party_invitation_resolved", () => {});
  room.onMessage("party_travel_invite", () => {});
  room.onMessage("party_travel_resolved", () => {});
  room.onMessage("combat_hit", () => {});
  room.onMessage("enemy_died", () => {});
  room.onMessage("skill_cast", () => {});
  room.onMessage("loot_spawned", () => {});
  room.onMessage("loot_claimed", () => {});
  room.onMessage("dungeon_update", () => {});
  room.onMessage("progression_sync", () => {});
  room.onMessage("pong", () => {});
  return { client, room, inbox };
}

async function spawnServerProcess(scriptRelPath, envOverrides, healthUrl) {
  const child = spawn(process.execPath, [path.join(ROOT_DIR, scriptRelPath)], {
    cwd: ROOT_DIR,
    env: { ...process.env, ...envOverrides },
    stdio: ["ignore", "pipe", "pipe"],
  });
  const ok = await waitFor(async () => {
    try {
      const r = await fetch(healthUrl);
      return r.ok;
    } catch {
      return false;
    }
  }, 12000, 150);
  if (!ok) {
    child.kill("SIGKILL");
    throw new Error(`Child server ${scriptRelPath} failed to become healthy at ${healthUrl}`);
  }
  return child;
}

async function stopChildProcess(child) {
  if (!child || child.exitCode !== null) return;
  child.kill("SIGTERM");
  const exited = await waitFor(() => child.exitCode !== null, 4000, 100);
  if (!exited) {
    child.kill("SIGKILL");
    await sleep(250);
  }
}

function percentile(values, p) {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return Number(sorted[idx].toFixed(2));
}

function avg(values) {
  if (values.length === 0) return 0;
  return Number((values.reduce((a, b) => a + b, 0) / values.length).toFixed(2));
}

async function main() {
  console.log(`\n=== TASK 018 GUILD SYSTEM VERIFICATION (${RUN_TAG}) ===\n`);

  // Verify live services are ready
  const apiH = await apiJson("/api/health");
  const rtH = await fetch(`${RT_HTTP}/health`).then((r) => r.json());
  console.log(`Live API: ${apiH.status} | Live Realtime: ${rtH.status}`);

  // Create core test accounts & characters
  const uLeader = await createAccountAndChar("ldr");
  const uVice = await createAccountAndChar("vic");
  const uMember = await createAccountAndChar("mem");
  const uDecline = await createAccountAndChar("dec");
  const uOutsider = await createAccountAndChar("out");
  const uGuild2 = await createAccountAndChar("g2l");

  const guildName1 = `Aether Order ${RUN_TAG.slice(-4)}`;
  const guildName2 = `Crimson Fang ${RUN_TAG.slice(-4)}`;

  // ---------------------------------------------------------
  // T01: Create Guild
  // ---------------------------------------------------------
  const c1 = await apiJson("/api/guilds", {
    method: "POST",
    token: uLeader.token,
    body: {
      characterId: uLeader.charId,
      name: guildName1,
      description: "First Floor Guild of Aethelgard",
      emblem: "golden_crown",
    },
  });
  const g1 = c1.data.guild;
  if (g1?.guildId) createdGuildIds.push(g1.guildId);
  record(
    "T01",
    "Create Guild (PostgreSQL persistent)",
    c1.status === 201 &&
      g1?.name === guildName1 &&
      g1?.leaderId === uLeader.charId &&
      g1?.memberCount === 1 &&
      g1?.level === 1 &&
      g1?.experience === 0 &&
      g1?.myRank === "GUILD_LEADER",
    `status=${c1.status}, guildId=${g1?.guildId}, members=${g1?.memberCount}, latency=${c1.ms.toFixed(1)}ms`,
  );

  // ---------------------------------------------------------
  // T02: Duplicate Guild Name (case/whitespace normalized)
  // ---------------------------------------------------------
  const cDup = await apiJson("/api/guilds", {
    method: "POST",
    token: uVice.token,
    body: {
      characterId: uVice.charId,
      name: `  ${guildName1.toUpperCase()}  `,
    },
  });
  record(
    "T02",
    "Duplicate Guild Name rejected",
    cDup.status === 409 && cDup.data.error === "GUILD_NAME_TAKEN",
    `status=${cDup.status}, error=${cDup.data.error}`,
  );

  // ---------------------------------------------------------
  // T03: Create Guild while already in a Guild
  // ---------------------------------------------------------
  const cAlready = await apiJson("/api/guilds", {
    method: "POST",
    token: uLeader.token,
    body: {
      characterId: uLeader.charId,
      name: `Second Attempt ${RUN_TAG.slice(-4)}`,
    },
  });
  record(
    "T03",
    "Create Guild while already in Guild rejected",
    cAlready.status === 409 && cAlready.data.error === "ALREADY_IN_GUILD",
    `status=${cAlready.status}, error=${cAlready.data.error}`,
  );

  // Create Guild 2 for isolation & race tests
  const c2 = await apiJson("/api/guilds", {
    method: "POST",
    token: uGuild2.token,
    body: {
      characterId: uGuild2.charId,
      name: guildName2,
      description: "Rival Guild for Isolation Tests",
      emblem: "crimson_blade",
    },
  });
  const g2 = c2.data.guild;
  if (g2?.guildId) createdGuildIds.push(g2.guildId);

  // ---------------------------------------------------------
  // T04: Invite Player to Guild
  // ---------------------------------------------------------
  const invVice = await apiJson("/api/guilds/invitations", {
    method: "POST",
    token: uLeader.token,
    body: {
      characterId: uLeader.charId,
      targetName: uVice.charName,
    },
  });
  record(
    "T04",
    "Invite Player to Guild",
    invVice.status === 201 && invVice.data.invitation?.status === "PENDING",
    `status=${invVice.status}, invitationId=${invVice.data.invitation?.invitationId}`,
  );

  // ---------------------------------------------------------
  // T05: Invite Player already in Guild rejected
  // ---------------------------------------------------------
  const invAlreadyInG = await apiJson("/api/guilds/invitations", {
    method: "POST",
    token: uLeader.token,
    body: {
      characterId: uLeader.charId,
      targetCharacterId: uGuild2.charId,
    },
  });
  record(
    "T05",
    "Invite Player already in Guild rejected",
    invAlreadyInG.status === 409 && invAlreadyInG.data.error === "TARGET_ALREADY_IN_GUILD",
    `status=${invAlreadyInG.status}, error=${invAlreadyInG.data.error}`,
  );

  // ---------------------------------------------------------
  // T06: Accept Guild Invitation
  // ---------------------------------------------------------
  const accVice = await apiJson(`/api/guilds/invitations/${invVice.data.invitation.invitationId}/accept`, {
    method: "POST",
    token: uVice.token,
    body: { characterId: uVice.charId },
  });
  record(
    "T06",
    "Accept Guild Invitation",
    accVice.status === 200 &&
      accVice.data.guild?.guildId === g1.guildId &&
      accVice.data.guild?.memberCount === 2 &&
      accVice.data.guild?.myRank === "MEMBER",
    `status=${accVice.status}, memberCount=${accVice.data.guild?.memberCount}, rank=${accVice.data.guild?.myRank}`,
  );

  // ---------------------------------------------------------
  // T07: Decline Guild Invitation (and verify idempotency / cannot reuse)
  // ---------------------------------------------------------
  const invDec = await apiJson("/api/guilds/invitations", {
    method: "POST",
    token: uLeader.token,
    body: { characterId: uLeader.charId, targetCharacterId: uDecline.charId },
  });
  const decRes = await apiJson(`/api/guilds/invitations/${invDec.data.invitation.invitationId}/decline`, {
    method: "POST",
    token: uDecline.token,
    body: { characterId: uDecline.charId },
  });
  const accAfterDec = await apiJson(`/api/guilds/invitations/${invDec.data.invitation.invitationId}/accept`, {
    method: "POST",
    token: uDecline.token,
    body: { characterId: uDecline.charId },
  });
  record(
    "T07",
    "Decline Guild Invitation",
    decRes.status === 200 && accAfterDec.status === 409,
    `decline=${decRes.status}, acceptAfterDecline=${accAfterDec.status} (${accAfterDec.data.error})`,
  );

  // ---------------------------------------------------------
  // T08: Expired Guild Invitation
  // ---------------------------------------------------------
  await sleep(3100); // respect 3s invite cooldown for same target
  const invExp = await apiJson("/api/guilds/invitations", {
    method: "POST",
    token: uLeader.token,
    body: { characterId: uLeader.charId, targetCharacterId: uDecline.charId },
  });
  await prisma.guildInvitation.update({
    where: { id: invExp.data.invitation.invitationId },
    data: { expiresAt: new Date(Date.now() - 5000) },
  });
  const accExp = await apiJson(`/api/guilds/invitations/${invExp.data.invitation.invitationId}/accept`, {
    method: "POST",
    token: uDecline.token,
    body: { characterId: uDecline.charId },
  });
  record(
    "T08",
    "Expired Guild Invitation rejected",
    accExp.status === 410 && accExp.data.error === "INVITATION_EXPIRED",
    `status=${accExp.status}, error=${accExp.data.error}`,
  );

  // ---------------------------------------------------------
  // T09: Cancel Guild Invitation
  // ---------------------------------------------------------
  const invCan = await apiJson("/api/guilds/invitations", {
    method: "POST",
    token: uLeader.token,
    body: { characterId: uLeader.charId, targetCharacterId: uMember.charId },
  });
  const canRes = await apiJson(
    `/api/guilds/invitations/${invCan.data.invitation.invitationId}?characterId=${uLeader.charId}`,
    { method: "DELETE", token: uLeader.token },
  );
  const accAfterCan = await apiJson(`/api/guilds/invitations/${invCan.data.invitation.invitationId}/accept`, {
    method: "POST",
    token: uMember.token,
    body: { characterId: uMember.charId },
  });
  record(
    "T09",
    "Cancel Guild Invitation",
    canRes.status === 200 && accAfterCan.status === 409,
    `cancel=${canRes.status}, acceptAfterCancel=${accAfterCan.status}`,
  );

  // Re-invite uMember & accept so we have 3 members in Guild 1
  await sleep(3100);
  const invMem = await apiJson("/api/guilds/invitations", {
    method: "POST",
    token: uLeader.token,
    body: { characterId: uLeader.charId, targetCharacterId: uMember.charId },
  });
  await apiJson(`/api/guilds/invitations/${invMem.data.invitation.invitationId}/accept`, {
    method: "POST",
    token: uMember.token,
    body: { characterId: uMember.charId },
  });

  // ---------------------------------------------------------
  // T10: Promote Member -> Officer -> Vice Leader
  // ---------------------------------------------------------
  const promOff = await apiJson(`/api/guilds/members/${uVice.charId}/rank`, {
    method: "PATCH",
    token: uLeader.token,
    body: { characterId: uLeader.charId, rank: "OFFICER" },
  });
  const promVice = await apiJson(`/api/guilds/members/${uVice.charId}/rank`, {
    method: "PATCH",
    token: uLeader.token,
    body: { characterId: uLeader.charId, rank: "VICE_LEADER" },
  });
  const viceRec = promVice.data.guild?.members?.find((m) => m.characterId === uVice.charId);
  record(
    "T10",
    "Promote Member -> Officer -> Vice Leader",
    promOff.status === 200 && promVice.status === 200 && viceRec?.rank === "VICE_LEADER",
    `toOfficer=${promOff.status}, toVice=${promVice.status}, rank=${viceRec?.rank}`,
  );

  // ---------------------------------------------------------
  // T11: Demote Officer -> Member
  // ---------------------------------------------------------
  await apiJson(`/api/guilds/members/${uMember.charId}/rank`, {
    method: "PATCH",
    token: uLeader.token,
    body: { characterId: uLeader.charId, rank: "OFFICER" },
  });
  const demMem = await apiJson(`/api/guilds/members/${uMember.charId}/rank`, {
    method: "PATCH",
    token: uVice.token,
    body: { characterId: uVice.charId, rank: "MEMBER" },
  });
  const memRec = demMem.data.guild?.members?.find((m) => m.characterId === uMember.charId);
  record(
    "T11",
    "Demote Officer -> Member",
    demMem.status === 200 && memRec?.rank === "MEMBER",
    `status=${demMem.status}, rank=${memRec?.rank}`,
  );

  // ---------------------------------------------------------
  // T14 (Permission Guards): Kick Leader, Self-Promote, Unauthorized Rank Escalation
  // ---------------------------------------------------------
  const kickLeader = await apiJson(`/api/guilds/members/${uLeader.charId}?characterId=${uVice.charId}`, {
    method: "DELETE",
    token: uVice.token,
  });
  const selfPromote = await apiJson(`/api/guilds/members/${uMember.charId}/rank`, {
    method: "PATCH",
    token: uMember.token,
    body: { characterId: uMember.charId, rank: "VICE_LEADER" },
  });
  const vicePromoteToVice = await apiJson(`/api/guilds/members/${uMember.charId}/rank`, {
    method: "PATCH",
    token: uVice.token,
    body: { characterId: uVice.charId, rank: "VICE_LEADER" },
  });
  const memberKick = await apiJson(`/api/guilds/members/${uVice.charId}?characterId=${uMember.charId}`, {
    method: "DELETE",
    token: uMember.token,
  });
  record(
    "T14",
    "Block kicking Leader & unauthorized rank escalation / self-promotion",
    kickLeader.status === 403 &&
      (selfPromote.status === 400 || selfPromote.status === 403) &&
      vicePromoteToVice.status === 403 &&
      memberKick.status === 403,
    `kickLeader=${kickLeader.status}, selfPromote=${selfPromote.status}, vicePromoteVice=${vicePromoteToVice.status}, memberKick=${memberKick.status}`,
  );

  // ---------------------------------------------------------
  // T12: Transfer Leadership (strictly 1 Leader invariant)
  // ---------------------------------------------------------
  const trf1 = await apiJson("/api/guilds/transfer-leader", {
    method: "POST",
    token: uLeader.token,
    body: { characterId: uLeader.charId, targetCharacterId: uVice.charId },
  });
  const leadersAfter = (trf1.data.guild?.members ?? []).filter((m) => m.rank === "GUILD_LEADER");
  // Transfer back to uLeader so uLeader stays Leader for subsequent tests
  const trf2 = await apiJson("/api/guilds/transfer-leader", {
    method: "POST",
    token: uVice.token,
    body: { characterId: uVice.charId, targetCharacterId: uLeader.charId },
  });
  record(
    "T12",
    "Transfer Leadership (1 Leader invariant)",
    trf1.status === 200 &&
      trf1.data.guild?.leaderId === uVice.charId &&
      leadersAfter.length === 1 &&
      trf2.status === 200 &&
      trf2.data.guild?.leaderId === uLeader.charId,
    `leaderCount=${leadersAfter.length}, transferredTo=${trf1.data.guild?.leaderId?.slice(0, 8)}, restored=${trf2.data.guild?.leaderId === uLeader.charId}`,
  );

  // ---------------------------------------------------------
  // T13: Kick Member
  // ---------------------------------------------------------
  const kickRes = await apiJson(`/api/guilds/members/${uMember.charId}?characterId=${uVice.charId}`, {
    method: "DELETE",
    token: uVice.token,
  });
  const memGuildAfterKick = await apiJson(`/api/guilds/my?characterId=${uMember.charId}`, {
    token: uMember.token,
  });
  record(
    "T13",
    "Kick Member (Vice Leader kicks Member)",
    kickRes.status === 200 &&
      kickRes.data.guild?.memberCount === 2 &&
      memGuildAfterKick.data.guild === null,
    `status=${kickRes.status}, memberCount=${kickRes.data.guild?.memberCount}, kickedGuild=${memGuildAfterKick.data.guild}`,
  );

  // Re-add uMember for Leave & Realtime tests
  await sleep(3100);
  const invMem2 = await apiJson("/api/guilds/invitations", {
    method: "POST",
    token: uLeader.token,
    body: { characterId: uLeader.charId, targetCharacterId: uMember.charId },
  });
  await apiJson(`/api/guilds/invitations/${invMem2.data.invitation.invitationId}/accept`, {
    method: "POST",
    token: uMember.token,
    body: { characterId: uMember.charId },
  });

  // ---------------------------------------------------------
  // T15: Leave Guild (Member leaves; Leader blocked while others remain)
  // ---------------------------------------------------------
  const ldrLeaveBlocked = await apiJson("/api/guilds/leave", {
    method: "POST",
    token: uLeader.token,
    body: { characterId: uLeader.charId },
  });
  const memLeaveOk = await apiJson("/api/guilds/leave", {
    method: "POST",
    token: uMember.token,
    body: { characterId: uMember.charId },
  });
  record(
    "T15",
    "Leave Guild (Member succeeds; Leader blocked if members remain)",
    ldrLeaveBlocked.status === 409 && memLeaveOk.status === 200,
    `leaderLeave=${ldrLeaveBlocked.status} (${ldrLeaveBlocked.data.error}), memberLeave=${memLeaveOk.status}`,
  );

  // ---------------------------------------------------------
  // T16: Disband Guild (test on a temp Guild; verify non-Leader blocked)
  // ---------------------------------------------------------
  const disbandNonLeader = await apiJson(`/api/guilds?characterId=${uVice.charId}`, {
    method: "DELETE",
    token: uVice.token,
  });
  const tempGuildRes = await apiJson("/api/guilds", {
    method: "POST",
    token: uMember.token,
    body: { characterId: uMember.charId, name: `Temp Disband ${RUN_TAG.slice(-4)}` },
  });
  const tempGuildId = tempGuildRes.data.guild?.guildId;
  const disbandOk = await apiJson(`/api/guilds?characterId=${uMember.charId}`, {
    method: "DELETE",
    token: uMember.token,
  });
  const tempRow = tempGuildId
    ? await prisma.guild.findUnique({ where: { id: tempGuildId } })
    : "MISSING";
  record(
    "T16",
    "Disband Guild (Leader only, cascades cleanly)",
    disbandNonLeader.status === 403 && disbandOk.status === 200 && tempRow === null,
    `nonLeader=${disbandNonLeader.status}, leaderDisband=${disbandOk.status}, dbRowAfter=${tempRow}`,
  );

  // ---------------------------------------------------------
  // T25: Announcement Update (Leader & Vice Leader OK; Member blocked)
  // ---------------------------------------------------------
  const annVice = await apiJson("/api/guilds/announcement", {
    method: "PATCH",
    token: uVice.token,
    body: {
      characterId: uVice.charId,
      announcement: "Raid Floor 1 Ancient Ruins lúc 20:00 tối nay!",
    },
  });
  // Re-invite uMember into g1 as MEMBER to test announcement block
  await sleep(3100);
  const invMem3 = await apiJson("/api/guilds/invitations", {
    method: "POST",
    token: uLeader.token,
    body: { characterId: uLeader.charId, targetCharacterId: uMember.charId },
  });
  await apiJson(`/api/guilds/invitations/${invMem3.data.invitation.invitationId}/accept`, {
    method: "POST",
    token: uMember.token,
    body: { characterId: uMember.charId },
  });
  const annMemBlocked = await apiJson("/api/guilds/announcement", {
    method: "PATCH",
    token: uMember.token,
    body: { characterId: uMember.charId, announcement: "Hacked announcement" },
  });
  record(
    "T25",
    "Guild Announcement permissions & persistence",
    annVice.status === 200 &&
      annVice.data.guild?.announcement.includes("Ancient Ruins") &&
      annMemBlocked.status === 403,
    `viceUpdate=${annVice.status}, memberBlocked=${annMemBlocked.status}`,
  );

  // ---------------------------------------------------------
  // T26: Guild EXP & Level Up (Server-Authoritative ONLY + Direct HTTP Blocked)
  // ---------------------------------------------------------
  const fakeExpHttp = await apiJson("/api/guilds/exp", {
    method: "POST",
    token: uLeader.token,
    body: { characterId: uLeader.charId, guildId: g1.guildId, amount: 9999 },
  });
  // Authoritative Quest claim -> +50 Guild EXP
  await apiJson(`/api/characters/${uLeader.charId}/quests/quest_welcome_aethelgard/accept`, {
    method: "POST",
    token: uLeader.token,
  });
  // Complete the TALK_TO_NPC objective in DB directly as trusted simulation would, then claim reward
  const qRec = await prisma.characterQuest.findUnique({
    where: {
      characterId_questId: { characterId: uLeader.charId, questId: "quest_welcome_aethelgard" },
    },
    include: { objectives: true },
  });
  if (qRec) {
    await prisma.characterQuestObjective.updateMany({
      where: { characterQuestId: qRec.id },
      data: { currentCount: 1 },
    });
    await prisma.characterQuest.update({
      where: { id: qRec.id },
      data: { state: "COMPLETED", completedAt: new Date() },
    });
  }
  await apiJson(`/api/characters/${uLeader.charId}/quests/quest_welcome_aethelgard/claim`, {
    method: "POST",
    token: uLeader.token,
  });
  const afterQuestGuild = await apiJson(`/api/guilds/my?characterId=${uLeader.charId}`, {
    token: uLeader.token,
  });
  // Test Guild Level Up via TrustedServerContext directly on compiled GuildService
  const { GuildService } = await import("../apps/api/dist/services/GuildService.js");
  const { createTrustedServerContext } = await import("../apps/api/dist/authority/TrustedServerContext.js");
  const guildService = new GuildService();
  const trustedCtx = createTrustedServerContext("API_INTERNAL_AUTHORITY", `verify_gexp_${RUN_TAG}`);
  const lvlRes = await guildService.grantGuildExpFromServer(trustedCtx, {
    characterId: uLeader.charId,
    expAmount: 210,
    sourceSummary: "Dungeon Boss Clear",
  });
  record(
    "T26",
    "Guild EXP & Level Up (Server-Authoritative only; HTTP forged blocked)",
    fakeExpHttp.status === 403 &&
      afterQuestGuild.data.guild?.experience === 50 &&
      lvlRes?.leveledUp === true &&
      lvlRes?.level === 2 &&
      lvlRes?.experience === 60,
    `httpForged=${fakeExpHttp.status}, afterQuestExp=${afterQuestGuild.data.guild?.experience}, afterBossGrant=LV${lvlRes?.level} (${lvlRes?.experience} EXP)`,
  );

  // ---------------------------------------------------------
  // T27: Activity Log Persistence
  // ---------------------------------------------------------
  const logsRes = await apiJson(`/api/guilds/logs?characterId=${uLeader.charId}&limit=30`, {
    token: uLeader.token,
  });
  const logTypes = new Set((logsRes.data.logs ?? []).map((l) => l.actionType));
  record(
    "T27",
    "Guild Activity Log persistence in PostgreSQL",
    logsRes.status === 200 &&
      logTypes.has("GUILD_CREATED") &&
      logTypes.has("MEMBER_JOINED") &&
      logTypes.has("RANK_CHANGED") &&
      logTypes.has("ANNOUNCEMENT_UPDATED") &&
      logTypes.has("GUILD_LEVEL_UP"),
    `count=${logsRes.data.logs?.length}, types=[${[...logTypes].join(", ")}]`,
  );

  // ---------------------------------------------------------
  // T33: Public Guild Search Privacy (public info only, ZERO private leakage)
  // ---------------------------------------------------------
  const searchRes = await apiJson(`/api/guilds/search?q=${encodeURIComponent(guildName1.slice(0, 12))}`);
  const foundPub = (searchRes.data.guilds ?? []).find((x) => x.guildId === g1.guildId);
  const leakedKeys = foundPub
    ? ["announcement", "members", "activityLogs", "pendingInvitations", "chat"].filter((k) => k in foundPub)
    : ["NOT_FOUND"];
  record(
    "T33",
    "Public Guild Search exposes public fields only (zero private leak)",
    searchRes.status === 200 && Boolean(foundPub) && leakedKeys.length === 0,
    `found=${Boolean(foundPub)}, leakedKeys=${JSON.stringify(leakedKeys)}`,
  );

  // ---------------------------------------------------------
  // T28: Concurrent Invitation Race
  // ---------------------------------------------------------
  const uRaceInv = await createAccountAndChar("rinv");
  const raceInvResponses = await Promise.all(
    Array.from({ length: 5 }, () =>
      apiJson("/api/guilds/invitations", {
        method: "POST",
        token: uLeader.token,
        body: { characterId: uLeader.charId, targetCharacterId: uRaceInv.charId },
      }),
    ),
  );
  const raceInvSuccess = raceInvResponses.filter((r) => r.status === 201).length;
  const pendingRowsInDb = await prisma.guildInvitation.count({
    where: { guildId: g1.guildId, targetCharacterId: uRaceInv.charId, status: "PENDING" },
  });
  record(
    "T28",
    "Concurrent Invitation Race (5 parallel -> strictly 1 created)",
    raceInvSuccess === 1 && pendingRowsInDb === 1,
    `succeeded=${raceInvSuccess}/5, dbPendingRows=${pendingRowsInDb}`,
  );

  // ---------------------------------------------------------
  // T29: Concurrent Membership Race (Accept 2 different Guilds simultaneously)
  // ---------------------------------------------------------
  const invFromG2 = await apiJson("/api/guilds/invitations", {
    method: "POST",
    token: uGuild2.token,
    body: { characterId: uGuild2.charId, targetCharacterId: uRaceInv.charId },
  });
  const g1PendingInv = await prisma.guildInvitation.findFirst({
    where: { guildId: g1.guildId, targetCharacterId: uRaceInv.charId, status: "PENDING" },
  });
  const [accA, accB] = await Promise.all([
    apiJson(`/api/guilds/invitations/${g1PendingInv.id}/accept`, {
      method: "POST",
      token: uRaceInv.token,
      body: { characterId: uRaceInv.charId },
    }),
    apiJson(`/api/guilds/invitations/${invFromG2.data.invitation.invitationId}/accept`, {
      method: "POST",
      token: uRaceInv.token,
      body: { characterId: uRaceInv.charId },
    }),
  ]);
  const accSuccessCount = [accA, accB].filter((r) => r.status === 200).length;
  const membershipsInDb = await prisma.guildMember.count({
    where: { characterId: uRaceInv.charId },
  });
  record(
    "T29",
    "Concurrent Membership Race (2 guilds accepted simultaneously -> strictly 1 membership)",
    accSuccessCount === 1 && membershipsInDb === 1,
    `statuses=[${accA.status}, ${accB.status}], dbMemberships=${membershipsInDb}`,
  );

  // ---------------------------------------------------------
  // T30: Transaction Rollback Safety (zero orphan records on failed tx)
  // ---------------------------------------------------------
  const beforeGuildCount = await prisma.guild.count();
  const beforeMemberCount = await prisma.guildMember.count();
  const beforeLogCount = await prisma.guildActivityLog.count();
  const failCreate = await apiJson("/api/guilds", {
    method: "POST",
    token: uOutsider.token,
    body: { characterId: uOutsider.charId, name: guildName1 }, // duplicate name triggers rollback
  });
  const afterGuildCount = await prisma.guild.count();
  const afterMemberCount = await prisma.guildMember.count();
  const afterLogCount = await prisma.guildActivityLog.count();
  record(
    "T30",
    "Transaction Rollback leaves zero orphan Guild/Member/Log rows",
    failCreate.status === 409 &&
      beforeGuildCount === afterGuildCount &&
      beforeMemberCount === afterMemberCount &&
      beforeLogCount === afterLogCount,
    `status=${failCreate.status}, deltas=(G:${afterGuildCount - beforeGuildCount}, M:${afterMemberCount - beforeMemberCount}, L:${afterLogCount - beforeLogCount})`,
  );

  // ---------------------------------------------------------
  // T17, T20, T21, T22, T23, T24, T31, T32: Realtime Cross-Room Guild Chat, Presence, Party & World Transition
  // ---------------------------------------------------------
  // Place Vice at Emerald Outskirts entry (0, 0, 37.5) — inside EMERALD_OUTSKIRTS & within 1.5m of portal_outskirts_to_city (z=36, r=6.5)
  await apiJson(`/api/characters/${uVice.charId}`, {
    method: "PATCH",
    token: uVice.token,
    body: {
      mapId: "floor_01_aethelgard",
      zoneId: "OUTSKIRTS",
      posX: 0,
      posY: 0,
      posZ: 37.5,
      rotationY: Math.PI,
      currentHp: 100,
      currentMp: 100,
    },
  });

  // Connect Leader in SANCTUARY_PLAZA, Vice in EMERALD_OUTSKIRTS (DIFFERENT ROOM!), Outsider & Guild2 in SANCTUARY_PLAZA
  const rtLeader = await connectRealtime(uLeader, {
    instanceKey: "inst_f1_sanctuary_plaza_01",
    zoneKey: "SANCTUARY_PLAZA",
  });
  const rtVice = await connectRealtime(uVice, {
    instanceKey: "inst_f1_emerald_outskirts_01",
    zoneKey: "EMERALD_OUTSKIRTS",
  });
  const rtOutsider = await connectRealtime(uOutsider, {
    instanceKey: "inst_f1_sanctuary_plaza_01",
    zoneKey: "SANCTUARY_PLAZA",
  });
  const rtGuild2 = await connectRealtime(uGuild2, {
    instanceKey: "inst_f1_sanctuary_plaza_01",
    zoneKey: "SANCTUARY_PLAZA",
  });
  await sleep(450);

  // T24: Online Presence & Cross-Room Zone sync
  const presWithBothOnline = await waitFor(() =>
    rtLeader.inbox.guildPresence.find(
      (p) =>
        p.guildId === g1.guildId &&
        p.members.some((m) => m.characterId === uVice.charId && m.isOnline && m.instanceId === "inst_f1_emerald_outskirts_01"),
    ),
  );

  // T20 + T21 + T22: Cross-Room Guild Chat + Isolation
  const tChat0 = performance.now();
  rtLeader.room.send("guild_chat_send", { content: "Xin chào anh em Guild xuyên Room!" });
  const viceGotMsg = await waitFor(() =>
    rtVice.inbox.guildChat.find((m) => m.content.includes("xuyên Room")),
  );
  const leaderGotMsg = await waitFor(() =>
    rtLeader.inbox.guildChat.find((m) => m.content.includes("xuyên Room")),
  );
  const crossRoomLatencyMs = viceGotMsg ? Number((viceGotMsg.recvAt - tChat0).toFixed(2)) : -1;
  await sleep(250);
  const outsiderLeaked = rtOutsider.inbox.guildChat.length;
  const guild2Leaked = rtGuild2.inbox.guildChat.length;

  record(
    "T20",
    "Guild Chat delivered to same Guild members with server-verified sender & rank",
    Boolean(leaderGotMsg && viceGotMsg) &&
      viceGotMsg.senderCharacterId === uLeader.charId &&
      viceGotMsg.senderRank === "GUILD_LEADER",
    `sender=${viceGotMsg?.senderName}, rank=${viceGotMsg?.senderRank}`,
  );
  record(
    "T21",
    "Guild Chat isolation (outsiders & other Guilds receive 0 messages)",
    outsiderLeaked === 0 && guild2Leaked === 0,
    `outsiderReceived=${outsiderLeaked}, guild2Received=${guild2Leaked}`,
  );
  record(
    "T22",
    "Cross-Room Guild Chat (Sanctuary Plaza <-> Emerald Outskirts)",
    Boolean(viceGotMsg) && rtLeader.room.roomId !== rtVice.room.roomId,
    `roomA=${rtLeader.room.roomId}, roomB=${rtVice.room.roomId}, latency=${crossRoomLatencyMs}ms`,
  );

  // T23: XSS sanitization + forged guildId rejection + rate limit
  rtLeader.room.send("guild_chat_send", { content: '<script>alert("xss")</script>' });
  const xssMsg = await waitFor(() =>
    rtVice.inbox.guildChat.find((m) => m.content.includes("&lt;script&gt;")),
  );
  rtLeader.room.send("guild_chat_send", { content: "forged", guildId: g2.guildId });
  const forgedReject = await waitFor(() =>
    rtLeader.inbox.rejects.find((r) => r.code === "FORBIDDEN_CLIENT_FIELD"),
  );
  for (let i = 0; i < 6; i++) {
    rtVice.room.send("guild_chat_send", { content: `burst_${i}` });
  }
  const rateReject = await waitFor(() =>
    rtVice.inbox.rejects.find((r) => r.code === "RATE_LIMITED"),
  );
  record(
    "T23",
    "Guild Chat XSS sanitization, forged field block & rate limit",
    Boolean(xssMsg) &&
      !xssMsg.content.includes("<script>") &&
      Boolean(forgedReject) &&
      Boolean(rateReject),
    `sanitized=${xssMsg?.content}, forgedCode=${forgedReject?.code}, rateLimit=${rateReject?.code}`,
  );

  // T31: Party & Guild Independence Regression
  rtLeader.room.send("party_create", {});
  const pState = await waitFor(() => rtLeader.inbox.partyStates.find((s) => s && s.partyId));
  rtLeader.room.send("party_invite", { targetCharacterId: uOutsider.charId });
  const pInv = await waitFor(() => rtOutsider.inbox.partyInvites[0]);
  if (pInv) {
    rtOutsider.room.send("party_accept", { invitationId: pInv.invitationId });
  }
  await waitFor(() => rtLeader.inbox.partyStates.find((s) => s && s.members.length === 2));
  rtLeader.room.send("party_chat_send", { content: "Party-only secret message" });
  const outsiderGotParty = await waitFor(() =>
    rtOutsider.inbox.partyChat.find((m) => m.content.includes("Party-only")),
  );
  await sleep(200);
  const viceGotPartyLeak = rtVice.inbox.partyChat.length;
  record(
    "T31",
    "Party & Guild coexistence / zero cross-channel leakage",
    Boolean(pState && outsiderGotParty) && viceGotPartyLeak === 0 && rtOutsider.inbox.guildChat.length === 0,
    `partyMembers=2, partyChatToOutsider=true, partyChatLeakToGuildmate=${viceGotPartyLeak}, guildChatLeakToPartymate=${rtOutsider.inbox.guildChat.length}`,
  );

  // T32: World Transition Regression while in Guild
  // Vice is at (0, 0, 37.5) in EMERALD_OUTSKIRTS (1.5m from portal_outskirts_to_city at z=36, r=6.5) -> transition to SANCTUARY_PLAZA!
  rtVice.room.send("map_transition_request", { portalId: "portal_outskirts_to_city" });
  const trfReady = await waitFor(() => rtVice.inbox.transferReady[0], 4000);
  let transferKeptGuildChat = false;
  let rtViceNewRoom = null;
  if (trfReady) {
    rtViceNewRoom = await rtVice.client.joinById(trfReady.destinationRoomId, {
      token: uVice.token,
      characterId: uVice.charId,
      transferId: trfReady.transferId,
    });
    const newInboxChat = [];
    rtViceNewRoom.onMessage("guild_chat_message", (m) => newInboxChat.push(m));
    rtViceNewRoom.onMessage("guild_presence_sync", () => {});
    rtViceNewRoom.onMessage("guild_event", () => {});
    rtViceNewRoom.onMessage("map_transfer_complete", () => {});
    rtViceNewRoom.onMessage("party_state", () => {});
    rtViceNewRoom.send("map_transfer_ack", { transferId: trfReady.transferId });
    await sleep(300);
    rtLeader.room.send("guild_chat_send", { content: "Post-transition guild ping!" });
    const gotPost = await waitFor(() => newInboxChat.find((m) => m.content.includes("Post-transition")));
    transferKeptGuildChat = Boolean(gotPost);
  }
  record(
    "T32",
    "World Zone Transition preserves Guild membership & live Guild Chat",
    Boolean(trfReady) && transferKeptGuildChat,
    `transferReady=${Boolean(trfReady)}, dest=${trfReady?.destinationInstanceKey}, postTransitionChat=${transferKeptGuildChat}`,
  );

  // Disconnect Vice -> verify T24 offline presence update & T17 persistence after disconnect
  rtLeader.inbox.guildPresence.length = 0;
  if (rtViceNewRoom) await rtViceNewRoom.leave(true).catch(() => {});
  await rtVice.room.leave(true).catch(() => {});
  const presViceOffline = await waitFor(() =>
    rtLeader.inbox.guildPresence.find(
      (p) =>
        p.guildId === g1.guildId &&
        p.members.some((m) => m.characterId === uVice.charId && m.isOnline === false),
    ),
  );
  record(
    "T24",
    "Guild Member Online/Offline Presence & Zone/Instance sync",
    Boolean(presWithBothOnline) && Boolean(presViceOffline),
    `onlineZoneDetected=${Boolean(presWithBothOnline)}, offlineDetected=${Boolean(presViceOffline)}`,
  );

  await rtLeader.room.leave(true).catch(() => {});
  await rtOutsider.room.leave(true).catch(() => {});
  await rtGuild2.room.leave(true).catch(() => {});
  await sleep(250);

  const afterDiscGuild = await apiJson(`/api/guilds/my?characterId=${uLeader.charId}`, {
    token: uLeader.token,
  });
  record(
    "T17",
    "Guild persists after Client Disconnect",
    afterDiscGuild.status === 200 &&
      afterDiscGuild.data.guild?.guildId === g1.guildId &&
      afterDiscGuild.data.guild?.level === 2,
    `guildId=${afterDiscGuild.data.guild?.guildId}, level=${afterDiscGuild.data.guild?.level}, members=${afterDiscGuild.data.guild?.memberCount}`,
  );

  // ---------------------------------------------------------
  // T18: REAL API Server Restart Persistence (isolated child on port 3098)
  // ---------------------------------------------------------
  let apiChild = await spawnServerProcess(
    "apps/api/dist/index.js",
    { API_PORT: "3098" },
    "http://localhost:3098/api/health",
  );
  const preRestartApi = await apiJson(`/api/guilds/my?characterId=${uLeader.charId}`, {
    token: uLeader.token,
    base: "http://localhost:3098",
  });
  await stopChildProcess(apiChild);
  apiChild = await spawnServerProcess(
    "apps/api/dist/index.js",
    { API_PORT: "3098" },
    "http://localhost:3098/api/health",
  );
  const postRestartApi = await apiJson(`/api/guilds/my?characterId=${uLeader.charId}`, {
    token: uLeader.token,
    base: "http://localhost:3098",
  });
  await stopChildProcess(apiChild);
  record(
    "T18",
    "Guild persists across REAL API Server restart",
    preRestartApi.status === 200 &&
      postRestartApi.status === 200 &&
      postRestartApi.data.guild?.guildId === g1.guildId &&
      postRestartApi.data.guild?.announcement === preRestartApi.data.guild?.announcement &&
      postRestartApi.data.guild?.level === 2,
    `preRestart=${preRestartApi.data.guild?.name} LV${preRestartApi.data.guild?.level}, postRestart=${postRestartApi.data.guild?.name} LV${postRestartApi.data.guild?.level}`,
  );

  // ---------------------------------------------------------
  // T19: REAL Realtime Server Restart Persistence (isolated child on port 2598)
  // ---------------------------------------------------------
  let rtChild = await spawnServerProcess(
    "apps/realtime/dist/index.js",
    { REALTIME_PORT: "2598" },
    "http://localhost:2598/health",
  );
  const cPre1 = await connectRealtime(uLeader, { wsUrl: "ws://localhost:2598", instanceKey: "inst_f1_sanctuary_plaza_01" });
  const cPre2 = await connectRealtime(uVice, { wsUrl: "ws://localhost:2598", instanceKey: "inst_f1_emerald_outskirts_01" });
  await sleep(300);
  cPre1.room.send("guild_chat_send", { content: "Pre-restart realtime check" });
  const gotPre = await waitFor(() => cPre2.inbox.guildChat.find((m) => m.content.includes("Pre-restart")));
  await cPre1.room.leave(true).catch(() => {});
  await cPre2.room.leave(true).catch(() => {});
  await stopChildProcess(rtChild);

  rtChild = await spawnServerProcess(
    "apps/realtime/dist/index.js",
    { REALTIME_PORT: "2598" },
    "http://localhost:2598/health",
  );
  const cPost1 = await connectRealtime(uLeader, { wsUrl: "ws://localhost:2598", instanceKey: "inst_f1_sanctuary_plaza_01" });
  const cPost2 = await connectRealtime(uVice, { wsUrl: "ws://localhost:2598", instanceKey: "inst_f1_emerald_outskirts_01" });
  await sleep(350);
  cPost1.room.send("guild_chat_send", { content: "Post-restart realtime Guild Chat!" });
  const gotPostRt = await waitFor(() =>
    cPost2.inbox.guildChat.find((m) => m.content.includes("Post-restart realtime")),
  );
  await cPost1.room.leave(true).catch(() => {});
  await cPost2.room.leave(true).catch(() => {});
  await stopChildProcess(rtChild);
  record(
    "T19",
    "Guild & Cross-Room Chat persist across REAL Realtime Server restart",
    Boolean(gotPre) && Boolean(gotPostRt),
    `preRestartChat=${Boolean(gotPre)}, postRestartChat=${Boolean(gotPostRt)}`,
  );

  // ---------------------------------------------------------
  // SECTION XIV PERFORMANCE BENCHMARKS (2, 5, 10 clients across multiple active Guilds)
  // + T34 (No duplicate events & no memory leak)
  // ---------------------------------------------------------
  console.log("\n--- Running Section XIV Benchmarks (2, 5, 10 Clients · 3 Active Guilds) ---");
  const benchUsers = [uLeader, uVice, uMember, uGuild2];
  while (benchUsers.length < 10) {
    benchUsers.push(await createAccountAndChar(`b${benchUsers.length}`));
  }
  // Ensure Guild 3 exists and distribute remaining bench users into Guild 1, Guild 2, Guild 3
  const g3Res = await apiJson("/api/guilds", {
    method: "POST",
    token: benchUsers[4].token,
    body: { characterId: benchUsers[4].charId, name: `Astral Vanguard ${RUN_TAG.slice(-4)}`, emblem: "astral_star" },
  });
  const g3 = g3Res.data.guild;
  if (g3?.guildId) createdGuildIds.push(g3.guildId);

  // Add benchUsers[5,6] -> g1, benchUsers[7,8] -> g2, benchUsers[9] -> g3
  const assignPairs = [
    [uLeader, benchUsers[5]],
    [uLeader, benchUsers[6]],
    [uGuild2, benchUsers[7]],
    [uGuild2, benchUsers[8]],
    [benchUsers[4], benchUsers[9]],
  ];
  for (const [ldr, target] of assignPairs) {
    const inv = await apiJson("/api/guilds/invitations", {
      method: "POST",
      token: ldr.token,
      body: { characterId: ldr.charId, targetCharacterId: target.charId },
    });
    if (inv.ok) {
      await apiJson(`/api/guilds/invitations/${inv.data.invitation.invitationId}/accept`, {
        method: "POST",
        token: target.token,
        body: { characterId: target.charId },
      });
    }
  }

  const benchmarks = [];
  const metricsBefore = await fetch(`${RT_HTTP}/metrics`).then((r) => r.json());
  let duplicateEventsDetected = 0;

  for (const clientCount of [2, 5, 10]) {
    const activeConns = [];
    const dbLatencies = [];
    const chatLatencies = [];
    const seenMsgIds = new Set();

    const tStartBench = performance.now();
    for (let i = 0; i < clientCount; i++) {
      const u = benchUsers[i];
      const zoneIdx = i % 2;
      const conn = await connectRealtime(u, {
        instanceKey: zoneIdx === 0 ? "inst_f1_sanctuary_plaza_01" : "inst_f1_emerald_outskirts_01",
        zoneKey: zoneIdx === 0 ? "SANCTUARY_PLAZA" : "EMERALD_OUTSKIRTS",
      });
      activeConns.push({ user: u, ...conn });
    }
    await sleep(400);

    // Measure DB query latency via GET /api/guilds/me & /api/guilds/search
    for (let i = 0; i < Math.min(clientCount, 6); i++) {
      const r1 = await apiJson(`/api/guilds/my?characterId=${benchUsers[i].charId}`, {
        token: benchUsers[i].token,
      });
      dbLatencies.push(r1.ms);
      const r2 = await apiJson("/api/guilds/search?q=a");
      dbLatencies.push(r2.ms);
    }

    // Measure Guild Chat latency across connected guildmates (2 waves)
    let msgsSent = 0;
    for (let wave = 0; wave < 2; wave++) {
      for (const sender of activeConns.slice(0, Math.min(clientCount, 4))) {
        const marker = `bench_${clientCount}_${wave}_${sender.user.charId.slice(-4)}`;
        const t0 = performance.now();
        sender.room.send("guild_chat_send", { content: marker });
        msgsSent += 1;
        const got = await waitFor(
          () => sender.inbox.guildChat.find((m) => m.content === marker),
          3000,
          15,
        );
        if (got) {
          chatLatencies.push(got.recvAt - t0);
          if (seenMsgIds.has(got.messageId)) duplicateEventsDetected += 1;
          seenMsgIds.add(got.messageId);
        }
      }
      await sleep(250);
    }

    const elapsedSec = Math.max(0.1, (performance.now() - tStartBench) / 1000);
    const mSnap = await fetch(`${RT_HTTP}/metrics`).then((r) => r.json());
    const avgTickMs = avg((mSnap.rooms ?? []).map((r) => r.clock?.avgTickMs ?? 0));
    const maxTickMs = Math.max(0, ...(mSnap.rooms ?? []).map((r) => r.clock?.maxTickMs ?? 0));
    const snapshotBytes = JSON.stringify(activeConns[0].room.state?.toJSON?.() ?? {}).length;

    benchmarks.push({
      clients: clientCount,
      dbAvgMs: avg(dbLatencies),
      dbP95Ms: percentile(dbLatencies, 95),
      chatAvgMs: avg(chatLatencies),
      chatP95Ms: percentile(chatLatencies, 95),
      rssMb: mSnap.memoryMb?.rss ?? 0,
      heapUsedMb: mSnap.memoryMb?.heapUsed ?? 0,
      avgTickMs,
      maxTickMs: Number(maxTickMs.toFixed(2)),
      msgRatePerSec: Number((msgsSent / elapsedSec).toFixed(2)),
      snapshotBytes,
      trackedGuilds: mSnap.guildMetrics?.trackedGuilds ?? 0,
    });

    for (const c of activeConns) {
      await c.room.leave(true).catch(() => {});
    }
    await sleep(300);
  }

  const metricsAfter = await fetch(`${RT_HTTP}/metrics`).then((r) => r.json());
  const heapDeltaMb = Number(((metricsAfter.memoryMb?.heapUsed ?? 0) - (metricsBefore.memoryMb?.heapUsed ?? 0)).toFixed(2));
  console.log("Benchmarks:", JSON.stringify(benchmarks, null, 2));

  record(
    "T34",
    "No duplicate Guild events & stable memory across multi-client load",
    duplicateEventsDetected === 0 && heapDeltaMb < 40 && (metricsAfter.globalPlayers ?? 0) === 0,
    `duplicateEvents=${duplicateEventsDetected}, heapDelta=${heapDeltaMb}MB, leakedPlayers=${metricsAfter.globalPlayers}`,
  );

  // ---------------------------------------------------------
  // T35: Chrome GPU E2E Verification + Screenshots (docs/evidence/task018/) via native CDP
  // ---------------------------------------------------------
  console.log("\n--- Running Chrome GPU E2E Guild UI Verification (Native CDP) ---");
  const consoleErrors = [];
  const pageErrors = [];
  fs.rmSync(PROFILE_DIR, { recursive: true, force: true });
  fs.mkdirSync(PROFILE_DIR, { recursive: true });
  const chrome = spawn(
    CHROME_PATH,
    [
      "--headless=new",
      "--use-gl=angle",
      "--use-angle=d3d11",
      "--enable-webgl",
      "--ignore-gpu-blocklist",
      "--no-first-run",
      "--no-default-browser-check",
      "--remote-debugging-port=9228",
      `--user-data-dir=${PROFILE_DIR}`,
      "--window-size=1366,768",
      "about:blank",
    ],
    { stdio: "ignore" },
  );

  // Connect uVice in background on Realtime so uLeader sees uVice ONLINE in Emerald Outskirts in Chrome UI!
  const bgVice = await connectRealtime(uVice, {
    instanceKey: "inst_f1_emerald_outskirts_01",
    zoneKey: "EMERALD_OUTSKIRTS",
  });

  let cdpWs = null;
  try {
    const targetWsUrl = await waitFor(async () => {
      try {
        const list = await fetch("http://127.0.0.1:9228/json").then((r) => r.json());
        return list.find((t) => t.type === "page")?.webSocketDebuggerUrl ?? null;
      } catch {
        return null;
      }
    }, 10000, 200);
    if (!targetWsUrl) throw new Error("Chrome CDP 9228 failed to start");

    let cdpMsgId = 0;
    const cdpPending = new Map();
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
      const res = await cdp("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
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
    await cdp("Emulation.setDeviceMetricsOverride", { width: 1366, height: 768, deviceScaleFactor: 1, mobile: false });

    await cdp("Page.navigate", { url: WEB_URL });
    await waitFor(
      () => evalJS(`Boolean(document.querySelector('[data-testid="login-identifier-input"]'))`),
      12000,
      200,
    );
    await evalJS(`(() => {
      const set = (id, val) => {
        const el = document.querySelector('[data-testid="' + id + '"]');
        const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
        setter.call(el, val);
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
      };
      set('login-identifier-input', ${JSON.stringify(uLeader.username)});
      set('login-password-input', ${JSON.stringify(uLeader.password)});
      document.querySelector('[data-testid="login-submit-btn"]').click();
    })()`);

    const enterBtn = `enter-world-btn-${uLeader.charName}`;
    // 1. Login -> Character Select -> Enter World
    await waitFor(
      () => evalJS(`Boolean(document.querySelector('[data-testid="${enterBtn}"]'))`),
      15000,
      200,
    );
    await evalJS(`document.querySelector('[data-testid="${enterBtn}"]').click()`);
    await waitFor(
      () => evalJS(`Boolean(window.__IRO_ENGINE__?.getAuthorityDiagnostics()?.mode === 'ONLINE')`),
      15000,
      200,
    );
    await sleep(900);

    // 1. Open Guild Panel with real KeyG dispatch (retry if initial focus wasn't ready)
    for (let attempt = 0; attempt < 4; attempt++) {
      await evalJS(`window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyG', key: 'g', bubbles: true })); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyG', key: 'g', bubbles: true }));`);
      const opened = await waitFor(
        () => evalJS(`Boolean(document.querySelector('[data-testid="guild-screen-overview"]'))`),
        3000,
        150,
      );
      if (opened) break;
    }
    await waitFor(
      () => evalJS(`Boolean(document.querySelector('[data-testid="guild-tab-members"]'))`),
      6000,
      150,
    );
    await sleep(600);
    await capturePng("01-guild-overview.png");

    // 2. Switch to Member List (showing Online Presence + Zone)
    await evalJS(`document.querySelector('[data-testid="guild-tab-members"]').click()`);
    await waitFor(
      () => evalJS(`Boolean(document.querySelector('[data-testid="guild-screen-members"]'))`),
      5000,
      100,
    );
    await sleep(500);
    await capturePng("02-guild-members-presence.png");

    // 3. Switch to Guild Chat -> send message from UI & receive reply from bgVice cross-room!
    await evalJS(`document.querySelector('[data-testid="guild-tab-chat"]').click()`);
    await waitFor(
      () => evalJS(`Boolean(document.querySelector('[data-testid="guild-chat-input"]'))`),
      5000,
      100,
    );
    await evalJS(`(() => {
      const el = document.querySelector('[data-testid="guild-chat-input"]');
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
      setter.call(el, 'Chào cả bang từ Sanctuary Plaza!');
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    })()`);
    await sleep(100);
    await evalJS(`document.querySelector('[data-testid="guild-chat-send-btn"]').click()`);
    await sleep(450);
    bgVice.room.send("guild_chat_send", { content: "Đã nhận rõ từ Emerald Outskirts!" });
    const chatSyncedInUi = await waitFor(
      () => evalJS(`Boolean(document.querySelector('[data-testid="guild-chat-feed"]')?.textContent?.includes('Emerald Outskirts'))`),
      6000,
      150,
    );
    await sleep(300);
    await capturePng("03-guild-chat-crossroom.png");

    // 4. Switch to Rank Management
    await evalJS(`document.querySelector('[data-testid="guild-tab-ranks"]').click()`);
    await sleep(350);
    await capturePng("04-guild-rank-management.png");

    // 5. Switch to Activity Log
    await evalJS(`document.querySelector('[data-testid="guild-tab-logs"]').click()`);
    await sleep(350);
    await capturePng("05-guild-activity-log.png");

    // 6. Switch to Search Guild (Public Directory)
    await evalJS(`document.querySelector('[data-testid="guild-tab-search"]').click()`);
    await sleep(450);
    await capturePng("06-guild-public-search.png");

    const chromeFps = await evalJS(`window.__IRO_STORE__?.getState()?.telemetry?.fps ?? 0`);
    const distArtifactsOk = [
      "packages/shared/dist/index.js",
      "packages/database/dist/index.js",
      "apps/api/dist/index.js",
      "apps/realtime/dist/index.js",
      "apps/web/dist/index.html",
    ].every((rel) => fs.existsSync(path.join(ROOT_DIR, rel)));

    record(
      "T35",
      "Chrome GPU E2E Guild UI (KeyG + Cross-Room Chat + 6 screenshots + 5/5 build + 0 errors)",
      Boolean(chatSyncedInUi) && distArtifactsOk && consoleErrors.length === 0 && pageErrors.length === 0,
      `chatSyncedInUi=${Boolean(chatSyncedInUi)}, chromeFps=${chromeFps}, screenshots=6, distOk=${distArtifactsOk}, consoleErrors=${consoleErrors.length}, pageErrors=${pageErrors.length}`,
    );

    if (consoleErrors.length > 0) console.error("Console errors:", consoleErrors);
    if (pageErrors.length > 0) console.error("Page errors:", pageErrors);
  } finally {
    await bgVice.room.leave(true).catch(() => {});
    try { cdpWs?.close(); } catch {}
    try { chrome.kill(); } catch {}
  }

  // Cleanup test accounts & guilds from PostgreSQL so database stays pristine!
  if (createdGuildIds.length > 0) {
    await prisma.guild.deleteMany({ where: { id: { in: createdGuildIds } } });
  }
  if (createdUserIds.length > 0) {
    await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
  }

  const summary = {
    runTag: RUN_TAG,
    total: results.length,
    passed: results.filter((r) => r.pass).length,
    failed: results.filter((r) => !r.pass).length,
    benchmarks,
    results,
  };
  fs.writeFileSync(
    path.join(EVIDENCE_DIR, "task018-results.json"),
    JSON.stringify(summary, null, 2),
    "utf8",
  );

  console.log(`\n=== SUMMARY: ${summary.passed}/${summary.total} PASSED (${summary.failed} FAILED) ===`);
  await disconnectDatabase();
  process.exit(summary.failed > 0 ? 1 : 0);
}

main().catch(async (err) => {
  console.error("FATAL VERIFICATION ERROR:", err);
  try {
    if (createdGuildIds.length > 0) {
      await prisma.guild.deleteMany({ where: { id: { in: createdGuildIds } } });
    }
    if (createdUserIds.length > 0) {
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    }
  } catch {}
  await disconnectDatabase();
  process.exit(1);
});
