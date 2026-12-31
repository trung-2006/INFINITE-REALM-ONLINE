import {
  AbstractMesh,
  Mesh,
  MeshBuilder,
  Scene,
  ShadowGenerator,
  Vector3,
} from "@babylonjs/core";
import type { CityMaterialManager } from "./CityMaterialManager";
import type { CityLandmarkSpec, CityMaterialKey } from "./CityTypes";

export interface AnimatedCityNode {
  readonly mesh: AbstractMesh;
  readonly mode: "spin" | "bob";
  readonly baseY: number;
  readonly speed: number;
}

export interface BuiltCityLandmarks {
  readonly meshes: Mesh[];
  readonly animatedNodes: AnimatedCityNode[];
}

type BucketMap = Map<CityMaterialKey, Mesh[]>;

function pushBaked(
  buckets: BucketMap,
  matKey: CityMaterialKey,
  mesh: Mesh,
  pos: Vector3,
  rot?: Vector3,
  scale?: Vector3,
): void {
  mesh.position.copyFrom(pos);
  if (rot) mesh.rotation.copyFrom(rot);
  if (scale) mesh.scaling.copyFrom(scale);
  mesh.computeWorldMatrix(true);
  mesh.bakeTransformIntoVertices(mesh.getWorldMatrix());
  mesh.position.set(0, 0, 0);
  mesh.rotation.set(0, 0, 0);
  mesh.scaling.set(1, 1, 1);
  let arr = buckets.get(matKey);
  if (!arr) {
    arr = [];
    buckets.set(matKey, arr);
  }
  arr.push(mesh);
}

/**
 * Constructs high-silhouette Anime Fantasy landmarks for Sanctuary Capital:
 * Dawnspire Citadel (115m), Cathedral of Dawn (70m), Grand Clock Tower, Sun Fountain,
 * Monumental North Gate, Defensive Curtain & 700m Outer Perimeter Walls, Main Market Hall,
 * City Hall, Dawn Obelisk, and Walkable Observation Terrace.
 */
export class CityLandmarkBuilder {
  private readonly scene: Scene;
  private readonly materials: CityMaterialManager;
  private readonly shadowGenerator?: ShadowGenerator;

  constructor(
    scene: Scene,
    materials: CityMaterialManager,
    shadowGenerator?: ShadowGenerator,
  ) {
    this.scene = scene;
    this.materials = materials;
    this.shadowGenerator = shadowGenerator;
  }

  public build(landmarks: readonly CityLandmarkSpec[]): BuiltCityLandmarks {
    const meshes: Mesh[] = [];
    const animatedNodes: AnimatedCityNode[] = [];
    const staticCoreBuckets: BucketMap = new Map();
    const staticOuterBuckets: BucketMap = new Map();

    const addDynamic = (
      mesh: Mesh,
      matKey: CityMaterialKey,
      castShadow = false,
      receiveShadows = false,
    ): Mesh => {
      mesh.material = this.materials.get(matKey);
      mesh.isPickable = false;
      mesh.receiveShadows = receiveShadows;
      if (castShadow && this.shadowGenerator) {
        this.shadowGenerator.addShadowCaster(mesh);
      }
      meshes.push(mesh);
      return mesh;
    };

    for (const spec of landmarks) {
      const targetBuckets = spec.isPlayableCore ? staticCoreBuckets : staticOuterBuckets;
      switch (spec.kind) {
        case "SUN_FOUNTAIN":
          this.buildSunFountain(spec, targetBuckets, addDynamic, animatedNodes);
          break;
        case "CLOCK_TOWER":
          this.buildClockTower(spec, targetBuckets, addDynamic, animatedNodes);
          break;
        case "NORTH_GATE":
          this.buildNorthGate(spec, targetBuckets, addDynamic, animatedNodes);
          break;
        case "DEFENSIVE_WALLS":
          this.buildDefensiveWalls(staticCoreBuckets, staticOuterBuckets);
          break;
        case "OVERLOOK_TERRACE":
          this.buildOverlookTerrace(targetBuckets);
          break;
        case "GRAND_CASTLE":
          this.buildDawnspireCitadel(spec, targetBuckets, addDynamic, animatedNodes);
          break;
        case "CATHEDRAL":
          this.buildCathedralOfDawn(spec, targetBuckets);
          break;
        case "MAIN_MARKET_HALL":
          this.buildMainMarketHall(spec, targetBuckets);
          break;
        case "CITY_HALL":
          this.buildCityHall(spec, targetBuckets);
          break;
        case "DAWN_OBELISK":
          this.buildDawnObelisk(spec, targetBuckets, addDynamic, animatedNodes);
          break;
      }
    }

    this.flushBuckets("city_landmark_core", staticCoreBuckets, true, meshes);
    this.flushBuckets("city_landmark_outer", staticOuterBuckets, false, meshes);

    return { meshes, animatedNodes };
  }

  private flushBuckets(
    prefix: string,
    buckets: BucketMap,
    enableShadows: boolean,
    out: Mesh[],
  ): void {
    for (const [matKey, list] of buckets.entries()) {
      if (list.length === 0) continue;
      const merged =
        list.length === 1
          ? list[0]!
          : Mesh.MergeMeshes(list, true, true, undefined, false, false);
      if (!merged) continue;
      merged.name = `${prefix}_${matKey}`;
      merged.material = this.materials.get(matKey);
      merged.isPickable = false;
      merged.receiveShadows = enableShadows;
      merged.doNotSyncBoundingInfo = true;
      merged.freezeWorldMatrix();
      if (
        enableShadows &&
        this.shadowGenerator &&
        matKey !== "window_warm" &&
        matKey !== "stained_glass" &&
        matKey !== "water_fountain"
      ) {
        this.shadowGenerator.addShadowCaster(merged);
      }
      out.push(merged);
    }
  }

  private buildSunFountain(
    spec: CityLandmarkSpec,
    buckets: BucketMap,
    addDynamic: (mesh: Mesh, mat: CityMaterialKey, cast?: boolean, recv?: boolean) => Mesh,
    animated: AnimatedCityNode[],
  ): void {
    const { x, z } = spec;
    pushBaked(
      buckets,
      "limestone_ivory",
      MeshBuilder.CreateCylinder("fountainBase", { diameter: 5.4, height: 0.72, tessellation: 16 }, this.scene),
      new Vector3(x, 0.36, z),
    );
    pushBaked(
      buckets,
      "gold_trim",
      MeshBuilder.CreateTorus("fountainRim", { diameter: 5.45, thickness: 0.14, tessellation: 24 }, this.scene),
      new Vector3(x, 0.72, z),
    );
    pushBaked(
      buckets,
      "water_fountain",
      MeshBuilder.CreateCylinder("fountainWater", { diameter: 4.75, height: 0.12, tessellation: 16 }, this.scene),
      new Vector3(x, 0.68, z),
    );
    pushBaked(
      buckets,
      "limestone_ivory",
      MeshBuilder.CreateCylinder(
        "fountainSpire",
        { diameterTop: 0.55, diameterBottom: 1.45, height: 2.35, tessellation: 12 },
        this.scene,
      ),
      new Vector3(x, 1.5, z),
    );
    pushBaked(
      buckets,
      "limestone_ivory",
      MeshBuilder.CreateCylinder(
        "fountainUpperBowl",
        { diameterTop: 2.2, diameterBottom: 0.9, height: 0.45, tessellation: 12 },
        this.scene,
      ),
      new Vector3(x, 2.3, z),
    );

    const crystal = addDynamic(
      MeshBuilder.CreatePolyhedron("fountainCrystal", { type: 1, size: 0.72 }, this.scene),
      "magic_cyan",
    );
    crystal.position = new Vector3(x, 3.65, z);
    animated.push({ mesh: crystal, mode: "bob", baseY: 3.65, speed: 1.8 });

    const halo = addDynamic(
      MeshBuilder.CreateTorus("fountainHalo", { diameter: 2.15, thickness: 0.08, tessellation: 32 }, this.scene),
      "gold_trim",
    );
    halo.position = new Vector3(x, 3.65, z);
    halo.rotation.x = Math.PI / 5;
    animated.push({ mesh: halo, mode: "spin", baseY: 3.65, speed: 0.9 });
  }

  private buildClockTower(
    spec: CityLandmarkSpec,
    buckets: BucketMap,
    addDynamic: (mesh: Mesh, mat: CityMaterialKey, cast?: boolean, recv?: boolean) => Mesh,
    animated: AnimatedCityNode[],
  ): void {
    const { x, z } = spec;
    pushBaked(
      buckets,
      "stone_dark",
      MeshBuilder.CreateBox("clockTowerBase", { width: 5.8, height: 3.2, depth: 5.8 }, this.scene),
      new Vector3(x, 1.6, z),
    );
    pushBaked(
      buckets,
      "limestone_ivory",
      MeshBuilder.CreateBox("clockTowerShaft", { width: 4.5, height: 9.2, depth: 4.5 }, this.scene),
      new Vector3(x, 7.6, z),
    );
    // Corner buttresses
    for (const sx of [-1, 1] as const) {
      for (const sz of [-1, 1] as const) {
        pushBaked(
          buckets,
          "stone_dark",
          MeshBuilder.CreateBox(
            `clockButtress_${sx}_${sz}`,
            { width: 0.72, height: 11.4, depth: 0.72 },
            this.scene,
          ),
          new Vector3(x + sx * 2.25, 5.7, z + sz * 2.25),
        );
      }
    }
    pushBaked(
      buckets,
      "gold_trim",
      MeshBuilder.CreateBox("clockTowerCornice", { width: 5.6, height: 0.45, depth: 5.6 }, this.scene),
      new Vector3(x, 12.0, z),
    );
    pushBaked(
      buckets,
      "plaster_timber",
      MeshBuilder.CreateBox("clockTowerBelfry", { width: 4.9, height: 3.5, depth: 4.9 }, this.scene),
      new Vector3(x, 13.7, z),
    );
    const dialOffsets = [
      { dx: 0, dz: 2.52, ry: 0 },
      { dx: 0, dz: -2.52, ry: Math.PI },
      { dx: 2.52, dz: 0, ry: Math.PI / 2 },
      { dx: -2.52, dz: 0, ry: -Math.PI / 2 },
    ] as const;
    dialOffsets.forEach((d, idx) => {
      pushBaked(
        buckets,
        "clock_face",
        MeshBuilder.CreateCylinder(
          `clockDial_${idx}`,
          { diameter: 2.35, height: 0.14, tessellation: 20 },
          this.scene,
        ),
        new Vector3(x + d.dx, 13.7, z + d.dz),
        new Vector3(Math.PI / 2, d.ry, 0),
      );
    });
    pushBaked(
      buckets,
      "roof_royal_blue",
      MeshBuilder.CreateCylinder(
        "clockTowerSpire",
        { diameterTop: 0.12, diameterBottom: 6.4, height: 7.4, tessellation: 4 },
        this.scene,
      ),
      new Vector3(x, 19.1, z),
      new Vector3(0, Math.PI / 4, 0),
    );
    pushBaked(
      buckets,
      "gold_trim",
      MeshBuilder.CreateCylinder(
        "clockTowerFinial",
        { diameterTop: 0.06, diameterBottom: 0.22, height: 2.2, tessellation: 6 },
        this.scene,
      ),
      new Vector3(x, 23.6, z),
    );

    const halo = addDynamic(
      MeshBuilder.CreateTorus("clockTowerHalo", { diameter: 4.5, thickness: 0.13, tessellation: 32 }, this.scene),
      "magic_cyan",
    );
    halo.position = new Vector3(x, 20.8, z);
    halo.rotation.x = Math.PI / 7;
    animated.push({ mesh: halo, mode: "spin", baseY: 20.8, speed: 0.65 });
  }

  private buildNorthGate(
    spec: CityLandmarkSpec,
    buckets: BucketMap,
    addDynamic: (mesh: Mesh, mat: CityMaterialKey, cast?: boolean, recv?: boolean) => Mesh,
    animated: AnimatedCityNode[],
  ): void {
    const gateZ = spec.z;
    for (const side of [-1, 1] as const) {
      const tx = side * 6.8;
      const tag = side > 0 ? "E" : "W";
      pushBaked(
        buckets,
        "limestone_ivory",
        MeshBuilder.CreateCylinder(
          `northGateTower_${tag}`,
          { diameter: 4.6, height: 11.4, tessellation: 12 },
          this.scene,
        ),
        new Vector3(tx, 5.7, gateZ),
      );
      pushBaked(
        buckets,
        "stone_dark",
        MeshBuilder.CreateCylinder(
          `northGateCollar_${tag}`,
          { diameter: 5.2, height: 0.9, tessellation: 12 },
          this.scene,
        ),
        new Vector3(tx, 11.2, gateZ),
      );
      pushBaked(
        buckets,
        "roof_royal_blue",
        MeshBuilder.CreateCylinder(
          `northGateCap_${tag}`,
          { diameterTop: 0.2, diameterBottom: 5.8, height: 4.8, tessellation: 12 },
          this.scene,
        ),
        new Vector3(tx, 14.0, gateZ),
      );
      pushBaked(
        buckets,
        "banner_royal",
        MeshBuilder.CreateBox(
          `northGateBanner_${tag}`,
          { width: 1.05, height: 3.6, depth: 0.14 },
          this.scene,
        ),
        new Vector3(tx, 6.4, gateZ - 2.38),
      );
    }

    pushBaked(
      buckets,
      "stone_dark",
      MeshBuilder.CreateBox("northGateBridge", { width: 13.8, height: 2.5, depth: 3.6 }, this.scene),
      new Vector3(0, 7.6, gateZ),
    );
    pushBaked(
      buckets,
      "limestone_ivory",
      MeshBuilder.CreateBox("northGateParapet", { width: 14.0, height: 0.9, depth: 3.9 }, this.scene),
      new Vector3(0, 9.2, gateZ),
    );

    const crest = addDynamic(
      MeshBuilder.CreatePolyhedron("northGateCrest", { type: 1, size: 0.78 }, this.scene),
      "gold_trim",
    );
    crest.position = new Vector3(0, 10.6, gateZ);
    animated.push({ mesh: crest, mode: "spin", baseY: 10.6, speed: 0.7 });
  }

  private buildDefensiveWalls(coreBuckets: BucketMap, outerBuckets: BucketMap): void {
    // Inner playable curtain walls with 4 open cardinal archways (North z=32, South z=-30, West x=-34, East x=34)
    const innerWalls = [
      { id: "wall_north_w", x: -21.5, z: 32, w: 25, d: 2.2, h: 6.2 },
      { id: "wall_north_e", x: 21.5, z: 32, w: 25, d: 2.2, h: 6.2 },
      { id: "wall_west_s", x: -34, z: -17.5, w: 2.2, d: 25, h: 6.2 },
      { id: "wall_west_n", x: -34, z: 20.5, w: 2.2, d: 23, h: 6.2 },
      { id: "wall_east_s", x: 34, z: -17.5, w: 2.2, d: 25, h: 6.2 },
      { id: "wall_east_n", x: 34, z: 20.5, w: 2.2, d: 23, h: 6.2 },
      { id: "wall_south_w", x: -21, z: -30, w: 26, d: 2.2, h: 5.4 },
      { id: "wall_south_e", x: 21, z: -30, w: 26, d: 2.2, h: 5.4 },
    ] as const;

    for (const seg of innerWalls) {
      pushBaked(
        coreBuckets,
        "stone_dark",
        MeshBuilder.CreateBox(seg.id, { width: seg.w, height: seg.h, depth: seg.d }, this.scene),
        new Vector3(seg.x, seg.h / 2, seg.z),
      );
      pushBaked(
        coreBuckets,
        "limestone_ivory",
        MeshBuilder.CreateBox(
          `${seg.id}_coping`,
          { width: seg.w + 0.4, height: 0.5, depth: seg.d + 0.4 },
          this.scene,
        ),
        new Vector3(seg.x, seg.h + 0.22, seg.z),
      );
    }

    // Overhead stone lintel arches above South, West, and East district passageways (y = 7.6, unobstructed)
    pushBaked(
      coreBuckets,
      "limestone_ivory",
      MeshBuilder.CreateBox("southArchLintel", { width: 17.5, height: 2.1, depth: 3.0 }, this.scene),
      new Vector3(0, 7.6, -30),
    );
    pushBaked(
      coreBuckets,
      "limestone_ivory",
      MeshBuilder.CreateBox("westArchLintel", { width: 3.0, height: 2.1, depth: 15.2 }, this.scene),
      new Vector3(-34, 7.6, 2),
    );
    pushBaked(
      coreBuckets,
      "limestone_ivory",
      MeshBuilder.CreateBox("eastArchLintel", { width: 3.0, height: 2.1, depth: 15.2 }, this.scene),
      new Vector3(34, 7.6, 2),
    );

    // Massive 700m x 700m outer defensive curtain walls (x in [-346, 346], z in [-664, 30], zero z > 34 overlap)
    const outerWalls = [
      { id: "outer_wall_west", x: -346, z: -317, w: 5.0, d: 694, h: 14 },
      { id: "outer_wall_east", x: 346, z: -317, w: 5.0, d: 694, h: 14 },
      { id: "outer_wall_south", x: 0, z: -664, w: 697, d: 5.0, h: 14 },
      { id: "outer_wall_north_w", x: -191, z: 30, w: 314, d: 4.0, h: 12 },
      { id: "outer_wall_north_e", x: 191, z: 30, w: 314, d: 4.0, h: 12 },
    ] as const;

    for (const seg of outerWalls) {
      pushBaked(
        outerBuckets,
        "stone_dark",
        MeshBuilder.CreateBox(seg.id, { width: seg.w, height: seg.h, depth: seg.d }, this.scene),
        new Vector3(seg.x, seg.h / 2, seg.z),
      );
      pushBaked(
        outerBuckets,
        "limestone_ivory",
        MeshBuilder.CreateBox(
          `${seg.id}_top`,
          { width: seg.w + 0.8, height: 1.0, depth: seg.d + 0.8 },
          this.scene,
        ),
        new Vector3(seg.x, seg.h + 0.45, seg.z),
      );
    }

    // 12 Outer Perimeter Bastion Towers around the 700m x 700m fortress ring
    const bastions: readonly [number, number][] = [
      [-346, 30],
      [346, 30],
      [-346, -200],
      [346, -200],
      [-346, -430],
      [346, -430],
      [-346, -664],
      [346, -664],
      [-170, -664],
      [170, -664],
      [-190, 30],
      [190, 30],
    ];
    bastions.forEach(([bx, bz], i) => {
      pushBaked(
        outerBuckets,
        "limestone_ivory",
        MeshBuilder.CreateCylinder(
          `outerBastion_${i}`,
          { diameter: 11, height: 22, tessellation: 10 },
          this.scene,
        ),
        new Vector3(bx, 11, bz),
      );
      pushBaked(
        outerBuckets,
        "roof_royal_blue",
        MeshBuilder.CreateCylinder(
          `outerBastionCap_${i}`,
          { diameterTop: 0.4, diameterBottom: 13.5, height: 10, tessellation: 10 },
          this.scene,
        ),
        new Vector3(bx, 27, bz),
      );
    });
  }

  private buildOverlookTerrace(buckets: BucketMap): void {
    const terraceSteps = [
      { id: "overlook_step1", x: 11.5, z: -16.2, w: 4.8, d: 1.6, h: 0.45 },
      { id: "overlook_step2", x: 11.5, z: -18.0, w: 4.8, d: 2.0, h: 0.9 },
      { id: "overlook_deck", x: 11.5, z: -21.5, w: 6.8, d: 5.0, h: 1.35 },
    ] as const;

    for (const s of terraceSteps) {
      pushBaked(
        buckets,
        "limestone_ivory",
        MeshBuilder.CreateBox(s.id, { width: s.w, height: s.h, depth: s.d }, this.scene),
        new Vector3(s.x, s.h / 2, s.z),
      );
    }
  }

  private buildDawnspireCitadel(
    spec: CityLandmarkSpec,
    buckets: BucketMap,
    addDynamic: (mesh: Mesh, mat: CityMaterialKey, cast?: boolean, recv?: boolean) => Mesh,
    animated: AnimatedCityNode[],
  ): void {
    const { x, z } = spec;
    // Tiered citadel foundation plinth
    pushBaked(
      buckets,
      "stone_dark",
      MeshBuilder.CreateBox("citadelPlinthLower", { width: 124, height: 10, depth: 88 }, this.scene),
      new Vector3(x, 5, z),
    );
    pushBaked(
      buckets,
      "limestone_ivory",
      MeshBuilder.CreateBox("citadelPlinthUpper", { width: 96, height: 16, depth: 66 }, this.scene),
      new Vector3(x, 18, z),
    );
    // Grand Palace Hall
    pushBaked(
      buckets,
      "limestone_ivory",
      MeshBuilder.CreateBox("citadelMainKeep", { width: 64, height: 28, depth: 44 }, this.scene),
      new Vector3(x, 38, z),
    );
    pushBaked(
      buckets,
      "roof_royal_blue",
      MeshBuilder.CreateCylinder(
        "citadelMainRoof",
        { diameter: 52, height: 68, tessellation: 3 },
        this.scene,
      ),
      new Vector3(x, 60, z),
      new Vector3(Math.PI / 6, 0, Math.PI / 2),
      new Vector3(1, 1, 0.72),
    );
    // Glowing stained-glass sanctuary windows on north facade
    for (const wx of [-18, 0, 18]) {
      pushBaked(
        buckets,
        "stained_glass",
        MeshBuilder.CreateBox(
          `citadelWindow_${wx}`,
          { width: 6.5, height: 14, depth: 0.8 },
          this.scene,
        ),
        new Vector3(x + wx, 39, z + 22.3),
      );
    }

    // 4 Corner Royal Keeps with tall blue spires
    const keeps: readonly [number, number, number][] = [
      [-46, -28, 56],
      [46, -28, 56],
      [-46, 28, 52],
      [46, 28, 52],
    ];
    keeps.forEach(([dx, dz, h], i) => {
      pushBaked(
        buckets,
        "limestone_ivory",
        MeshBuilder.CreateCylinder(
          `citadelKeep_${i}`,
          { diameterTop: 12.5, diameterBottom: 15, height: h, tessellation: 12 },
          this.scene,
        ),
        new Vector3(x + dx, h / 2, z + dz),
      );
      pushBaked(
        buckets,
        "gold_trim",
        MeshBuilder.CreateTorus(
          `citadelKeepRing_${i}`,
          { diameter: 14.5, thickness: 0.75, tessellation: 20 },
          this.scene,
        ),
        new Vector3(x + dx, h, z + dz),
      );
      pushBaked(
        buckets,
        "roof_royal_blue",
        MeshBuilder.CreateCylinder(
          `citadelKeepSpire_${i}`,
          { diameterTop: 0.4, diameterBottom: 16.5, height: 26, tessellation: 12 },
          this.scene,
        ),
        new Vector3(x + dx, h + 13, z + dz),
      );
    });

    // Central 112m Dawn Spire (Iconic skyline anchor visible across all 700m)
    pushBaked(
      buckets,
      "limestone_ivory",
      MeshBuilder.CreateCylinder(
        "citadelCentralSpireBody",
        { diameterTop: 11, diameterBottom: 22, height: 48, tessellation: 12 },
        this.scene,
      ),
      new Vector3(x, 68, z),
    );
    pushBaked(
      buckets,
      "roof_royal_blue",
      MeshBuilder.CreateCylinder(
        "citadelCentralSpireCrown",
        { diameterTop: 0.5, diameterBottom: 14, height: 24, tessellation: 12 },
        this.scene,
      ),
      new Vector3(x, 102, z),
    );

    // Animated Rotating Golden Sun Disc above Dawnspire
    const sunDisc = addDynamic(
      MeshBuilder.CreateTorus(
        "citadelSunDisc",
        { diameter: 18, thickness: 1.1, tessellation: 32 },
        this.scene,
      ),
      "gold_trim",
    );
    sunDisc.position = new Vector3(x, 106, z);
    sunDisc.rotation.x = Math.PI / 2;
    animated.push({ mesh: sunDisc, mode: "spin", baseY: 106, speed: 0.35 });

    const sunCore = addDynamic(
      MeshBuilder.CreatePolyhedron("citadelSunCore", { type: 1, size: 4.5 }, this.scene),
      "magic_cyan",
    );
    sunCore.position = new Vector3(x, 106, z);
    animated.push({ mesh: sunCore, mode: "bob", baseY: 106, speed: 1.1 });
  }

  private buildCathedralOfDawn(spec: CityLandmarkSpec, buckets: BucketMap): void {
    const { x, z } = spec;
    // Cruciform stone dais
    pushBaked(
      buckets,
      "stone_dark",
      MeshBuilder.CreateBox("cathedralPlinth", { width: 42, height: 3.5, depth: 64 }, this.scene),
      new Vector3(x, 1.75, z),
    );
    // Main vaulted nave
    pushBaked(
      buckets,
      "limestone_ivory",
      MeshBuilder.CreateBox("cathedralNave", { width: 24, height: 24, depth: 54 }, this.scene),
      new Vector3(x, 15.5, z),
    );
    // Transept
    pushBaked(
      buckets,
      "limestone_ivory",
      MeshBuilder.CreateBox("cathedralTransept", { width: 40, height: 21, depth: 18 }, this.scene),
      new Vector3(x, 14, z - 6),
    );
    // Steep nave roof
    pushBaked(
      buckets,
      "roof_slate",
      MeshBuilder.CreateCylinder(
        "cathedralNaveRoof",
        { diameter: 28, height: 56, tessellation: 3 },
        this.scene,
      ),
      new Vector3(x, 34, z),
      new Vector3(Math.PI / 6, Math.PI / 2, Math.PI / 2),
      new Vector3(1, 1, 0.9),
    );
    // Flying buttresses (5 per side)
    for (const side of [-1, 1] as const) {
      for (let i = -2; i <= 2; i++) {
        pushBaked(
          buckets,
          "limestone_ivory",
          MeshBuilder.CreateBox(
            `cathedralButtress_${side}_${i}`,
            { width: 4.5, height: 18, depth: 2.2 },
            this.scene,
          ),
          new Vector3(x + side * 14.5, 12.5, z + i * 10),
        );
      }
    }
    // Glowing Rose Sun Window on North facade
    pushBaked(
      buckets,
      "stained_glass",
      MeshBuilder.CreateCylinder(
        "cathedralRoseWindow",
        { diameter: 11, height: 0.6, tessellation: 24 },
        this.scene,
      ),
      new Vector3(x, 18.5, z + 27.3),
      new Vector3(Math.PI / 2, 0, 0),
    );
    // Twin 70m Gothic Bell Spires
    for (const side of [-1, 1] as const) {
      const sx = x + side * 11.5;
      const sz = z + 22;
      pushBaked(
        buckets,
        "limestone_ivory",
        MeshBuilder.CreateBox(
          `cathedralTower_${side}`,
          { width: 8.5, height: 42, depth: 8.5 },
          this.scene,
        ),
        new Vector3(sx, 24.5, sz),
      );
      pushBaked(
        buckets,
        "roof_royal_blue",
        MeshBuilder.CreateCylinder(
          `cathedralSpire_${side}`,
          { diameterTop: 0.3, diameterBottom: 10.5, height: 26, tessellation: 6 },
          this.scene,
        ),
        new Vector3(sx, 58, sz),
      );
      pushBaked(
        buckets,
        "gold_trim",
        MeshBuilder.CreateCylinder(
          `cathedralFinial_${side}`,
          { diameterTop: 0.1, diameterBottom: 0.4, height: 5, tessellation: 6 },
          this.scene,
        ),
        new Vector3(sx, 73, sz),
      );
    }
  }

  private buildMainMarketHall(spec: CityLandmarkSpec, buckets: BucketMap): void {
    const { x, z } = spec;
    pushBaked(
      buckets,
      "stone_dark",
      MeshBuilder.CreateBox("marketHallPlinth", { width: 38, height: 1.6, depth: 24 }, this.scene),
      new Vector3(x, 0.8, z),
    );
    // Colonnade pillars
    for (let ix = -3; ix <= 3; ix++) {
      for (const sz of [-1, 1] as const) {
        pushBaked(
          buckets,
          "limestone_ivory",
          MeshBuilder.CreateCylinder(
            `marketPillar_${ix}_${sz}`,
            { diameter: 1.1, height: 8.5, tessellation: 8 },
            this.scene,
          ),
          new Vector3(x + ix * 5.2, 5.8, z + sz * 10.5),
        );
      }
    }
    // Vaulted clerestory body & crimson roof
    pushBaked(
      buckets,
      "plaster_timber",
      MeshBuilder.CreateBox("marketHallUpper", { width: 34, height: 5.5, depth: 18 }, this.scene),
      new Vector3(x, 11.2, z),
    );
    pushBaked(
      buckets,
      "window_warm",
      MeshBuilder.CreateBox("marketHallClerestory", { width: 30, height: 2.2, depth: 18.4 }, this.scene),
      new Vector3(x, 11.8, z),
    );
    pushBaked(
      buckets,
      "roof_crimson",
      MeshBuilder.CreateCylinder(
        "marketHallRoof",
        { diameter: 25, height: 40, tessellation: 3 },
        this.scene,
      ),
      new Vector3(x, 18.5, z),
      new Vector3(Math.PI / 6, 0, Math.PI / 2),
      new Vector3(1, 1, 0.6),
    );
  }

  private buildCityHall(spec: CityLandmarkSpec, buckets: BucketMap): void {
    const { x, z } = spec;
    pushBaked(
      buckets,
      "stone_dark",
      MeshBuilder.CreateBox("cityHallBase", { width: 44, height: 2.5, depth: 30 }, this.scene),
      new Vector3(x, 1.25, z),
    );
    pushBaked(
      buckets,
      "limestone_ivory",
      MeshBuilder.CreateBox("cityHallBody", { width: 38, height: 15, depth: 24 }, this.scene),
      new Vector3(x, 10, z),
    );
    pushBaked(
      buckets,
      "roof_emerald",
      MeshBuilder.CreateSphere(
        "cityHallDome",
        { diameter: 16, segments: 12, slice: 0.55 },
        this.scene,
      ),
      new Vector3(x, 17.5, z),
    );
    pushBaked(
      buckets,
      "gold_trim",
      MeshBuilder.CreateTorus(
        "cityHallDomeRing",
        { diameter: 16.4, thickness: 0.55, tessellation: 24 },
        this.scene,
      ),
      new Vector3(x, 17.6, z),
    );
    for (let i = -2; i <= 2; i++) {
      pushBaked(
        buckets,
        "limestone_ivory",
        MeshBuilder.CreateCylinder(
          `cityHallCol_${i}`,
          { diameter: 1.2, height: 13, tessellation: 8 },
          this.scene,
        ),
        new Vector3(x + i * 5.5, 9, z + 13.5),
      );
    }
  }

  private buildDawnObelisk(
    spec: CityLandmarkSpec,
    buckets: BucketMap,
    addDynamic: (mesh: Mesh, mat: CityMaterialKey, cast?: boolean, recv?: boolean) => Mesh,
    animated: AnimatedCityNode[],
  ): void {
    const { x, z } = spec;
    pushBaked(
      buckets,
      "stone_dark",
      MeshBuilder.CreateCylinder("obeliskDais", { diameter: 14, height: 1.8, tessellation: 8 }, this.scene),
      new Vector3(x, 0.9, z),
    );
    pushBaked(
      buckets,
      "limestone_ivory",
      MeshBuilder.CreateCylinder(
        "obeliskShaft",
        { diameterTop: 1.8, diameterBottom: 4.8, height: 24, tessellation: 4 },
        this.scene,
      ),
      new Vector3(x, 13.8, z),
      new Vector3(0, Math.PI / 4, 0),
    );
    pushBaked(
      buckets,
      "magic_cyan",
      MeshBuilder.CreateTorus("obeliskRune1", { diameter: 4.1, thickness: 0.25, tessellation: 16 }, this.scene),
      new Vector3(x, 10, z),
    );
    pushBaked(
      buckets,
      "magic_cyan",
      MeshBuilder.CreateTorus("obeliskRune2", { diameter: 3.1, thickness: 0.22, tessellation: 16 }, this.scene),
      new Vector3(x, 17, z),
    );
    const orb = addDynamic(
      MeshBuilder.CreatePolyhedron("obeliskOrb", { type: 1, size: 1.8 }, this.scene),
      "gold_trim",
    );
    orb.position = new Vector3(x, 28, z);
    animated.push({ mesh: orb, mode: "bob", baseY: 28, speed: 1.4 });
  }
}
