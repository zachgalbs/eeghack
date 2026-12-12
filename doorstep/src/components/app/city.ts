import * as THREE from "three";
import { SPOTS, type Spot } from "@/lib/data";
import domeShader from "@/lib/dome-shader.json";
import map from "@/lib/stuytown.json";
import { at, inside, Kit, pairs, S, seeded, type P3, type Pt } from "./city-kit";
import { facade, gravel, ground, GROUND, ripples, storefront, type Style } from "./city-textures";
import { CLEARINGS, landmarks, REPLACED, shore } from "./landmarks";

export { at, S, seeded };
export const STATUS_HEX = { earns: 0x0d7268, bookable: 0xd99a1e, missing: 0xd0573b } as const;

/** Buildings grow out of the ground; `aStart` is when each one begins. */
function rises<M extends THREE.Material>(material: M, time: { value: number }) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = time;
    shader.vertexShader = "attribute float aStart;\nuniform float uTime;\n" + shader.vertexShader.replace(
      "#include <begin_vertex>",
      "#include <begin_vertex>\nfloat grow = clamp((uTime - aStart) / 1.2, 0.0, 1.0);\ntransformed.y *= 1.0 - pow(1.0 - grow, 4.0);",
    );
  };
  return material;
}

/** Triangles for one material; every face is wound to match the normal it is given. */
class Skin {
  pos: number[] = [];
  normal: number[] = [];
  uv: number[] = [];
  color: number[] = [];
  start: number[] = [];

  /** Points are [map x, height in world units, map y]. */
  tri(points: P3[], uvs: Pt[], colors: THREE.Color[], n: P3, start: number) {
    const [a, b, c] = points.map(([x, y, z]) => [x * S, y, z * S]);
    const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], f = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const facing = (e[1] * f[2] - e[2] * f[1]) * n[0] + (e[2] * f[0] - e[0] * f[2]) * n[1] + (e[0] * f[1] - e[1] * f[0]) * n[2];
    for (const i of facing >= 0 ? [0, 1, 2] : [0, 2, 1]) {
      const [x, y, z] = points[i];
      this.pos.push(x * S, y, z * S);
      this.normal.push(...n);
      this.uv.push(...uvs[i]);
      this.color.push(colors[i].r, colors[i].g, colors[i].b);
      this.start.push(start);
    }
  }
  /** A wall-like strip from p to q between two heights. */
  wall(p: Pt, q: Pt, y0: number, y1: number, u0: number, u1: number, v0: number, v1: number, low: THREE.Color, high: THREE.Color, n: P3, start: number) {
    const a: P3 = [p[0], y0, p[1]], b: P3 = [q[0], y0, q[1]], c: P3 = [q[0], y1, q[1]], d: P3 = [p[0], y1, p[1]];
    this.tri([a, b, c], [[u0, v0], [u1, v0], [u1, v1]], [low, low, high], n, start);
    this.tri([a, c, d], [[u0, v0], [u1, v1], [u0, v1]], [low, high, high], n, start);
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.normal, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.color, 3));
    g.setAttribute("aStart", new THREE.Float32BufferAttribute(this.start, 1));
    return g;
  }
}

type Roof = { pts: Pt[]; top: number; h: number; x: number; y: number; style: Style; plain: boolean };

function buildings(owner: Spot, time: { value: number }) {
  const rand = seeded(7);
  const spotAt = new Map(Object.entries(map.spotBuilding).map(([id, i]) => [i as number, SPOTS.find((s) => s.id === id)!]));
  const styles: Style[] = ["brick", "tenement", "stone", "modern", "glass"];
  const walls = new Map(styles.map((s) => [s, new Skin()]));
  const roofs = new Skin(), trim = new Skin(), shops = new Skin();
  const out: Roof[] = [];
  const white = new THREE.Color(0xffffff);
  const hex = (value: number) => new THREE.Color(value);
  const TINTS = [0xffffff, 0xebded6, 0xf4ecda, 0xdde4e4, 0xddcdc4, 0xf4f2ec];

  (map.buildings as number[][]).forEach((b, index) => {
    const [h, kind] = b;
    let pts = pairs(b, 2);
    const signed = pts.reduce((s, p, i) => { const q = pts[(i + 1) % pts.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0);
    if (signed < 0) pts = pts.reverse();
    const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length;
    const cy = pts.reduce((s, p) => s + p[1], 0) / pts.length;
    const spot = spotAt.get(index);
    if (!spot && (REPLACED.includes(index) || CLEARINGS.some(([x, y, r]) => Math.hypot(cx - x, cy - y) < r))) return;
    const mine = spot?.id === owner.id;
    const meters = mine ? Math.max(h, 30) : h; // the owner's door stands a little proud of its neighbours
    const top = meters * S;
    const start = Math.hypot(cx - owner.x, cy - owner.y) / 420 + rand() * 0.25;
    const pick = rand();
    const style: Style = spot ? "stone" : kind === 0 ? "brick" : kind === 4 ? (pick < 0.6 ? "glass" : "modern") : kind === 5 ? "stone"
      : kind === 3 ? (pick < 0.7 ? "modern" : "glass") : pick < 0.62 ? "tenement" : pick < 0.8 ? "brick" : "stone";
    const tint = mine ? hex(0x3fc7ae) : spot ? hex(STATUS_HEX[spot.status]).lerp(white, 0.4)
      : style === "brick" ? white.clone().multiplyScalar(0.9 + rand() * 0.15) : style === "tenement" ? hex(TINTS[Math.floor(rand() * 6)]) : white.clone().multiplyScalar(0.92 + rand() * 0.12);
    const roofTint = mine ? hex(0x2b3a3d) : spot ? hex(STATUS_HEX[spot.status]) : hex([0x9d9a92, 0x6f7375, 0xc4c1b8, 0xe2e0d8, 0x87817a][Math.floor(rand() * 5)]);
    const cornice = mine ? hex(0xbff3e8) : hex(style === "brick" ? 0xc9bda9 : style === "tenement" ? [0x6b605a, 0xe6e0d2, 0x7d615a][Math.floor(rand() * 3)] : style === "glass" ? 0x9fb3bb : 0xf0ede4);
    const shade = tint.clone().multiplyScalar(0.62); // darker toward the ground, where less sky reaches
    const mid = Math.min(meters, 11);
    const lip = h < 30 && style !== "glass" ? 0.6 : 0.3;
    const shop = h < 30 && kind !== 5 && (spot !== undefined || rand() < 0.6);

    let run = 0;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], q = pts[(i + 1) % pts.length];
      const dx = q[0] - p[0], dy = q[1] - p[1], len = Math.hypot(dx, dy);
      if (!len) continue;
      const ux = dx / len, uy = dy / len;
      const n: P3 = [uy, 0, -ux], back: P3 = [-uy, 0, ux];
      const u0 = run / 7.2, u1 = (run + len) / 7.2;
      run += len;
      const skin = walls.get(style)!;
      skin.wall(p, q, 0, mid * S, u0, u1, 0, mid / 6.4, shade, tint, n, start);
      if (meters > mid) skin.wall(p, q, mid * S, top, u0, u1, mid / 6.4, meters / 6.4, tint, tint, n, start);
      const off = (v: Pt, o: number, along = 0): Pt => [v[0] + uy * o + ux * along, v[1] - ux * o + uy * along];
      // Parapet or cornice: an outer face, an inner face and a cap.
      const a = off(p, lip, -lip), c = off(q, lip, lip), d = off(q, -0.45), e = off(p, -0.45);
      const y0 = top - 0.9 * S, y1 = top + 1.1 * S;
      trim.wall(a, c, y0, y1, 0, 1, 0, 1, cornice, cornice, n, start);
      trim.wall(e, d, top, y1, 0, 1, 0, 1, cornice, cornice, back, start);
      const cap: P3[] = [[a[0], y1, a[1]], [c[0], y1, c[1]], [d[0], y1, d[1]], [e[0], y1, e[1]]];
      const zero: Pt[] = [[0, 0], [0, 0], [0, 0]];
      trim.tri([cap[0], cap[1], cap[2]], zero, [cornice, cornice, cornice], [0, 1, 0], start);
      trim.tri([cap[0], cap[2], cap[3]], zero, [cornice, cornice, cornice], [0, 1, 0], start);
      if (shop && len > 5) {
        shops.wall(off(p, 0.25), off(q, 0.25), 0, 4 * S, 0, len / 8, 0, 1, white, white, n, start);
        const lintel = hex(0x3b3734);
        trim.wall(off(p, 0.5), off(q, 0.5), 4 * S, 4.7 * S, 0, 1, 0, 1, lintel, lintel, n, start);
      }
    }
    for (const face of THREE.ShapeUtils.triangulateShape(pts.map(([x, y]) => new THREE.Vector2(x, y)), [])) {
      roofs.tri(face.map((i): P3 => [pts[i][0], top, pts[i][1]]), face.map((i): Pt => [pts[i][0] / 14, pts[i][1] / 14]), [roofTint, roofTint, roofTint], [0, 1, 0], start);
    }
    out.push({ pts, top: meters, h, x: cx, y: cy, style, plain: !spot });
  });

  const depth = rises(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), time);
  const solid = (skin: Skin, options: THREE.MeshStandardMaterialParameters) => {
    const mesh = new THREE.Mesh(skin.geometry(), rises(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, ...options }), time));
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.customDepthMaterial = depth;
    mesh.frustumCulled = false;
    return mesh;
  };
  const meshes = styles.map((style, i) => {
    const tile = facade(style, 101 + i * 13);
    return solid(walls.get(style)!, { map: tile.map, roughnessMap: tile.surface, metalnessMap: tile.surface, roughness: 1, metalness: 1 });
  });
  meshes.push(solid(roofs, { map: gravel(), roughness: 0.95 }), solid(trim, {}), solid(shops, { map: storefront(), roughness: 0.5 }));
  return { meshes, roofs: out };
}

/** Many copies of one solid; `places` are [x, y, height] in metres, with a turn, size and tint. */
function scatter(geometry: THREE.BufferGeometry, places: { p: P3; turn?: number; size?: number; tint?: number }[], options: THREE.MeshStandardMaterialParameters = {}) {
  const mesh = new THREE.InstancedMesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, ...options }), places.length);
  const o = new THREE.Object3D(), color = new THREE.Color();
  places.forEach(({ p, turn = 0, size = 1, tint = 0xffffff }, i) => {
    o.position.set(p[0] * S, p[2] * S, p[1] * S);
    o.rotation.set(0, turn, 0);
    o.scale.setScalar(size);
    o.updateMatrix();
    mesh.setMatrixAt(i, o.matrix);
    mesh.setColorAt(i, color.setHex(tint));
  });
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return mesh;
}

/** Water towers, lift housings, air handlers, skylights, solar panels and roof gardens. */
function rooftops(roofs: Roof[]) {
  const rand = seeded(23);
  const kinds = ["tank", "shed", "air", "vent", "light", "solar", "garden"] as const;
  const places: Record<(typeof kinds)[number], { p: P3; turn: number; size: number }[]> = { tank: [], shed: [], air: [], vent: [], light: [], solar: [], garden: [] };
  for (const r of roofs) {
    if (!r.plain) continue;
    const xs = r.pts.map((p) => p[0]), ys = r.pts.map((p) => p[1]);
    const x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, d = Math.max(...ys) - y0;
    const want = Math.max(1, Math.min(7, Math.round((w * d) / 130)));
    const used: Pt[] = [];
    for (let tries = 0; used.length < want && tries < 40; tries++) {
      const p: Pt = [x0 + rand() * w, y0 + rand() * d];
      const clear = [[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3]].every(([a, b]) => inside([p[0] + a, p[1] + b], r.pts));
      if (!clear || used.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 6)) continue;
      used.push(p);
      const roll = rand();
      const kind = used.length === 1 && r.h >= 14 && r.h < 45 && roll < 0.35 ? "tank" : used.length === 1 ? "shed"
        : roll < 0.45 ? "air" : roll < 0.68 ? "vent" : roll < 0.78 ? "light" : roll < 0.88 ? "solar" : r.h < 25 ? "garden" : "air";
      places[kind].push({ p: [p[0], p[1], r.top], turn: rand() < 0.5 ? 0 : Math.PI / 2, size: 0.8 + rand() * 0.4 });
    }
  }
  const part = (build: (k: Kit) => void) => { const k = new Kit(); build(k); return k.geometry(); };
  const geometry = {
    tank: part((k) => {
      for (const [a, b] of [[-1.5, -1.5], [1.5, -1.5], [1.5, 1.5], [-1.5, 1.5]]) k.bar([a, b, 0], [a, b, 3], 0.35, 0x3d3833);
      k.cyl(0, 0, 3, 2.5, 2.5, 4.4, 0x8c7b6b, 14);
      for (const z of [3.4, 5, 6.6]) k.cyl(0, 0, z, 2.62, 2.62, 0.18, 0x3d3833, 14);
      k.cone(0, 0, 7.4, 2.8, 2, 0x55463a, 14).bar([2.7, 0, 0], [2.7, 0, 7.4], 0.2, 0x3d3833);
    }),
    shed: part((k) => k.box(0, 0, 0, 5.4, 4.4, 3.2, 0xc3b9a6).box(0, 0, 3.2, 5.9, 4.9, 0.35, 0x6f6c66).box(0.8, 2.25, 0, 1.3, 0.15, 2.3, 0x4a5458).cyl(-1.6, -0.8, 3.5, 0.35, 0.35, 1.6, 0x8d9293, 8)),
    air: part((k) => {
      k.box(0, 0, 0.3, 4, 2.6, 1.5, 0xd5d7d3).box(0, 0, 0, 3.4, 2, 0.3, 0x55595a);
      for (const a of [-1, 1]) k.cyl(a, 0, 1.8, 0.75, 0.75, 0.25, 0x3f4547, 12);
      k.box(2.6, 0, 0.5, 1.4, 0.8, 0.6, 0xaeb3b4);
    }),
    vent: part((k) => k.cyl(0, 0, 0, 0.45, 0.45, 1.2, 0xb4b9ba, 8).cyl(0, 0, 1.2, 0.8, 0.8, 0.35, 0x8c9193, 8).box(1.4, 0.4, 0, 1.2, 1.2, 0.7, 0xe7e5de)),
    light: part((k) => k.box(0, 0, 0, 4.4, 2.6, 0.4, 0x8c8a84).gable(0, 0, 0.4, 4, 2.2, 1.1, 0x7fa9bb, true)),
    solar: part((k) => {
      for (let i = -1; i <= 1; i++) k.add(new THREE.BoxGeometry(5 * S, 0.15 * S, 1.6 * S).rotateX(0.4).translate(0, 0.8 * S, i * 2.1 * S), 0x27456b);
    }),
    garden: part((k) => {
      k.box(0, 0, 0, 5.4, 5.4, 0.45, 0x7ea85c);
      for (const [a, b, c] of [[-1.6, -1.4, 0.9], [1.4, 1.2, 1.1], [1.5, -1.6, 0.7]]) k.ball(a, b, 0.9, c, 0x4f7f45, 0);
    }),
  };
  return kinds.map((kind) => scatter(geometry[kind], places[kind]));
}

/** Street trees along the pavements, and denser planting on lawns and in parks. */
function trees(roofs: Roof[]) {
  const rand = seeded(31);
  const streets = (map.roads as number[][]).filter((r) => r[0] < 3).map((r) => ({ cls: r[0], pts: pairs(r, 1) }));
  const near = (p: Pt) => streets.some(({ cls, pts }) => pts.some((b, i) => {
    if (!i) return false;
    const a = pts[i - 1], dx = b[0] - a[0], dy = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t) < [14, 9, 4][cls];
  }));
  const boxes = roofs.map((r) => ({ r, x0: Math.min(...r.pts.map((p) => p[0])), x1: Math.max(...r.pts.map((p) => p[0])), y0: Math.min(...r.pts.map((p) => p[1])), y1: Math.max(...r.pts.map((p) => p[1])) }));
  const built = ([x, y]: Pt) => boxes.some((b) => x > b.x0 - 2.5 && x < b.x1 + 2.5 && y > b.y0 - 2.5 && y < b.y1 + 2.5 && inside([x, y], b.r.pts));
  const cleared = ([x, y]: Pt) => CLEARINGS.some(([cx, cy, r]) => Math.hypot(x - cx, y - cy) < r + 3) || (x > shore(y) - 24 && y > -90 && y < 130);
  const spots: Pt[] = [];
  const plant = (p: Pt) => { if (p[0] < shore(p[1]) - 4 && !built(p) && !near(p) && !cleared(p)) spots.push(p); };
  for (let x = -305; x < 300; x += 12) for (let y = -218; y < 214; y += 12) {
    if (rand() < 0.6) plant([x + rand() * 9, y + rand() * 9]);
  }
  for (const flat of map.green as number[][]) {
    const poly = pairs(flat);
    const xs = poly.map((p) => p[0]), ys = poly.map((p) => p[1]);
    const x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, h = Math.max(...ys) - y0;
    const n = Math.min(70, Math.floor((w * h) / 260));
    for (let i = 0; i < n; i++) {
      const p: Pt = [x0 + rand() * w, y0 + rand() * h];
      if (inside(p, poly)) plant(p);
    }
  }
  for (const { cls, pts } of streets) {
    if (cls === 2) continue;
    const side = cls === 0 ? 14 : 9.4;
    pts.slice(1).forEach((b, i) => {
      const a = pts[i], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      for (let d = 7; d < len - 5; d += 13) for (const s of [-side, side]) {
        const p: Pt = [a[0] + ((b[0] - a[0]) * d - (b[1] - a[1]) * s) / len, a[1] + ((b[1] - a[1]) * d + (b[0] - a[0]) * s) / len];
        if (rand() < 0.65 && p[0] > -750 && p[0] < 700 && p[1] > -620 && p[1] < 480) plant(p);
      }
    });
  }
  const leafy = () => {
    const k = new Kit();
    k.cyl(0, 0, 0, 0.3, 0.45, 3, 0x6b4f3a, 6);
    for (const [x, y, z, r, c] of [[0, 0, 4.6, 2.5, 0x4f8a45], [1.6, 0.4, 3.9, 1.7, 0x3f7a40], [-1.5, -0.5, 4, 1.8, 0x5d9a48], [0.3, 1.5, 4.4, 1.6, 0x46823f], [-0.4, -1.4, 4.7, 1.6, 0x6aa84f], [0.3, 0.1, 6.4, 1.6, 0x79b457]]) k.ball(x, y, z, r, c);
    return k.geometry();
  };
  const pine = () => {
    const k = new Kit();
    k.cyl(0, 0, 0, 0.3, 0.4, 2, 0x6b4f3a, 6).cone(0, 0, 1.6, 2.4, 4, 0x2f6b45, 9).cone(0, 0, 3.6, 1.9, 3.4, 0x3a7a4d, 9).cone(0, 0, 5.4, 1.3, 2.8, 0x488a56, 9);
    return k.geometry();
  };
  const tints = [0xffffff, 0xdcf0c8, 0xc3dcc8, 0xfff3bf, 0xe6ffe0];
  const look = (p: Pt) => ({ p: [p[0], p[1], 0] as P3, turn: rand() * 6.3, size: 0.65 + rand() * 0.6, tint: tints[Math.floor(rand() * tints.length)] });
  return [scatter(leafy(), spots.filter((_, i) => i % 7).map(look)), scatter(pine(), spots.filter((_, i) => i % 7 === 0).map(look))];
}

/** Street lamps along the avenues and cross-town streets. */
function lamps() {
  const places: { p: P3; turn: number }[] = [];
  for (const r of (map.roads as number[][]).filter((road) => road[0] === 0)) {
    const pts = pairs(r, 1);
    pts.slice(1).forEach((b, i) => {
      const a = pts[i], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      for (let d = 14; d < len; d += 34) places.push({ p: [a[0] + ((b[0] - a[0]) * d + (b[1] - a[1]) * 12) / len, a[1] + ((b[1] - a[1]) * d - (b[0] - a[0]) * 12) / len, 0], turn: Math.atan2(b[0] - a[0], b[1] - a[1]) });
    });
  }
  const k = new Kit();
  k.cyl(0, 0, 0, 0.18, 0.28, 8, 0x3b4346, 6).bar([0, 0, 8], [-2.4, 0, 8.4], 0.2, 0x3b4346).box(-2.6, 0, 8, 1.1, 0.6, 0.35, 0xfff0c2);
  return scatter(k.geometry(), places);
}

const PAINT = [0xf5c518, 0xf5c518, 0xffffff, 0xffffff, 0x2f3a3d, 0x8e979c, 0xb9382c, 0x2e5f9e];

/** Cars parked along side streets, and others moving along the avenues. */
function traffic() {
  const rand = seeded(53);
  const k = new Kit();
  k.box(0, 0, 0.45, 2.1, 4.7, 0.85, 0xffffff).box(0, -0.3, 1.3, 1.9, 2.5, 0.75, 0x5a6b73).box(0, -0.3, 2.05, 1.8, 2.1, 0.12, 0xffffff);
  for (const a of [-1.05, 1.05]) for (const b of [-1.5, 1.5]) k.box(a, b, 0, 0.3, 0.8, 0.8, 0x1b1d1f);
  const body = k.geometry();
  const roads = (map.roads as number[][]).map((r) => ({ cls: r[0], pts: pairs(r, 1) }));

  const parked: { p: P3; turn: number; tint: number }[] = [];
  for (const { pts } of roads.filter((r) => r.cls === 1)) {
    pts.slice(1).forEach((b, i) => {
      const a = pts[i], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      for (let d = 16; d < len - 16; d += 5.8) for (const s of [-5.2, 5.2]) {
        const x = a[0] + ((b[0] - a[0]) * d - (b[1] - a[1]) * s) / len, y = a[1] + ((b[1] - a[1]) * d + (b[0] - a[0]) * s) / len;
        if (rand() < 0.55 && x > -700 && x < 660 && y > -580 && y < 440) parked.push({ p: [x, y, 0.05], turn: Math.atan2(b[0] - a[0], b[1] - a[1]), tint: PAINT[Math.floor(rand() * PAINT.length)] });
      }
    });
  }

  const lanes = roads.filter((r) => r.cls === 0).map(({ pts }) => {
    const path = new THREE.CurvePath<THREE.Vector3>();
    for (let i = 1; i < pts.length; i++) {
      const a = at(...pts[i - 1], 0.05 * S), b = at(...pts[i], 0.05 * S);
      if (a.distanceTo(b) > 0.001) path.add(new THREE.LineCurve3(a, b));
    }
    return { path, length: path.curves.length ? path.getLength() : 0 };
  }).filter((l) => l.length > 2);
  const total = lanes.reduce((s, l) => s + l.length, 0);
  const cars = lanes.flatMap((lane) => Array.from({ length: Math.round((lane.length / total) * 180) }, () => ({ lane, offset: rand(), speed: (6 + rand() * 8) * S, side: (rand() < 0.5 ? 2.8 : 8) * S })));
  const moving = scatter(body, cars.map(() => ({ p: [0, 0, 0] as P3, tint: PAINT[Math.floor(rand() * PAINT.length)] })), { roughness: 0.4, metalness: 0.2 });
  moving.castShadow = false; // the shadow map is only drawn while the city is going up
  const o = new THREE.Object3D(), ahead = new THREE.Vector3();
  const drive = (t: number) => {
    cars.forEach((car, i) => {
      const u = (car.offset + (t * car.speed) / car.lane.length) % 1;
      car.lane.path.getPointAt(u, o.position);
      car.lane.path.getPointAt(Math.min(1, u + 0.01), ahead);
      o.lookAt(ahead);
      o.translateX(-car.side); // keep to the right
      o.updateMatrix();
      moving.setMatrixAt(i, o.matrix);
    });
    moving.instanceMatrix.needsUpdate = true;
  };
  return { meshes: [moving, scatter(body.clone(), parked, { roughness: 0.4, metalness: 0.2 })], drive };
}

/** The painted ground, the East River with its wall and boats. */
function land() {
  const group = new THREE.Group();
  const base = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshStandardMaterial({ color: 0xc9c6bc, roughness: 1 }));
  base.rotation.x = -Math.PI / 2;
  base.position.y = -0.03;
  const painted = new THREE.Mesh(new THREE.PlaneGeometry(GROUND.w * S, GROUND.h * S), new THREE.MeshStandardMaterial({ map: ground(), roughness: 0.95 }));
  painted.rotation.x = -Math.PI / 2;
  painted.position.set((GROUND.x0 + GROUND.w / 2) * S, 0, (GROUND.y0 + GROUND.h / 2) * S);
  painted.receiveShadow = true;

  const normalMap = ripples();
  normalMap.repeat.set(0.22, 0.22);
  const river = new THREE.MeshStandardMaterial({ color: 0x3f8497, roughness: 0.16, metalness: 0.45, normalMap, normalScale: new THREE.Vector2(0.55, 0.55) });
  for (const flat of map.water as number[][]) {
    const shape = new THREE.Shape(pairs(flat).map(([x, y]) => new THREE.Vector2(x * S, -y * S)));
    const water = new THREE.Mesh(new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2).translate(0, 0.012, 0), river);
    water.receiveShadow = true;
    group.add(water);
  }

  const k = new Kit();
  const coast = pairs(map.water[0]).slice(0, -2);
  coast.slice(1).forEach((b, i) => {
    const a = coast[i];
    if (Math.abs(a[1]) > 800 && Math.abs(b[1]) > 800) return;
    k.bar([a[0], a[1], 0.6], [b[0], b[1], 0.6], 2.2, 0xaaa79e).bar([a[0], a[1], 2.2], [b[0], b[1], 2.2], 0.35, 0x40484b);
  });
  for (const [y, out, turn] of [[-420, 120, 0.2], [190, 170, -0.15], [-160, 260, 0.05]]) { // ferries and a tug
    const x = shore(y) + out;
    k.box(x, y, 0.4, 8, 22, 2.2, 0xf4f4f0, turn).box(x, y - 2, 2.6, 6, 11, 2.4, 0x2d6a8f, turn).box(x, y - 2, 5, 6.4, 11.4, 0.4, 0xf4f4f0, turn);
    k.gable(x + 12 * Math.sin(turn), y + 12 * Math.cos(turn), 0.4, 8, 6, 2.2, 0xf4f4f0);
    for (let i = 1; i < 6; i++) k.box(x - (i * 5 + 8) * Math.sin(turn), y - (i * 5 + 8) * Math.cos(turn), 0.3, 3 + i * 1.6, 3, 0.15, 0xd8eef2, turn);
  }
  group.add(base, painted, k.mesh());
  return { group, flow: (t: number) => normalMap.offset.set(t * 0.012, t * 0.02) };
}

/**
 * Turns the city itself black and white. Only Bilt teal survives (the owner's building and the places
 * that earn), and everything drawn over the city, such as pins, marker and route, keeps its own colour.
 */
function monochrome(root: THREE.Object3D) {
  const done = new Set<THREE.Material>();
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const material = o.material as THREE.Material;
    if (done.has(material)) return;
    done.add(material);
    const before = material.onBeforeCompile;
    const key = material.customProgramCacheKey();
    material.onBeforeCompile = (shader, renderer) => {
      before.call(material, shader, renderer);
      shader.fragmentShader = shader.fragmentShader.replace("#include <opaque_fragment>", `#include <opaque_fragment>
        vec3 seen = pow(max(gl_FragColor.rgb, 0.0), vec3(1.0 / 2.2));
        float high = max(seen.r, max(seen.g, seen.b));
        float spread = high - min(seen.r, min(seen.g, seen.b));
        float teal = 0.0;
        if (seen.g >= high && spread > 0.0) {
          float hue = 60.0 * ((seen.b - seen.r) / spread + 2.0);
          teal = smoothstep(150.0, 158.0, hue) * (1.0 - smoothstep(178.0, 186.0, hue)) * smoothstep(0.12, 0.24, spread);
        }
        float grey = dot(gl_FragColor.rgb, vec3(0.2126, 0.7152, 0.0722)) * 0.92 + 0.04; // lifted a little, to stay light
        gl_FragColor.rgb = mix(grey * vec3(0.975, 1.008, 1.0), gl_FragColor.rgb, teal);`);
    };
    material.customProgramCacheKey = () => `${key}|monochrome`;
  });
}

/** The whole neighbourhood, from OpenStreetMap, with its landmarks modelled by hand. */
export function buildCity(owner: Spot) {
  const group = new THREE.Group();
  const time = { value: 0 };
  const terrain = land();
  const built = buildings(owner, time);
  const special = landmarks();
  const cars = traffic();

  // Everything that would look odd mid-air waits for the buildings to finish going up.
  const roofline = new THREE.Group();
  roofline.add(...rooftops(built.roofs));
  roofline.visible = false;

  group.add(terrain.group, ...built.meshes, roofline, ...trees(built.roofs), lamps(), ...cars.meshes, special.group);

  // Steam drifting off the power station's chimneys.
  const puff = new THREE.IcosahedronGeometry(1, 2);
  const steam = special.stacks.flatMap((stack, s) => Array.from({ length: 6 }, (_, i) => {
    const mesh = new THREE.Mesh(puff, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, transparent: true, depthWrite: false }));
    group.add(mesh);
    return { mesh, stack, phase: i / 6 + s * 0.13 };
  }));

  const drive = (t: number) => {
    cars.drive(t);
    terrain.flow(t);
    const up = 1 - Math.pow(1 - Math.min(1, time.value / 2.4), 3);
    special.group.scale.y = Math.max(0.001, up);
    special.cranes.forEach((c) => (c.rotation.y = c.userData.turn + Math.sin(t * 0.12 + c.userData.turn) * 0.7));
    steam.forEach(({ mesh, stack, phase }) => {
      const age = (t * 0.09 + phase) % 1;
      mesh.position.set(stack.x + age * 1.6, stack.y * up + age * 1.5, stack.z - age * 0.5);
      mesh.scale.setScalar(0.14 + age * 0.55);
      mesh.material.opacity = 0.75 * (1 - age) * up;
    });
  };

  monochrome(group);
  return { group, time, roofline, drive };
}

/** The glowing marker around the owner's door: a wide ring of lettering, a beam of light and a shader dome. */
export function beacon(text: string, roof: number) {
  const group = new THREE.Group();
  const c = document.createElement("canvas");
  c.width = 4096;
  c.height = 256;
  const g = c.getContext("2d")!;
  g.fillStyle = "rgba(92,235,170,0.34)";
  g.fillRect(0, 0, 4096, 256);
  g.fillStyle = "rgba(190,255,220,0.95)";
  g.fillRect(0, 0, 4096, 12);
  g.fillRect(0, 244, 4096, 12);
  g.fillStyle = "#033b2c";
  g.font = "600 150px ui-monospace, monospace";
  g.textBaseline = "middle";
  const phrase = `${text.toUpperCase()}  ·  `;
  const repeat = Math.max(1, Math.floor(4096 / g.measureText(phrase).width));
  for (let i = 0; i < repeat; i++) g.fillText(phrase, (i * 4096) / repeat, 134, 4096 / repeat);
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  const glow = (options: THREE.MeshBasicMaterialParameters) => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false, ...options });

  const ring = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.4, 0.82, 128, 1, true), glow({ map: texture }));
  const spin = new THREE.Group();
  spin.position.y = roof + 1.1;
  spin.add(ring);

  const fadeUp = document.createElement("canvas");
  fadeUp.width = 4;
  fadeUp.height = 256;
  const f = fadeUp.getContext("2d")!;
  const ramp = f.createLinearGradient(0, 256, 0, 0);
  ramp.addColorStop(0, "rgba(110,245,180,0.55)");
  ramp.addColorStop(1, "rgba(110,245,180,0)");
  f.fillStyle = ramp;
  f.fillRect(0, 0, 4, 256);
  const beam = new THREE.Mesh(new THREE.BoxGeometry(2, 12, 2), glow({ map: new THREE.CanvasTexture(fadeUp) }));
  beam.position.y = 6;

  const floor = new THREE.Mesh(new THREE.CircleGeometry(3.4, 96), glow({ color: 0x5ceba8, opacity: 0.2 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = 0.04;

  // The dome is a Shader Park sculpture, raymarched inside a small box.
  const dome = new THREE.Mesh(
    new THREE.BoxGeometry(2.5, 1.5, 2.5),
    new THREE.ShaderMaterial({
      vertexShader: domeShader.vert,
      fragmentShader: domeShader.frag,
      uniforms: { time: { value: 0 }, opacity: { value: 1 }, _scale: { value: 2 }, mouse: { value: new THREE.Vector3() }, stepSize: { value: 0.85 }, resolution: { value: new THREE.Vector2(800, 600) } },
      transparent: true,
    }),
  );
  dome.position.y = roof + 0.12;
  group.add(spin, beam, floor, dome);
  return { group, ring: spin, beam, flow: (t: number) => (dome.material.uniforms.time.value = t) };
}
