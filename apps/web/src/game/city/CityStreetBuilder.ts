import {
  InstancedMesh,
  Matrix,
  Mesh,
  MeshBuilder,
  Scene,
  ShadowGenerator,
  Vector3,
} from "@babylonjs/core";
import type { CityMaterialManager } from "./CityMaterialManager";
import type { CityMaterialKey, CityStreetSpec } from "./CityTypes";

export interface BuiltCityStreets {
  readonly meshes: Mesh[];
  readonly instances: InstancedMesh[];
}

function bakeAndCollect(
  bucket: Map<CityMaterialKey, Mesh[]>,
  matKey: CityMaterialKey,
  mesh: Mesh,
  pos: Vector3,
  rotY = 0,
  rotX = 0,
): void {
  mesh.position.copyFrom(pos);
  mesh.rotation.y = rotY;
  mesh.rotation.x = rotX;
  mesh.computeWorldMatrix(true);
  mesh.bakeTransformIntoVertices(mesh.getWorldMatrix());
  mesh.position.set(0, 0, 0);
  mesh.rotation.set(0, 0, 0);
  let arr = bucket.get(matKey);
  if (!arr) {
    arr = [];
    bucket.set(matKey, arr);
  }
  arr.push(mesh);
}

/**
 * Constructs Sanctuary Capital's organized road hierarchy (Grand Avenues, District Roads,
 * Alleys, Public Squares, Outer City Foundation Terraces) plus instanced street lamps,
 * planters, ornamental plaza trees, royal banners, and market stalls.
 */
export class CityStreetBuilder {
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

  public build(streets: readonly CityStreetSpec[]): BuiltCityStreets {
    const meshes: Mesh[] = [];
    const instances: InstancedMesh[] = [];
    const buckets = new Map<CityMaterialKey, Mesh[]>();

    // 1. Outer-city stone foundation terraces strictly outside Floor 1 terrain bounds
    //    Terrain chunks cover x in [-96, 96], z in [-64, 160].
    //    City footprint covers x in [-350, 350], z in [-668, 32] (true 700m x 700m). Zero overlap => zero z-fighting.
    const outerSlabs: readonly { id: string; x: number; z: number; w: number; d: number }[] = [
      { id: "cityOuterFoundationSouth", x: 0, z: -367, w: 704, d: 606 },
      { id: "cityOuterFoundationWest", x: -224, z: -15, w: 256, d: 98 },
      { id: "cityOuterFoundationEast", x: 224, z: -15, w: 256, d: 98 },
    ];
    for (const slab of outerSlabs) {
      const m = MeshBuilder.CreateGround(
        slab.id,
        { width: slab.w, height: slab.d, subdivisions: 1 },
        this.scene,
      );
      bakeAndCollect(buckets, "cobble_road", m, new Vector3(slab.x, -0.02, slab.z));
    }

    // 2. Street hierarchy from CityConfig
    for (const st of streets) {
      const y = st.y ?? (st.kind === "PLAZA" ? 0.02 : st.kind === "GRAND_AVENUE" ? 0.017 : 0.014);
      const mat: CityMaterialKey =
        st.mat ?? (st.kind === "PLAZA" ? "cobble_plaza" : "cobble_road");

      if (st.kind === "PLAZA" && st.radius && st.radius > 0) {
        const disc = MeshBuilder.CreateDisc(
          st.id,
          { radius: st.radius, tessellation: 40 },
          this.scene,
        );
        bakeAndCollect(buckets, mat, disc, new Vector3(st.x, y, st.z), st.rotY ?? 0, Math.PI / 2);
      } else if (st.kind === "STAIRS") {
        const steps = 4;
        const stepDepth = st.length / steps;
        const totalH = 0.8;
        for (let i = 0; i < steps; i++) {
          const h = ((i + 1) / steps) * totalH;
          const box = MeshBuilder.CreateBox(
            `${st.id}_s${i}`,
            { width: st.width, height: h, depth: stepDepth },
            this.scene,
          );
          const localZ = -st.length * 0.5 + stepDepth * (i + 0.5);
          const rotY = st.rotY ?? 0;
          const wx = st.x + Math.sin(rotY) * localZ;
          const wz = st.z + Math.cos(rotY) * localZ;
          bakeAndCollect(buckets, "limestone_ivory", box, new Vector3(wx, h * 0.5, wz), rotY);
        }
      } else {
        const ground = MeshBuilder.CreateGround(
          st.id,
          { width: st.width, height: st.length, subdivisions: 1 },
          this.scene,
        );
        bakeAndCollect(buckets, mat, ground, new Vector3(st.x, y, st.z), st.rotY ?? 0);

        // Curbstones along Grand Avenues for architectural depth
        if (st.kind === "GRAND_AVENUE") {
          for (const side of [-1, 1] as const) {
            const curb = MeshBuilder.CreateBox(
              `${st.id}_curb_${side}`,
              { width: 0.45, height: 0.14, depth: st.length },
              this.scene,
            );
            const rotY = st.rotY ?? 0;
            const offset = side * (st.width * 0.5 + 0.22);
            const wx = st.x + Math.cos(rotY) * offset;
            const wz = st.z - Math.sin(rotY) * offset;
            bakeAndCollect(buckets, "limestone_ivory", curb, new Vector3(wx, 0.07, wz), rotY);
          }
        }
      }
    }

    // 3. Central Plaza Golden Sun Mosaic Ring & Cardinal Rays
    const plazaRuneRing = MeshBuilder.CreateTorus(
      "cityPlazaRuneRing",
      { diameter: 28.4, thickness: 0.18, tessellation: 48 },
      this.scene,
    );
    bakeAndCollect(buckets, "gold_trim", plazaRuneRing, new Vector3(0, 0.05, 2));

    const innerSunRing = MeshBuilder.CreateTorus(
      "cityPlazaInnerSunRing",
      { diameter: 11.2, thickness: 0.14, tessellation: 36 },
      this.scene,
    );
    bakeAndCollect(buckets, "gold_trim", innerSunRing, new Vector3(0, 0.05, 2));

    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const ray = MeshBuilder.CreateBox(
        `cityPlazaSunRay_${i}`,
        { width: 0.26, height: 0.04, depth: 8.2 },
        this.scene,
      );
      bakeAndCollect(
        buckets,
        "gold_trim",
        ray,
        new Vector3(Math.sin(a) * 9.8, 0.04, 2 + Math.cos(a) * 9.8),
        a,
      );
    }

    // Merge all static street geometry per material
    for (const [matKey, list] of buckets.entries()) {
      if (list.length === 0) continue;
      const merged =
        list.length === 1
          ? list[0]!
          : Mesh.MergeMeshes(list, true, true, undefined, false, false);
      if (!merged) continue;
      merged.name = `city_streets_${matKey}`;
      merged.material = this.materials.get(matKey);
      merged.isPickable = false;
      merged.receiveShadows = matKey === "cobble_plaza" || matKey === "cobble_road";
      merged.doNotSyncBoundingInfo = true;
      merged.freezeWorldMatrix();
      meshes.push(merged);
    }

    // 4. Instanced Magic Street Lamps (14 exact playable core + outer boulevards)
    const lampPostTpl = MeshBuilder.CreateCylinder(
      "cityLampPostTemplate",
      { diameterTop: 0.14, diameterBottom: 0.26, height: 3.7, tessellation: 8 },
      this.scene,
    );
    lampPostTpl.material = this.materials.get("stone_dark");
    lampPostTpl.isVisible = false;
    lampPostTpl.isPickable = false;
    meshes.push(lampPostTpl);

    const lampGlobeTpl = MeshBuilder.CreateSphere(
      "cityLampGlobeTemplate",
      { diameter: 0.58, segments: 8 },
      this.scene,
    );
    lampGlobeTpl.material = this.materials.get("window_warm");
    lampGlobeTpl.isVisible = false;
    lampGlobeTpl.isPickable = false;
    meshes.push(lampGlobeTpl);

    const lampPositions: readonly [number, number][] = [
      // Playable core (matches lamp_0..13 colliders)
      [-5.2, -16],
      [5.2, -16],
      [-5.2, -8],
      [5.2, -8],
      [-11.5, -5],
      [11.5, -5],
      [-11.5, 9],
      [11.5, 9],
      [-5.2, 16],
      [5.2, 16],
      [-5.2, 25],
      [5.2, 25],
      [-16, 2],
      [16, 2],
      // Outer Royal Avenue lamps (z = -55 to -455)
      [-13, -55],
      [13, -55],
      [-13, -135],
      [13, -135],
      [-13, -215],
      [13, -215],
      [-13, -295],
      [13, -295],
      [-13, -375],
      [13, -375],
      [-13, -455],
      [13, -455],
      // Outer East/West avenues
      [-65, -48],
      [-115, -48],
      [65, -48],
      [115, -48],
      [115, -206],
      [115, -264],
    ];

    lampPositions.forEach(([lx, lz], idx) => {
      const post = lampPostTpl.createInstance(`lampPost_${idx}`);
      post.position = new Vector3(lx, 1.85, lz);
      post.isPickable = false;
      post.freezeWorldMatrix();
      instances.push(post);

      const globe = lampGlobeTpl.createInstance(`lampGlobe_${idx}`);
      globe.position = new Vector3(lx, 3.92, lz);
      globe.isPickable = false;
      globe.freezeWorldMatrix();
      instances.push(globe);
    });

    // 5. Instanced Playable Core Planter Flowerbeds (matches planter_0..7 colliders)
    const planterBoxTpl = MeshBuilder.CreateBox(
      "planterBoxTemplate",
      { width: 2.6, height: 0.55, depth: 1.4 },
      this.scene,
    );
    planterBoxTpl.material = this.materials.get("limestone_ivory");
    planterBoxTpl.isVisible = false;
    planterBoxTpl.isPickable = false;
    meshes.push(planterBoxTpl);

    const blossomTpl = MeshBuilder.CreateSphere(
      "planterBlossomTemplate",
      { diameterX: 2.3, diameterY: 0.65, diameterZ: 1.15, segments: 8 },
      this.scene,
    );
    blossomTpl.material = this.materials.get("blossom_city");
    blossomTpl.isVisible = false;
    blossomTpl.isPickable = false;
    meshes.push(blossomTpl);

    const flowerLocations: readonly [number, number, number][] = [
      [-9.2, -9.2, Math.PI / 4],
      [9.2, -9.2, -Math.PI / 4],
      [-9.2, 13.2, -Math.PI / 4],
      [9.2, 13.2, Math.PI / 4],
      [-12.5, -2.5, Math.PI / 2],
      [12.5, -2.5, Math.PI / 2],
      [-12.5, 6.5, Math.PI / 2],
      [12.5, 6.5, Math.PI / 2],
    ];

    flowerLocations.forEach(([fx, fz, rotY], idx) => {
      const box = planterBoxTpl.createInstance(`planter_${idx}`);
      box.position = new Vector3(fx, 0.275, fz);
      box.rotation.y = rotY;
      box.isPickable = false;
      box.freezeWorldMatrix();
      instances.push(box);

      const bush = blossomTpl.createInstance(`blossom_${idx}`);
      bush.position = new Vector3(fx, 0.68, fz);
      bush.rotation.y = rotY;
      bush.isPickable = false;
      bush.freezeWorldMatrix();
      instances.push(bush);
    });

    // 6. Instanced Playable Core Ornamental City Trees (matches city_tree_0..7 colliders)
    const trunkTpl = MeshBuilder.CreateCylinder(
      "cityTreeTrunkTemplate",
      { diameterTop: 0.32, diameterBottom: 0.5, height: 2.8, tessellation: 8 },
      this.scene,
    );
    trunkTpl.material = this.materials.get("timber_dark");
    trunkTpl.isVisible = false;
    trunkTpl.isPickable = false;
    meshes.push(trunkTpl);

    const crownTpl = MeshBuilder.CreateSphere(
      "cityTreeCrownTemplate",
      { diameter: 3.4, segments: 9 },
      this.scene,
    );
    crownTpl.material = this.materials.get("foliage_city");
    crownTpl.isVisible = false;
    crownTpl.isPickable = false;
    meshes.push(crownTpl);

    const cityTreeLocations: readonly [number, number][] = [
      [-12, 23],
      [12, 23],
      [-27, 23],
      [27, 23],
      [-27, -21],
      [27, -21],
      [-16, -18],
      [16, -24],
    ];

    cityTreeLocations.forEach(([tx, tz], idx) => {
      const trunk = trunkTpl.createInstance(`cityTreeTrunk_${idx}`);
      trunk.position = new Vector3(tx, 1.4, tz);
      trunk.isPickable = false;
      trunk.freezeWorldMatrix();
      instances.push(trunk);

      const crown = crownTpl.createInstance(`cityTreeCrown_${idx}`);
      crown.position = new Vector3(tx, 3.6, tz);
      crown.isPickable = false;
      crown.freezeWorldMatrix();
      if (this.shadowGenerator) {
        this.shadowGenerator.addShadowCaster(crown);
      }
      instances.push(crown);
    });

    // 7. Instanced Market Stalls in Commercial Dawnmarket District
    const stallCanopyTpl = MeshBuilder.CreateBox(
      "cityMarketStallCanopyTpl",
      { width: 4.2, height: 0.22, depth: 2.8 },
      this.scene,
    );
    stallCanopyTpl.material = this.materials.get("awning_crimson");
    stallCanopyTpl.isVisible = false;
    stallCanopyTpl.isPickable = false;
    meshes.push(stallCanopyTpl);

    const stallCounterTpl = MeshBuilder.CreateBox(
      "cityMarketStallCounterTpl",
      { width: 3.8, height: 1.1, depth: 1.4 },
      this.scene,
    );
    stallCounterTpl.material = this.materials.get("timber_dark");
    stallCounterTpl.isVisible = false;
    stallCounterTpl.isPickable = false;
    meshes.push(stallCounterTpl);

    const stallPositions: readonly [number, number, number][] = [
      [86, -212, 0],
      [94, -212, 0],
      [102, -212, 0],
      [128, -212, 0],
      [136, -212, 0],
      [86, -258, Math.PI],
      [94, -258, Math.PI],
      [102, -258, Math.PI],
      [128, -258, Math.PI],
      [136, -258, Math.PI],
    ];

    stallPositions.forEach(([sx, sz, rotY], idx) => {
      const counter = stallCounterTpl.createInstance(`marketCounter_${idx}`);
      counter.position = new Vector3(sx, 0.55, sz);
      counter.rotation.y = rotY;
      counter.isPickable = false;
      counter.freezeWorldMatrix();
      instances.push(counter);

      const canopy = stallCanopyTpl.createInstance(`marketCanopy_${idx}`);
      canopy.position = new Vector3(sx, 2.7, sz);
      canopy.rotation.y = rotY;
      canopy.rotation.x = 0.14;
      canopy.isPickable = false;
      canopy.freezeWorldMatrix();
      instances.push(canopy);
    });

    // 8. Instanced Royal Avenue Banners
    const bannerPoleTpl = MeshBuilder.CreateCylinder(
      "cityBannerPoleTpl",
      { diameter: 0.18, height: 7.2, tessellation: 6 },
      this.scene,
    );
    bannerPoleTpl.material = this.materials.get("gold_trim");
    bannerPoleTpl.isVisible = false;
    bannerPoleTpl.isPickable = false;
    meshes.push(bannerPoleTpl);

    const bannerClothTpl = MeshBuilder.CreateBox(
      "cityBannerClothTpl",
      { width: 1.4, height: 3.4, depth: 0.1 },
      this.scene,
    );
    bannerClothTpl.material = this.materials.get("banner_royal");
    bannerClothTpl.isVisible = false;
    bannerClothTpl.isPickable = false;
    meshes.push(bannerClothTpl);

    const bannerCoords: readonly [number, number][] = [
      [-14, -95],
      [14, -95],
      [-14, -175],
      [14, -175],
      [-14, -255],
      [14, -255],
      [-14, -335],
      [14, -335],
      [-14, -415],
      [14, -415],
    ];
    bannerCoords.forEach(([bx, bz], idx) => {
      const pole = bannerPoleTpl.createInstance(`royalBannerPole_${idx}`);
      pole.position = new Vector3(bx, 3.6, bz);
      pole.isPickable = false;
      pole.freezeWorldMatrix();
      instances.push(pole);

      const cloth = bannerClothTpl.createInstance(`royalBannerCloth_${idx}`);
      cloth.position = new Vector3(bx, 4.9, bz);
      cloth.rotation.y = Math.PI / 2;
      cloth.isPickable = false;
      cloth.freezeWorldMatrix();
      instances.push(cloth);
    });

    void Matrix.Identity;
    return { meshes, instances };
  }
}
