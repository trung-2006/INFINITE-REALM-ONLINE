import {
  FLOOR_01_LABYRINTH_OVERWORLD_PORTAL,
  resolveLabyrinthZoneAt,
} from "@infinite-realm/shared";
import { useGameStore } from "../stores/useGameStore";

/**
 * Task 020-E-HF2 — Tower Labyrinth & Floor Boss Raid HUD / Lobby.
 * Strictly NEVER displays hidden difficulty multipliers or debuff icons.
 */
export function LabyrinthRaidPanel() {
  const labyrinthState = useGameStore((s) => s.labyrinthState);
  const raidState = useGameStore((s) => s.raidState);
  const floorProgression = useGameStore((s) => s.floorProgression);
  const raidBossDefeated = useGameStore((s) => s.raidBossDefeated);
  const playerPos = useGameStore((s) => s.telemetry.position);
  const requestRaidCommand = useGameStore((s) => s.requestRaidCommand);

  const inLabyrinth = Boolean(labyrinthState?.inLabyrinth);
  const currentLabyrinthZone = inLabyrinth
    ? resolveLabyrinthZoneAt(playerPos.x, playerPos.z)
    : (labyrinthState?.zoneId ?? "LABYRINTH_ENTRY_HALL");
  const distToPortal = Math.hypot(
    playerPos.x - FLOOR_01_LABYRINTH_OVERWORLD_PORTAL.x,
    playerPos.z - FLOOR_01_LABYRINTH_OVERWORLD_PORTAL.z,
  );
  const nearPortal = !inLabyrinth && distToPortal <= FLOOR_01_LABYRINTH_OVERWORLD_PORTAL.radius + 4.0;

  if (!inLabyrinth && !nearPortal && !floorProgression?.floor2Unlocked && !raidBossDefeated) {
    return null;
  }

  const hpPct =
    raidState && raidState.bossMaxHp > 0
      ? Math.max(0, Math.min(100, Math.round((raidState.bossHp / raidState.bossMaxHp) * 100)))
      : 100;
  const parryableTelegraph = raidState?.activeTelegraphs.find((t) => t.parryable);

  return (
    <div
      data-testid="labyrinth-raid-panel"
      className="pointer-events-auto fixed right-4 top-28 z-30 w-80 rounded-xl border border-amber-500/40 bg-slate-950/88 p-3 text-xs text-slate-100 shadow-2xl backdrop-blur-md"
    >
      {floorProgression?.floor2Unlocked && (
        <div
          data-testid="floor2-unlocked-badge"
          className="mb-2 rounded-md border border-emerald-400/50 bg-emerald-950/70 px-2.5 py-1 text-[11px] font-semibold text-emerald-200"
        >
          FLOOR 1 CLEARED · FLOOR 2 UNLOCKED
        </div>
      )}

      {nearPortal && (
        <div className="space-y-2">
          <div className="font-semibold text-amber-300">Cổng Tower Labyrinth (Floor 1)</div>
          <p className="text-[11px] text-slate-300">
            Tiến vào mê cung tháp tầng 1 để đối đầu Floor Boss Raid.
          </p>
          <button
            type="button"
            data-testid="enter-labyrinth-btn"
            onClick={() => requestRaidCommand("LABYRINTH_ENTER")}
            className="w-full rounded-lg bg-amber-500 px-3 py-1.5 font-semibold text-slate-950 hover:bg-amber-400"
          >
            Enter Tower Labyrinth
          </button>
        </div>
      )}

      {inLabyrinth && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between border-b border-slate-800 pb-1.5">
            <div>
              <div className="font-bold tracking-wide text-amber-300">FLOOR 1 TOWER LABYRINTH</div>
              <div data-testid="labyrinth-zone-label" className="text-[10px] text-slate-400">
                Zone: {currentLabyrinthZone}
              </div>
            </div>
            <button
              type="button"
              data-testid="exit-labyrinth-btn"
              onClick={() => requestRaidCommand("LABYRINTH_EXIT")}
              className="rounded border border-slate-600 px-2 py-1 text-[10px] text-slate-200 hover:bg-slate-800"
            >
              Exit
            </button>
          </div>

          {raidState && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-rose-200">{raidState.bossName}</span>
                <div className="flex items-center gap-1">
                  <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-amber-300">
                    P{raidState.bossPhase}
                  </span>
                  {raidState.enraged && (
                    <span
                      data-testid="raid-enrage-badge"
                      className="rounded bg-rose-700 px-1.5 py-0.5 text-[10px] font-bold text-white"
                    >
                      ENRAGE ACTIVATED
                    </span>
                  )}
                  {raidState.weakPointActive && (
                    <span className="rounded bg-amber-500 px-1.5 py-0.5 text-[10px] font-bold text-slate-950">
                      WEAK POINT
                    </span>
                  )}
                </div>
              </div>

              <div className="space-y-1">
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full bg-gradient-to-r from-rose-600 to-amber-500 transition-all"
                    style={{ width: `${hpPct}%` }}
                  />
                </div>
                <div className="flex justify-between text-[10px] text-slate-300">
                  <span>
                    HP: {raidState.bossHp.toLocaleString()} / {raidState.bossMaxHp.toLocaleString()} ({hpPct}%)
                  </span>
                  <span>
                    Stagger: {raidState.staggerCount}/{raidState.staggerThreshold}
                  </span>
                </div>
              </div>

              {raidState.activeTelegraphs.length > 0 && (
                <div
                  className={`flex items-center justify-between rounded-md border px-2 py-1 text-[11px] ${
                    parryableTelegraph?.parryWindowOpen
                      ? "border-amber-300 bg-amber-900/80 text-amber-100"
                      : "border-rose-500/50 bg-rose-950/60 text-rose-200"
                  }`}
                >
                  <span>
                    {parryableTelegraph
                      ? parryableTelegraph.parryWindowOpen
                        ? `PARRY NOW! (${parryableTelegraph.remainingSeconds}s)`
                        : `Boss Windup (${parryableTelegraph.remainingSeconds}s — Wait)`
                      : `Boss AoE (${raidState.activeTelegraphs[0]!.remainingSeconds}s)`}
                  </span>
                  {parryableTelegraph && (
                    <button
                      type="button"
                      data-testid="raid-parry-btn"
                      onClick={() => requestRaidCommand("RAID_PARRY", parryableTelegraph.id)}
                      className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                        parryableTelegraph.parryWindowOpen
                          ? "bg-amber-400 text-slate-950 hover:bg-amber-300"
                          : "bg-slate-700 text-slate-200 hover:bg-slate-600"
                      }`}
                    >
                      Parry
                    </button>
                  )}
                </div>
              )}

              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  data-testid="raid-join-btn"
                  onClick={() => requestRaidCommand("RAID_JOIN")}
                  className="rounded bg-emerald-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-emerald-500"
                >
                  Join Raid
                </button>
                {raidState.state === "LOBBY" && (
                  <button
                    type="button"
                    data-testid="raid-start-btn"
                    onClick={() => requestRaidCommand("RAID_START")}
                    className="rounded bg-amber-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-amber-500"
                  >
                    Start Raid
                  </button>
                )}
                <button
                  type="button"
                  data-testid="raid-spectate-btn"
                  onClick={() => requestRaidCommand("RAID_SPECTATE")}
                  className="rounded bg-slate-700 px-2 py-1 text-[11px] text-slate-100 hover:bg-slate-600"
                >
                  Spectate
                </button>
                <button
                  type="button"
                  data-testid="raid-leave-btn"
                  onClick={() => requestRaidCommand("RAID_LEAVE")}
                  className="rounded bg-slate-800 px-2 py-1 text-[11px] text-slate-300 hover:bg-slate-700"
                >
                  Leave
                </button>
                {currentLabyrinthZone === "LABYRINTH_BOSS_CHAMBER" &&
                  (raidState.state === "ACTIVE" || raidState.state === "LOBBY") && (
                  <button
                    type="button"
                    data-testid="raid-strike-btn"
                    onClick={() => requestRaidCommand("RAID_ATTACK_BOSS", "basic_attack")}
                    className="rounded bg-rose-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-rose-500"
                  >
                    Strike Boss
                  </button>
                )}
              </div>

              <div className="max-h-24 space-y-1 overflow-y-auto border-t border-slate-800 pt-1.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Raid Roster ({raidState.participants.length})
                </div>
                {raidState.participants.map((p) => (
                  <div key={p.characterId} className="flex items-center justify-between text-[11px]">
                    <span className={p.isDead ? "text-rose-400 line-through" : "text-slate-200"}>
                      {p.name} (Lv.{p.level})
                    </span>
                    <span className="text-[10px] text-slate-400">
                      {p.role === "SPECTATOR" ? "Spectator" : p.isDead ? "Down" : "Active"}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
