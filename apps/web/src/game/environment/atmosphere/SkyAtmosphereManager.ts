import {
  Color3,
  DynamicTexture,
  Mesh,
  MeshBuilder,
  Scene,
  StandardMaterial,
  Texture,
  Vector3,
} from "@babylonjs/core";
import type {
  AtmosphereBiomeId,
  AtmosphereDefinition,
  WeatherModifiers,
} from "./AtmosphereTypes";

function rgbToHex(r: number, g: number, b: number): string {
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255))).toString(16).padStart(2, "0");
  return `#${c(r)}${c(g)}${c(b)}`;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Anime Fantasy procedural sky dome, celestial sun/moon disc, drifting cloud band,
 * and horizon blending. Strictly overworld-only (skipped inside dungeons) with
 * zero-size canvas disposal for 0-leak map transitions.
 */
export class SkyAtmosphereManager {
  private readonly scene: Scene;
  private readonly definition: AtmosphereDefinition;
  private skyDome: Mesh | null = null;
  private skyMat: StandardMaterial | null = null;
  private skyTex: DynamicTexture | null = null;
  private cloudBand: Mesh | null = null;
  private cloudMat: StandardMaterial | null = null;
  private cloudTex: DynamicTexture | null = null;
  private sunDisc: Mesh | null = null;
  private sunMat: StandardMaterial | null = null;
  private lastGradientKey = "";
  private disposed = false;

  constructor(scene: Scene, definition: AtmosphereDefinition) {
    this.scene = scene;
    this.definition = definition;
  }

  public build(): void {
    if (!this.definition.allowSkyDome || this.skyDome) return;

    // 1. Procedural Sky Gradient Dome
    this.skyTex = new DynamicTexture(
      `skyGrad_${this.definition.id}`,
      { width: 32, height: 128 },
      this.scene,
      false,
    );
    this.skyTex.wrapU = Texture.CLAMP_ADDRESSMODE;
    this.skyTex.wrapV = Texture.CLAMP_ADDRESSMODE;

    this.skyMat = new StandardMaterial(`skyMat_${this.definition.id}`, this.scene);
    this.skyMat.disableLighting = true;
    this.skyMat.emissiveTexture = this.skyTex;
    this.skyMat.backFaceCulling = false;
    this.skyMat.fogEnabled = false;

    this.skyDome = MeshBuilder.CreateSphere(
      `skyDome_${this.definition.id}`,
      { diameter: 1400, segments: 16 },
      this.scene,
    );
    this.skyDome.material = this.skyMat;
    this.skyDome.isPickable = false;
    this.skyDome.infiniteDistance = true;
    this.skyDome.applyFog = false;

    // 2. Soft Drifting Anime Cloud Ring (high overhead, never obscures gameplay)
    this.cloudTex = new DynamicTexture(
      `cloudTex_${this.definition.id}`,
      { width: 256, height: 128 },
      this.scene,
      true,
    );
    this.paintClouds(this.cloudTex);
    this.cloudTex.hasAlpha = true;
    this.cloudTex.wrapU = Texture.WRAP_ADDRESSMODE;
    this.cloudTex.wrapV = Texture.CLAMP_ADDRESSMODE;
    this.cloudTex.uScale = 4;

    this.cloudMat = new StandardMaterial(`cloudMat_${this.definition.id}`, this.scene);
    this.cloudMat.disableLighting = true;
    this.cloudMat.emissiveTexture = this.cloudTex;
    this.cloudMat.opacityTexture = this.cloudTex;
    this.cloudMat.backFaceCulling = false;
    this.cloudMat.alpha = 0.42;
    this.cloudMat.fogEnabled = false;

    this.cloudBand = MeshBuilder.CreateCylinder(
      `skyClouds_${this.definition.id}`,
      { diameter: 1180, height: 240, tessellation: 24, cap: Mesh.NO_CAP },
      this.scene,
    );
    this.cloudBand.position.y = 195;
    this.cloudBand.material = this.cloudMat;
    this.cloudBand.isPickable = false;
    this.cloudBand.infiniteDistance = true;
    this.cloudBand.applyFog = false;

    // 3. Celestial Sun / Moon Disc
    this.sunMat = new StandardMaterial(`sunMat_${this.definition.id}`, this.scene);
    this.sunMat.disableLighting = true;
    this.sunMat.emissiveColor = new Color3(1.0, 0.94, 0.78);
    this.sunMat.fogEnabled = false;

    this.sunDisc = MeshBuilder.CreateSphere(
      `skySun_${this.definition.id}`,
      { diameter: 48, segments: 10 },
      this.scene,
    );
    this.sunDisc.material = this.sunMat;
    this.sunDisc.isPickable = false;
    this.sunDisc.infiniteDistance = true;
    this.sunDisc.applyFog = false;
  }

  public update(
    biome: AtmosphereBiomeId,
    daylight: number,
    sunset: number,
    sunDirection: Vector3,
    weather: WeatherModifiers,
    elapsedSeconds: number,
  ): void {
    if (this.disposed || !this.skyDome || !this.skyTex || !this.cloudBand || !this.cloudMat || !this.sunDisc || !this.sunMat) {
      return;
    }

    // Update procedural gradient in-place only when quantized blended sky state changes (0 new textures/meshes!)
    const key = `${biome}_${Math.round(daylight * 20)}_${Math.round(sunset * 20)}_${Math.round(weather.skyDesaturation * 20)}`;
    if (key !== this.lastGradientKey) {
      this.lastGradientKey = key;
      this.paintSkyGradient(biome, daylight, sunset, weather);
    }

    // Drift clouds smoothly with wind speed
    this.cloudBand.rotation.y = elapsedSeconds * (0.008 + weather.windStrength * 0.025);
    this.cloudMat.alpha = weather.cloudOpacity * lerp(0.55, 1.0, daylight);

    // Position Sun / Moon opposite light direction
    const dist = 610;
    this.sunDisc.position.set(
      -sunDirection.x * dist,
      Math.max(45, -sunDirection.y * dist),
      -sunDirection.z * dist,
    );
    // Smoothly blend celestial disc color between moonlight and sunlit/sunset disc
    const sunR = lerp(0.76, 1.0, daylight);
    const sunG = lerp(0.86, lerp(0.95, 0.65, sunset), daylight);
    const sunB = lerp(1.0, lerp(0.8, 0.35, sunset), daylight);
    this.sunMat.emissiveColor.set(sunR, sunG, sunB);
  }

  public getMeshCount(): number {
    return (this.skyDome ? 1 : 0) + (this.cloudBand ? 1 : 0) + (this.sunDisc ? 1 : 0);
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.skyDome?.dispose(false, false);
    this.cloudBand?.dispose(false, false);
    this.sunDisc?.dispose(false, false);
    this.skyDome = null;
    this.cloudBand = null;
    this.sunDisc = null;

    this.skyMat?.dispose(false, false);
    this.cloudMat?.dispose(false, false);
    this.sunMat?.dispose(false, false);
    this.skyMat = null;
    this.cloudMat = null;
    this.sunMat = null;

    for (const tex of [this.skyTex, this.cloudTex]) {
      if (!tex) continue;
      try {
        const canvas = tex.getContext().canvas;
        canvas.width = 0;
        canvas.height = 0;
      } catch {
        // Ignore
      }
      tex.dispose();
    }
    this.skyTex = null;
    this.cloudTex = null;
  }

  private paintSkyGradient(
    biome: AtmosphereBiomeId,
    daylight: number,
    sunset: number,
    weather: WeatherModifiers,
  ): void {
    if (!this.skyTex) return;
    const profile = this.definition.biomes[biome];
    const ctx = this.skyTex.getContext();
    const w = 32;
    const h = 128;

    const desat = weather.skyDesaturation;
    const zR = lerp(lerp(0.03, profile.skyZenith[0], daylight), 0.38, desat * daylight);
    const zG = lerp(lerp(0.05, profile.skyZenith[1], daylight), 0.43, desat * daylight);
    const zB = lerp(lerp(0.14, profile.skyZenith[2], daylight), 0.5, desat * daylight);

    const hR = lerp(lerp(0.08, lerp(profile.skyHorizon[0], 0.96, sunset * 0.65), daylight), 0.58, desat * daylight);
    const hG = lerp(lerp(0.12, lerp(profile.skyHorizon[1], 0.58, sunset * 0.65), daylight), 0.62, desat * daylight);
    const hB = lerp(lerp(0.24, lerp(profile.skyHorizon[2], 0.42, sunset * 0.65), daylight), 0.68, desat * daylight);

    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0.0, rgbToHex(zR, zG, zB));
    grad.addColorStop(0.42, rgbToHex(lerp(zR, hR, 0.55), lerp(zG, hG, 0.55), lerp(zB, hB, 0.55)));
    grad.addColorStop(0.56, rgbToHex(hR, hG, hB));
    grad.addColorStop(1.0, rgbToHex(hR * 0.55, hG * 0.55, hB * 0.6));
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle starry zenith at night
    if (daylight < 0.25) {
      ctx.fillStyle = "rgba(230,242,255,0.85)";
      for (let i = 0; i < 18; i++) {
        ctx.fillRect((i * 11) % w, (i * 7) % 44, 1, 1);
      }
    }
    this.skyTex.update(false);
  }

  private paintClouds(tex: DynamicTexture): void {
    const ctx = tex.getContext();
    const w = 256;
    const h = 128;
    ctx.clearRect(0, 0, w, h);
    const puffs: readonly [number, number, number, number][] = [
      [36, 62, 34, 16],
      [62, 54, 28, 18],
      [84, 64, 30, 14],
      [152, 70, 38, 16],
      [182, 58, 32, 20],
      [212, 68, 28, 14],
    ];
    for (const [cx, cy, rx, ry] of puffs) {
      const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, rx);
      grad.addColorStop(0, "rgba(255, 255, 255, 0.92)");
      grad.addColorStop(0.65, "rgba(242, 248, 255, 0.45)");
      grad.addColorStop(1, "rgba(242, 248, 255, 0.0)");
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(1, ry / rx);
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.translate(-cx, -cy);
      ctx.fill();
      ctx.restore();
    }
    tex.update(true);
  }
}
