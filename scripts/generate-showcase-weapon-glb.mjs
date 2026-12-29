/**
 * Generates a valid, spec-compliant binary glTF 2.0 (.glb) Fantasy Broadsword placeholder
 * ("Aether Apprentice Broadsword") with PBR Metallic-Roughness + Emissive crystal pommel,
 * flat/beveled normals, UVs, and origin at the hilt grip for direct socket attachment.
 *
 * License of generated output: CC0-1.0 (INFINITE REALM ONLINE Project — Self-authored Placeholder).
 */
import fs from "node:fs";
import path from "node:path";

const OUT_PATH = path.resolve(
  "C:\\Projects\\INFINITE-REALM-ONLINE\\apps\\web\\public\\assets\\weapons\\aether_broadsword.glb",
);

class MeshAccumulator {
  constructor(name, materialIndex) {
    this.name = name;
    this.materialIndex = materialIndex;
    this.positions = [];
    this.normals = [];
    this.uvs = [];
    this.indices = [];
  }

  addTri(a, b, c, uvA = [0, 0], uvB = [1, 0], uvC = [0.5, 1]) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;

    const base = this.positions.length / 3;
    for (const [p, uv] of [[a, uvA], [b, uvB], [c, uvC]]) {
      this.positions.push(p[0], p[1], p[2]);
      this.normals.push(nx, ny, nz);
      this.uvs.push(uv[0], uv[1]);
    }
    this.indices.push(base, base + 1, base + 2);
  }

  addQuad(a, b, c, d) {
    this.addTri(a, b, c, [0, 0], [1, 0], [1, 1]);
    this.addTri(a, c, d, [0, 0], [1, 1], [0, 1]);
  }

  addBox(cx, cy, cz, sx, sy, sz) {
    const hx = sx / 2, hy = sy / 2, hz = sz / 2;
    const p = [
      [cx - hx, cy - hy, cz + hz],
      [cx + hx, cy - hy, cz + hz],
      [cx + hx, cy + hy, cz + hz],
      [cx - hx, cy + hy, cz + hz],
      [cx - hx, cy - hy, cz - hz],
      [cx + hx, cy - hy, cz - hz],
      [cx + hx, cy + hy, cz - hz],
      [cx - hx, cy + hy, cz - hz],
    ];
    this.addQuad(p[0], p[1], p[2], p[3]); // +Z
    this.addQuad(p[5], p[4], p[7], p[6]); // -Z
    this.addQuad(p[4], p[0], p[3], p[7]); // -X
    this.addQuad(p[1], p[5], p[6], p[2]); // +X
    this.addQuad(p[3], p[2], p[6], p[7]); // +Y
    this.addQuad(p[4], p[5], p[1], p[0]); // -Y
  }

  addCylinder(cx, y0, y1, cz, rBottom, rTop, segs = 12) {
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2;
      const a1 = ((i + 1) / segs) * Math.PI * 2;
      const b0 = [cx + Math.cos(a0) * rBottom, y0, cz + Math.sin(a0) * rBottom];
      const b1 = [cx + Math.cos(a1) * rBottom, y0, cz + Math.sin(a1) * rBottom];
      const t0 = [cx + Math.cos(a0) * rTop, y1, cz + Math.sin(a0) * rTop];
      const t1 = [cx + Math.cos(a1) * rTop, y1, cz + Math.sin(a1) * rTop];
      this.addQuad(b0, b1, t1, t0);
      this.addTri([cx, y1, cz], t0, t1);
      this.addTri([cx, y0, cz], b1, b0);
    }
  }
}

// Materials:
// 0 = Polished Aether Steel (Blade)
// 1 = Forged Royal Gold (Crossguard & Collar)
// 2 = Dark Wrapped Leather (Hilt Grip)
// 3 = Luminous Aether Crystal (Gem & Rune Core)
const blade = new MeshAccumulator("AetherBlade", 0);
const guard = new MeshAccumulator("RoyalCrossguard", 1);
const grip = new MeshAccumulator("WrappedGrip", 2);
const crystal = new MeshAccumulator("AetherGem", 3);

// 1. Diamond-beveled fantasy blade (y = 0.14m -> 1.06m, tip at y = 1.24m)
const segsY = [
  { y: 0.14, hw: 0.056, ht: 0.020 },
  { y: 0.35, hw: 0.052, ht: 0.018 },
  { y: 0.72, hw: 0.044, ht: 0.015 },
  { y: 1.04, hw: 0.032, ht: 0.011 },
];
for (let i = 0; i < segsY.length - 1; i++) {
  const lo = segsY[i], hi = segsY[i + 1];
  const ringLo = [
    [-lo.hw, lo.y, 0],
    [0, lo.y, lo.ht],
    [lo.hw, lo.y, 0],
    [0, lo.y, -lo.ht],
  ];
  const ringHi = [
    [-hi.hw, hi.y, 0],
    [0, hi.y, hi.ht],
    [hi.hw, hi.y, 0],
    [0, hi.y, -hi.ht],
  ];
  for (let s = 0; s < 4; s++) {
    const n = (s + 1) % 4;
    blade.addQuad(ringLo[s], ringLo[n], ringHi[n], ringHi[s]);
  }
}
// Tapered blade tip (y = 1.04 -> 1.24)
const top = segsY[segsY.length - 1];
const tip = [0, 1.24, 0];
const topRing = [
  [-top.hw, top.y, 0],
  [0, top.y, top.ht],
  [top.hw, top.y, 0],
  [0, top.y, -top.ht],
];
for (let s = 0; s < 4; s++) {
  const n = (s + 1) % 4;
  blade.addTri(topRing[s], topRing[n], tip);
}

// 2. Winged gold crossguard + collar + pommel cap
guard.addBox(0, 0.125, 0, 0.28, 0.042, 0.064);
guard.addBox(-0.155, 0.148, 0, 0.06, 0.036, 0.046);
guard.addBox(0.155, 0.148, 0, 0.06, 0.036, 0.046);
guard.addCylinder(0, 0.095, 0.115, 0, 0.032, 0.038, 12);
guard.addCylinder(0, -0.145, -0.115, 0, 0.034, 0.026, 12);

// 3. Ribbed leather grip centered at origin (y = -0.115 .. +0.095)
grip.addCylinder(0, -0.115, 0.095, 0, 0.021, 0.024, 14);
for (const ry of [-0.08, -0.04, 0.0, 0.04, 0.075]) {
  grip.addCylinder(0, ry - 0.008, ry + 0.008, 0, 0.026, 0.026, 14);
}

// 4. Faceted Aether Crystal gem in crossguard + pommel octahedron
function addOctahedron(acc, cx, cy, cz, rx, ry, rz) {
  const topP = [cx, cy + ry, cz];
  const botP = [cx, cy - ry, cz];
  const mid = [
    [cx - rx, cy, cz],
    [cx, cy, cz + rz],
    [cx + rx, cy, cz],
    [cx, cy, cz - rz],
  ];
  for (let i = 0; i < 4; i++) {
    const n = (i + 1) % 4;
    acc.addTri(mid[i], mid[n], topP);
    acc.addTri(mid[n], mid[i], botP);
  }
}
addOctahedron(crystal, 0, 0.128, 0, 0.036, 0.044, 0.044);
addOctahedron(crystal, 0, -0.175, 0, 0.034, 0.042, 0.034);

// Pack all accumulators into a single GLB 2.0 binary
const parts = [blade, guard, grip, crystal];
const binChunks = [];
let byteOffset = 0;
const bufferViews = [];
const accessors = [];
const primitives = [];

function appendBuffer(typedArray, target) {
  const buf = Buffer.from(typedArray.buffer, typedArray.byteOffset, typedArray.byteLength);
  const pad = (4 - (buf.length % 4)) % 4;
  const viewIndex = bufferViews.length;
  bufferViews.push({
    buffer: 0,
    byteOffset,
    byteLength: buf.length,
    ...(target ? { target } : {}),
  });
  binChunks.push(buf);
  if (pad > 0) binChunks.push(Buffer.alloc(pad));
  byteOffset += buf.length + pad;
  return viewIndex;
}

for (const part of parts) {
  const posArr = new Float32Array(part.positions);
  const normArr = new Float32Array(part.normals);
  const uvArr = new Float32Array(part.uvs);
  const idxArr = new Uint16Array(part.indices);

  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (let i = 0; i < posArr.length; i += 3) {
    minX = Math.min(minX, posArr[i]); maxX = Math.max(maxX, posArr[i]);
    minY = Math.min(minY, posArr[i + 1]); maxY = Math.max(maxY, posArr[i + 1]);
    minZ = Math.min(minZ, posArr[i + 2]); maxZ = Math.max(maxZ, posArr[i + 2]);
  }

  const posView = appendBuffer(posArr, 34962);
  const normView = appendBuffer(normArr, 34962);
  const uvView = appendBuffer(uvArr, 34962);
  const idxView = appendBuffer(idxArr, 34963);

  const posAcc = accessors.length;
  accessors.push({
    bufferView: posView,
    componentType: 5126,
    count: posArr.length / 3,
    type: "VEC3",
    min: [minX, minY, minZ],
    max: [maxX, maxY, maxZ],
  });
  const normAcc = accessors.length;
  accessors.push({ bufferView: normView, componentType: 5126, count: normArr.length / 3, type: "VEC3" });
  const uvAcc = accessors.length;
  accessors.push({ bufferView: uvView, componentType: 5126, count: uvArr.length / 2, type: "VEC2" });
  const idxAcc = accessors.length;
  accessors.push({ bufferView: idxView, componentType: 5123, count: idxArr.length, type: "SCALAR" });

  primitives.push({
    attributes: { POSITION: posAcc, NORMAL: normAcc, TEXCOORD_0: uvAcc },
    indices: idxAcc,
    material: part.materialIndex,
  });
}

const binBuffer = Buffer.concat(binChunks);

const gltf = {
  asset: {
    version: "2.0",
    generator: "INFINITE REALM ONLINE Task 019-A GLB Exporter",
    copyright: "CC0-1.0 (INFINITE REALM ONLINE Project Placeholder)",
  },
  scene: 0,
  scenes: [{ name: "AetherBroadswordScene", nodes: [0] }],
  nodes: [{ name: "AetherBroadswordRoot", mesh: 0 }],
  meshes: [{ name: "AetherBroadswordMesh", primitives }],
  materials: [
    {
      name: "PBR_AetherSteel",
      pbrMetallicRoughness: { baseColorFactor: [0.82, 0.88, 0.96, 1.0], metallicFactor: 0.92, roughnessFactor: 0.22 },
    },
    {
      name: "PBR_RoyalGold",
      pbrMetallicRoughness: { baseColorFactor: [0.95, 0.76, 0.28, 1.0], metallicFactor: 0.94, roughnessFactor: 0.28 },
    },
    {
      name: "PBR_WrappedLeather",
      pbrMetallicRoughness: { baseColorFactor: [0.24, 0.14, 0.10, 1.0], metallicFactor: 0.05, roughnessFactor: 0.82 },
    },
    {
      name: "PBR_AetherCrystal",
      pbrMetallicRoughness: { baseColorFactor: [0.28, 0.85, 1.0, 1.0], metallicFactor: 0.15, roughnessFactor: 0.12 },
      emissiveFactor: [0.18, 0.68, 0.95],
    },
  ],
  buffers: [{ byteLength: binBuffer.length }],
  bufferViews,
  accessors,
};

let jsonBuf = Buffer.from(JSON.stringify(gltf), "utf8");
const jsonPad = (4 - (jsonBuf.length % 4)) % 4;
if (jsonPad > 0) jsonBuf = Buffer.concat([jsonBuf, Buffer.alloc(jsonPad, 0x20)]);

const totalLength = 12 + 8 + jsonBuf.length + 8 + binBuffer.length;
const header = Buffer.alloc(12);
header.writeUInt32LE(0x46546c67, 0); // "glTF"
header.writeUInt32LE(2, 4);
header.writeUInt32LE(totalLength, 8);

const jsonHeader = Buffer.alloc(8);
jsonHeader.writeUInt32LE(jsonBuf.length, 0);
jsonHeader.writeUInt32LE(0x4e4f534a, 4); // "JSON"

const binHeader = Buffer.alloc(8);
binHeader.writeUInt32LE(binBuffer.length, 0);
binHeader.writeUInt32LE(0x004e4942, 4); // "BIN\0"

fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
fs.writeFileSync(OUT_PATH, Buffer.concat([header, jsonHeader, jsonBuf, binHeader, binBuffer]));
console.log(`Wrote ${OUT_PATH} (${totalLength} bytes)`);
