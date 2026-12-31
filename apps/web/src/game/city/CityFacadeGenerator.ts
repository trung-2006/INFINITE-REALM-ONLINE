import { MeshBuilder, Scene, Vector3 } from "@babylonjs/core";
import type { CityMeshPart } from "./CityRoofGenerator";
import type { CityBuildingSpec, CityLODLevel } from "./CityTypes";

/**
 * Generates procedural facade details for Anime Fantasy buildings:
 * stone plinths, timber beams, doorways, multi-floor glowing mullioned windows,
 * balconies, shop awnings, and stone buttresses.
 */
export function generateBuildingFacadeParts(
  scene: Scene,
  spec: CityBuildingSpec,
  plinthH: number,
  totalWallH: number,
  lod: CityLODLevel,
): CityMeshPart[] {
  const parts: CityMeshPart[] = [];
  const { id, width: w, depth: d, floors, floorHeight } = spec;

  if (lod >= 2) {
    return parts;
  }

  // 1. Front doorway (+Z facade)
  const doorH = Math.min(2.4, floorHeight * 0.72);
  const doorW = spec.archetype === "GUILD_HALL" || spec.archetype === "RELIGIOUS_CHAPEL" ? 2.1 : 1.45;
  const door = MeshBuilder.CreateBox(`${id}_door`, { width: doorW, height: doorH, depth: 0.22 }, scene);
  door.position = new Vector3(0, plinthH + doorH * 0.5, d * 0.5 + 0.04);
  parts.push({ mesh: door, matKey: "timber_dark" });

  // Door frame / arch lintel
  const lintel = MeshBuilder.CreateBox(
    `${id}_lintel`,
    { width: doorW + 0.45, height: 0.32, depth: 0.32 },
    scene,
  );
  lintel.position = new Vector3(0, plinthH + doorH + 0.14, d * 0.5 + 0.06);
  parts.push({ mesh: lintel, matKey: "limestone_ivory" });

  if (lod === 1) {
    return parts;
  }

  // 2. Exposed timber corner posts & floor belt beams (LOD0)
  for (let f = 1; f < floors; f++) {
    const belt = MeshBuilder.CreateBox(
      `${id}_belt_${f}`,
      { width: w + 0.24, height: 0.26, depth: d + 0.24 },
      scene,
    );
    belt.position = new Vector3(0, plinthH + f * floorHeight, 0);
    parts.push({ mesh: belt, matKey: "timber_dark" });
  }

  for (const sx of [-1, 1] as const) {
    for (const sz of [-1, 1] as const) {
      const post = MeshBuilder.CreateBox(
        `${id}_post_${sx}_${sz}`,
        { width: 0.32, height: totalWallH + 0.08, depth: 0.32 },
        scene,
      );
      post.position = new Vector3(sx * (w * 0.5), plinthH + totalWallH * 0.5, sz * (d * 0.5));
      parts.push({ mesh: post, matKey: "timber_dark" });
    }
  }

  // 3. Multi-floor glowing mullioned windows on front (+Z) and back (-Z)
  const winCols = Math.max(2, Math.min(4, Math.floor(w / 2.6)));
  for (let f = 0; f < floors; f++) {
    const wy = plinthH + f * floorHeight + floorHeight * 0.56;
    for (let c = 0; c < winCols; c++) {
      const wx = winCols === 1 ? 0 : -w * 0.34 + (c / (winCols - 1)) * (w * 0.68);
      if (f === 0 && Math.abs(wx) < doorW * 0.65) continue;
      const winFront = MeshBuilder.CreateBox(
        `${id}_winF_${f}_${c}`,
        { width: 1.05, height: 1.25, depth: 0.16 },
        scene,
      );
      winFront.position = new Vector3(wx, wy, d * 0.5 + 0.05);
      parts.push({
        mesh: winFront,
        matKey: spec.archetype === "RELIGIOUS_CHAPEL" ? "stained_glass" : "window_warm",
      });
    }
  }

  // Side windows on upper floor
  if (d >= 5.5) {
    const sideY = plinthH + Math.max(0, floors - 1) * floorHeight + floorHeight * 0.56;
    for (const sx of [-1, 1] as const) {
      const sWin = MeshBuilder.CreateBox(
        `${id}_winS_${sx}`,
        { width: 0.16, height: 1.2, depth: 1.05 },
        scene,
      );
      sWin.position = new Vector3(sx * (w * 0.5 + 0.05), sideY, 0);
      parts.push({ mesh: sWin, matKey: "window_warm" });
    }
  }

  // 4. Optional striped shop/inn awning
  if (spec.hasAwning) {
    const awningW = Math.min(w * 0.72, 4.4);
    const awning = MeshBuilder.CreateBox(
      `${id}_awning`,
      { width: awningW, height: 0.18, depth: 1.55 },
      scene,
    );
    awning.rotation.x = 0.24;
    awning.position = new Vector3(0, plinthH + doorH + 0.45, d * 0.5 + 0.74);
    parts.push({
      mesh: awning,
      matKey: spec.districtId === "COMMERCIAL_DISTRICT" ? "awning_gold" : "awning_crimson",
    });
  }

  // 5. Optional upper-floor balcony
  if (spec.hasBalcony && floors >= 2) {
    const by = plinthH + floorHeight + 0.12;
    const deck = MeshBuilder.CreateBox(
      `${id}_balcDeck`,
      { width: Math.min(w * 0.55, 3.6), height: 0.2, depth: 1.15 },
      scene,
    );
    deck.position = new Vector3(0, by, d * 0.5 + 0.58);
    parts.push({ mesh: deck, matKey: "timber_dark" });

    const rail = MeshBuilder.CreateBox(
      `${id}_balcRail`,
      { width: Math.min(w * 0.55, 3.6), height: 0.72, depth: 0.14 },
      scene,
    );
    rail.position = new Vector3(0, by + 0.44, d * 0.5 + 1.08);
    parts.push({ mesh: rail, matKey: "timber_dark" });
  }

  // 6. Optional stone buttresses (Guild Hall, Chapels, Keeps)
  if (spec.hasButtresses) {
    for (const sx of [-1, 1] as const) {
      for (const bz of [-d * 0.28, d * 0.28]) {
        const buttress = MeshBuilder.CreateBox(
          `${id}_buttress_${sx}_${bz}`,
          { width: 0.75, height: totalWallH * 0.82, depth: 0.75 },
          scene,
        );
        buttress.position = new Vector3(sx * (w * 0.5 + 0.34), plinthH + totalWallH * 0.41, bz);
        parts.push({ mesh: buttress, matKey: "limestone_ivory" });
      }
    }
  }

  // 7. Forge glowing hearth for blacksmith workshops
  if (spec.archetype === "BLACKSMITH_WORKSHOP") {
    const hearth = MeshBuilder.CreateBox(
      `${id}_forgeHearth`,
      { width: 1.6, height: 0.9, depth: 1.2 },
      scene,
    );
    hearth.position = new Vector3(w * 0.35, plinthH + 0.45, d * 0.5 + 0.6);
    parts.push({ mesh: hearth, matKey: "forge_brick" });

    const ember = MeshBuilder.CreateBox(
      `${id}_forgeEmber`,
      { width: 1.1, height: 0.25, depth: 0.75 },
      scene,
    );
    ember.position = new Vector3(w * 0.35, plinthH + 0.95, d * 0.5 + 0.6);
    parts.push({ mesh: ember, matKey: "forge_ember" });
  }

  return parts;
}
