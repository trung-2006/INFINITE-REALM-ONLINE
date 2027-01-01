import {
  Color4,
  DynamicTexture,
  ParticleSystem,
  Scene,
  Vector3,
} from "@babylonjs/core";
import type {
  AtmosphereBiomeId,
  AtmosphereDefinition,
  WeatherModifiers,
} from "./AtmosphereTypes";

/**
 * Budgeted environmental particle layers (pollen, fireflies, dust, falling leaves,
 * rain streaks, ambient magical motes) sharing a single 64x64 procedural soft-glow
 * texture and zero extra scene meshes.
 */
export class EnvironmentalParticleManager {
  private readonly scene: Scene;
  private readonly definition: AtmosphereDefinition;
  private particleTex: DynamicTexture | null = null;
  private readonly emitterPos = new Vector3(0, 6, 0);
  private readonly systems = new Map<
    "pollen" | "fireflies" | "dust" | "leaves" | "rain" | "magic",
    ParticleSystem
  >();
  private activeBudget = 0;
  private disposed = false;

  constructor(scene: Scene, definition: AtmosphereDefinition) {
    this.scene = scene;
    this.definition = definition;
  }

  public build(): void {
    if (this.particleTex) return;
    this.particleTex = this.createSoftParticleTexture();

    const makeSystem = (
      id: "pollen" | "fireflies" | "dust" | "leaves" | "rain" | "magic",
      capacity: number,
      opts: {
        minSize: number;
        maxSize: number;
        minLife: number;
        maxLife: number;
        color1: Color4;
        color2: Color4;
        dir1: Vector3;
        dir2: Vector3;
        gravity: Vector3;
        minBox: Vector3;
        maxBox: Vector3;
      },
    ): ParticleSystem => {
      const ps = new ParticleSystem(`envPart_${this.definition.id}_${id}`, capacity, this.scene);
      ps.particleTexture = this.particleTex;
      ps.emitter = this.emitterPos;
      ps.minEmitBox = opts.minBox;
      ps.maxEmitBox = opts.maxBox;
      ps.minSize = opts.minSize;
      ps.maxSize = opts.maxSize;
      ps.minLifeTime = opts.minLife;
      ps.maxLifeTime = opts.maxLife;
      ps.color1 = opts.color1;
      ps.color2 = opts.color2;
      ps.colorDead = new Color4(opts.color1.r, opts.color1.g, opts.color1.b, 0);
      ps.direction1 = opts.dir1;
      ps.direction2 = opts.dir2;
      ps.gravity = opts.gravity;
      ps.emitRate = 0;
      ps.blendMode = ParticleSystem.BLENDMODE_ADD;
      ps.start();
      this.systems.set(id, ps);
      return ps;
    };

    // 1. Floating pollen (City / Outskirts daytime)
    makeSystem("pollen", 60, {
      minSize: 0.08,
      maxSize: 0.16,
      minLife: 3.0,
      maxLife: 5.5,
      color1: new Color4(1.0, 0.96, 0.72, 0.72),
      color2: new Color4(0.92, 1.0, 0.78, 0.6),
      dir1: new Vector3(-0.6, -0.15, -0.6),
      dir2: new Vector3(0.6, 0.35, 0.6),
      gravity: new Vector3(0, -0.04, 0),
      minBox: new Vector3(-18, -3, -18),
      maxBox: new Vector3(18, 8, 18),
    });

    // 2. Fireflies (Lumina Forest & Nighttime)
    makeSystem("fireflies", 70, {
      minSize: 0.11,
      maxSize: 0.22,
      minLife: 2.4,
      maxLife: 4.8,
      color1: new Color4(0.62, 1.0, 0.76, 0.9),
      color2: new Color4(1.0, 0.92, 0.48, 0.85),
      dir1: new Vector3(-0.45, -0.2, -0.45),
      dir2: new Vector3(0.45, 0.45, 0.45),
      gravity: new Vector3(0, 0.02, 0),
      minBox: new Vector3(-18, -4, -18),
      maxBox: new Vector3(18, 5, 18),
    });

    // 3. Light dust (Ancient Ruins & Dungeon motes)
    makeSystem("dust", 50, {
      minSize: 0.07,
      maxSize: 0.15,
      minLife: 3.2,
      maxLife: 6.0,
      color1: new Color4(0.84, 0.82, 0.78, 0.45),
      color2: new Color4(0.7, 0.74, 0.88, 0.4),
      dir1: new Vector3(-0.3, -0.2, -0.3),
      dir2: new Vector3(0.3, 0.2, 0.3),
      gravity: new Vector3(0, -0.02, 0),
      minBox: new Vector3(-16, -3, -16),
      maxBox: new Vector3(16, 7, 16),
    });

    // 4. Falling leaves (Outskirts & Forest)
    makeSystem("leaves", 45, {
      minSize: 0.14,
      maxSize: 0.24,
      minLife: 2.8,
      maxLife: 5.0,
      color1: new Color4(0.54, 0.92, 0.56, 0.82),
      color2: new Color4(0.96, 0.78, 0.42, 0.78),
      dir1: new Vector3(-0.8, -1.1, -0.8),
      dir2: new Vector3(0.8, -0.5, 0.8),
      gravity: new Vector3(0.25, -0.45, 0.1),
      minBox: new Vector3(-18, 3, -18),
      maxBox: new Vector3(18, 12, 18),
    });

    // 5. Ambient magical motes (Lumina Forest & Sanctuary / Ruins)
    makeSystem("magic", 55, {
      minSize: 0.12,
      maxSize: 0.26,
      minLife: 2.2,
      maxLife: 4.2,
      color1: new Color4(0.42, 0.88, 1.0, 0.85),
      color2: new Color4(0.78, 0.55, 1.0, 0.82),
      dir1: new Vector3(-0.25, 0.35, -0.25),
      dir2: new Vector3(0.25, 0.95, 0.25),
      gravity: new Vector3(0, 0.08, 0),
      minBox: new Vector3(-16, -4, -16),
      maxBox: new Vector3(16, 4, 16),
    });

    // 6. Rain streaks (strictly overworld only)
    if (this.definition.allowOutdoorWeather) {
      const rain = makeSystem("rain", 220, {
        minSize: 0.08,
        maxSize: 0.16,
        minLife: 0.55,
        maxLife: 0.9,
        color1: new Color4(0.72, 0.86, 1.0, 0.65),
        color2: new Color4(0.62, 0.78, 0.95, 0.55),
        dir1: new Vector3(-1.2, -16, -0.5),
        dir2: new Vector3(-0.6, -21, 0.5),
        gravity: new Vector3(0, -9.8, 0),
        minBox: new Vector3(-22, 8, -22),
        maxBox: new Vector3(22, 16, 22),
      });
      rain.minScaleY = 4.2;
      rain.maxScaleY = 6.5;
      rain.minScaleX = 0.22;
      rain.maxScaleX = 0.32;
    }
  }

  public update(
    focusX: number,
    focusY: number,
    focusZ: number,
    biome: AtmosphereBiomeId,
    isNight: boolean,
    weather: WeatherModifiers,
    allowOutdoorWeather = this.definition.allowOutdoorWeather,
  ): void {
    if (this.disposed) return;
    this.emitterPos.set(focusX, focusY + 5.0, focusZ);

    const canRain = allowOutdoorWeather && this.definition.allowOutdoorWeather && biome !== "DUNGEON_INTERIOR";
    const effectiveRain = canRain ? weather.rainIntensity : 0;
    const clearFactor = Math.max(0, 1 - effectiveRain * 1.5);
    const windBoost = 1 + weather.windStrength * 0.9;

    const rates = {
      pollen: !isNight && (biome === "SANCTUARY_CAPITAL" || biome === "EMERALD_OUTSKIRTS")
        ? Math.round(10 * clearFactor)
        : 0,
      fireflies: biome === "LUMINA_MYSTIC_FOREST" || (isNight && biome !== "DUNGEON_INTERIOR")
        ? Math.round(14 * clearFactor)
        : 0,
      dust: biome === "ANCIENT_RUINS" || biome === "DUNGEON_INTERIOR" ? 9 : 0,
      leaves: biome === "EMERALD_OUTSKIRTS" || biome === "LUMINA_MYSTIC_FOREST"
        ? Math.round(7 * windBoost * clearFactor)
        : 0,
      magic: biome === "LUMINA_MYSTIC_FOREST" ? 13 : biome === "SANCTUARY_CAPITAL" || biome === "ANCIENT_RUINS" ? 5 : 0,
      rain: effectiveRain > 0.01 ? Math.round(210 * effectiveRain) : 0,
    };

    let budget = 0;
    for (const [id, ps] of this.systems.entries()) {
      const rate = rates[id];
      ps.emitRate = rate;
      if (rate > 0) {
        budget += ps.getCapacity();
      }
    }
    this.activeBudget = budget;
  }

  public getRainEmitRate(): number {
    return this.systems.get("rain")?.emitRate ?? 0;
  }

  public getSystemCount(): number {
    return this.systems.size;
  }

  public getActiveParticleBudget(): number {
    return this.activeBudget;
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const ps of this.systems.values()) {
      ps.stop();
      ps.dispose(false);
    }
    this.systems.clear();
    if (this.particleTex) {
      try {
        const canvas = this.particleTex.getContext().canvas;
        canvas.width = 0;
        canvas.height = 0;
      } catch {
        // Ignore
      }
      this.particleTex.dispose();
      this.particleTex = null;
    }
  }

  private createSoftParticleTexture(): DynamicTexture {
    const size = 64;
    const tex = new DynamicTexture(
      `envPartTex_${this.definition.id}`,
      { width: size, height: size },
      this.scene,
      true,
    );
    const ctx = tex.getContext();
    ctx.clearRect(0, 0, size, size);
    const grad = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
    grad.addColorStop(0, "rgba(255,255,255,1)");
    grad.addColorStop(0.4, "rgba(255,255,255,0.65)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    tex.hasAlpha = true;
    tex.update(true);
    return tex;
  }
}
