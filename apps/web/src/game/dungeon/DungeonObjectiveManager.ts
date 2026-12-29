import type {
  DungeonAreaConfig,
  DungeonDefinition,
  DungeonObjectiveItem,
  DungeonWaveHUDState,
} from "./types/Dungeon.types";

/**
 * Tracks all 5 Dungeon progression objectives and detects which of the 4 Dungeon Areas
 * the player currently stands in.
 */
export class DungeonObjectiveManager {
  private definition: DungeonDefinition | null = null;
  private wave1Cleared = false;
  private wave2Cleared = false;
  private wave3Cleared = false;
  private bossDefeated = false;
  private rewardClaimed = false;

  public reset(definition: DungeonDefinition | null): void {
    this.definition = definition;
    this.wave1Cleared = false;
    this.wave2Cleared = false;
    this.wave3Cleared = false;
    this.bossDefeated = false;
    this.rewardClaimed = false;
  }

  public markWaveCleared(waveNumber: number): void {
    if (waveNumber === 1) {
      this.wave1Cleared = true;
    } else if (waveNumber === 2) {
      this.wave2Cleared = true;
    } else if (waveNumber === 3) {
      this.wave3Cleared = true;
    }
  }

  public markBossDefeated(): void {
    this.bossDefeated = true;
  }

  public markRewardClaimed(): void {
    this.rewardClaimed = true;
  }

  public getCurrentArea(playerZ: number): DungeonAreaConfig | null {
    if (!this.definition) {
      return null;
    }
    for (const area of this.definition.areas) {
      if (playerZ >= area.minZ && playerZ <= area.maxZ) {
        return area;
      }
    }
    return this.definition.areas[0] ?? null;
  }

  public getObjectives(waveHud: DungeonWaveHUDState): readonly DungeonObjectiveItem[] {
    if (!this.definition) {
      return [];
    }
    const w1Total = this.definition.waves[0]?.enemies.length ?? 3;
    const w2Total = this.definition.waves[1]?.enemies.length ?? 3;
    const w3Total = this.definition.waves[2]?.enemies.length ?? 3;

    const w1Done = this.wave1Cleared
      ? w1Total
      : waveHud.currentWave === 1
        ? Math.max(0, waveHud.enemiesTotal - waveHud.enemiesRemaining)
        : 0;
    const w2Done = this.wave2Cleared
      ? w2Total
      : waveHud.currentWave === 2
        ? Math.max(0, waveHud.enemiesTotal - waveHud.enemiesRemaining)
        : 0;
    const w3Done = this.wave3Cleared
      ? w3Total
      : waveHud.currentWave === 3
        ? Math.max(0, waveHud.enemiesTotal - waveHud.enemiesRemaining)
        : 0;

    return [
      {
        id: "obj_wave_1",
        label: "Tiêu diệt Đợt 1 — Hành Lang Đổ Nát",
        current: w1Done,
        target: w1Total,
        completed: this.wave1Cleared,
        active: !this.wave1Cleared,
      },
      {
        id: "obj_wave_2",
        label: "Hoàn thành Đợt 2 & mở Phong Ấn Thánh Điện",
        current: w2Done,
        target: w2Total,
        completed: this.wave2Cleared,
        active: this.wave1Cleared && !this.wave2Cleared,
      },
      {
        id: "obj_wave_3",
        label: "Dọn sạch Thánh Điện Cổ Đại & mở cửa Boss",
        current: w3Done,
        target: w3Total,
        completed: this.wave3Cleared,
        active: this.wave2Cleared && !this.wave3Cleared,
      },
      {
        id: "obj_boss",
        label: "Đánh bại Ancient Ruin Guardian (Lv.5)",
        current: this.bossDefeated ? 1 : 0,
        target: 1,
        completed: this.bossDefeated,
        active: this.wave3Cleared && !this.bossDefeated,
      },
      {
        id: "obj_reward",
        label: "Nhận phần thưởng & thoát khỏi Dungeon",
        current: this.rewardClaimed ? 1 : 0,
        target: 1,
        completed: this.rewardClaimed,
        active: this.bossDefeated && !this.rewardClaimed,
      },
    ];
  }
}
