import type {
  AmbientAudioSnapshot,
  AtmosphereBiomeId,
  AtmosphereDefinition,
  WeatherModifiers,
} from "./AtmosphereTypes";

interface AudioLayerNodes {
  readonly gain: GainNode;
}

/**
 * 100% original procedural Web Audio API ambience foundation (zero external unlicensed audio).
 * Supports zone/biome crossfading, distance-attenuated water ambience, weather rain audio,
 * master volume, mute, autoplay-safe lazy unlock, and deterministic cleanup on instance unload.
 */
export class AmbientAudioManager {
  private readonly definition: AtmosphereDefinition;
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private layers: Partial<Record<keyof AmbientAudioSnapshot["layerGains"], AudioLayerNodes>> = {};
  private sources: AudioNode[] = [];
  private unlockHandler: (() => void) | null = null;

  private masterVolume = 0.35;
  private muted = false;
  private activeBiome: AtmosphereBiomeId;
  private layerGains: Record<keyof AmbientAudioSnapshot["layerGains"], number> = {
    city: 0,
    forest: 0,
    wind: 0,
    birds: 0,
    water: 0,
    ruins: 0,
    weather: 0,
  };
  private disposed = false;

  constructor(definition: AtmosphereDefinition) {
    this.definition = definition;
    this.activeBiome = definition.defaultBiome;
    this.attachUnlockListener();
  }

  public setVolume(volume: number): void {
    this.masterVolume = Math.max(0, Math.min(1, volume));
    this.applyMasterGain();
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    this.applyMasterGain();
  }

  public update(
    playerX: number,
    playerZ: number,
    biome: AtmosphereBiomeId,
    isNight: boolean,
    weather: WeatherModifiers,
  ): void {
    if (this.disposed) return;
    this.activeBiome = biome;

    // Distance-attenuated water ambience across Floor 1 water landmarks
    let waterGain = 0;
    for (const src of this.definition.waterAudioSources) {
      const dist = Math.hypot(playerX - src.x, playerZ - src.z);
      if (dist < src.maxDistance) {
        const atten = 1 - dist / src.maxDistance;
        waterGain = Math.max(waterGain, atten * atten * src.baseGain);
      }
    }

    const rain = this.definition.allowOutdoorWeather ? weather.rainIntensity : 0;
    this.layerGains = {
      city: biome === "SANCTUARY_CAPITAL" ? (isNight ? 0.25 : 0.48) : 0,
      forest: biome === "LUMINA_MYSTIC_FOREST" ? 0.55 : biome === "EMERALD_OUTSKIRTS" ? 0.22 : 0,
      wind: biome === "DUNGEON_INTERIOR" ? 0.08 : 0.14 + weather.windStrength * 0.45,
      birds: !isNight && rain < 0.2 && (biome === "EMERALD_OUTSKIRTS" || biome === "LUMINA_MYSTIC_FOREST" || biome === "SANCTUARY_CAPITAL") ? 0.28 : 0,
      water: +waterGain.toFixed(3),
      ruins: biome === "ANCIENT_RUINS" ? 0.48 : biome === "DUNGEON_INTERIOR" ? 0.62 : 0,
      weather: +(rain * 0.65).toFixed(3),
    };

    if (this.ctx && this.ctx.state === "running") {
      const now = this.ctx.currentTime;
      for (const key of Object.keys(this.layerGains) as (keyof typeof this.layerGains)[]) {
        const node = this.layers[key];
        if (node) {
          node.gain.gain.setTargetAtTime(this.layerGains[key] * 0.18, now, 0.25);
        }
      }
    }
  }

  public getSnapshot(): AmbientAudioSnapshot {
    return {
      initialized: this.ctx !== null,
      muted: this.muted,
      masterVolume: this.masterVolume,
      activeBiome: this.activeBiome,
      layerGains: { ...this.layerGains },
    };
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.detachUnlockListener();
    for (const s of this.sources) {
      try {
        if ("stop" in s && typeof (s as AudioScheduledSourceNode).stop === "function") {
          (s as AudioScheduledSourceNode).stop();
        }
        s.disconnect();
      } catch {
        // Ignore already-stopped nodes
      }
    }
    this.sources = [];
    this.layers = {};
    this.masterGain?.disconnect();
    this.masterGain = null;
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }

  private attachUnlockListener(): void {
    if (typeof window === "undefined") return;
    this.unlockHandler = () => {
      this.ensureAudioGraph();
      this.detachUnlockListener();
    };
    window.addEventListener("pointerdown", this.unlockHandler, { passive: true });
    window.addEventListener("keydown", this.unlockHandler, { passive: true });
  }

  private detachUnlockListener(): void {
    if (typeof window === "undefined" || !this.unlockHandler) return;
    window.removeEventListener("pointerdown", this.unlockHandler);
    window.removeEventListener("keydown", this.unlockHandler);
    this.unlockHandler = null;
  }

  private ensureAudioGraph(): void {
    if (this.disposed || this.ctx || typeof window === "undefined") return;
    const AudioCtx =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      const ctx = new AudioCtx();
      this.ctx = ctx;
      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : this.masterVolume;
      master.connect(ctx.destination);
      this.masterGain = master;

      // Build 1-second looping pink/white noise buffer for wind, water, weather, city/forest beds
      const sampleRate = ctx.sampleRate;
      const noiseBuf = ctx.createBuffer(1, sampleRate * 2, sampleRate);
      const data = noiseBuf.getChannelData(0);
      let b0 = 0;
      for (let i = 0; i < data.length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.96 * b0 + white * 0.04;
        data[i] = b0 * 2.5;
      }

      const addFilteredNoise = (
        key: keyof AmbientAudioSnapshot["layerGains"],
        filterType: BiquadFilterType,
        freq: number,
        q: number,
      ) => {
        const src = ctx.createBufferSource();
        src.buffer = noiseBuf;
        src.loop = true;
        const filter = ctx.createBiquadFilter();
        filter.type = filterType;
        filter.frequency.value = freq;
        filter.Q.value = q;
        const gain = ctx.createGain();
        gain.gain.value = 0;
        src.connect(filter);
        filter.connect(gain);
        gain.connect(master);
        src.start();
        this.sources.push(src, filter, gain);
        this.layers[key] = { gain };
      };

      const addToneBed = (
        key: keyof AmbientAudioSnapshot["layerGains"],
        freq: number,
        type: OscillatorType,
      ) => {
        const osc = ctx.createOscillator();
        osc.type = type;
        osc.frequency.value = freq;
        const gain = ctx.createGain();
        gain.gain.value = 0;
        osc.connect(gain);
        gain.connect(master);
        osc.start();
        this.sources.push(osc, gain);
        this.layers[key] = { gain };
      };

      addFilteredNoise("wind", "bandpass", 320, 1.4);
      addFilteredNoise("water", "bandpass", 920, 0.9);
      addFilteredNoise("weather", "highpass", 1400, 0.7);
      addFilteredNoise("forest", "bandpass", 620, 1.8);
      addToneBed("city", 196, "sine");
      addToneBed("birds", 1480, "sine");
      addToneBed("ruins", 72, "triangle");

      if (ctx.state === "suspended") {
        void ctx.resume().catch(() => {});
      }
    } catch {
      // Safe no-op in restricted headless audio environments
    }
  }

  private applyMasterGain(): void {
    if (!this.ctx || !this.masterGain) return;
    this.masterGain.gain.setTargetAtTime(
      this.muted ? 0 : this.masterVolume,
      this.ctx.currentTime,
      0.08,
    );
  }
}
