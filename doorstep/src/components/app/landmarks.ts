import * as THREE from "three";
import map from "@/lib/stuytown.json";
import { at, inside, Kit, pairs, S, seeded, type Pt } from "./city-kit";

const BRICK = 0x977067, DARKBRICK = 0x72574f, STONE = 0xe6dcc6, TRIM = 0xf4efe1, SLATE = 0x49565c, BRONZE = 0x77807e;
const CONCRETE = 0xc9c6bd, DIRT = 0xb08a5e, YELLOW = 0xf2b01e, ORANGE = 0xe8702a, DARK = 0x2e3437, GLASS = 0x41606e, GREEN = 0x5f9457;

/** Generic buildings that a hand-made model replaces. */
export const REPLACED = [615, 778];
export const CLEARINGS: [number, number, number][] = [[-358, -95, 20], [-389, -553, 26], [400, -335, 30], [3, -19, 26]]; // x, y, radius

/** Easternmost dry land at a given northing: the river's edge. */
export function shore(y: number) {
  const ring = pairs(map.water[0]);
  let x = 640;
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length];
    if (a[1] > y !== b[1] > y) x = Math.min(x, a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]));
  });
  return x;
}

/** A tall arched window on a wall that faces south (axis "s") or west (axis "w"). */
function arched(k: Kit, x: number, y: number, z: number, w: number, h: number, axis: "s" | "w") {
  const [bw, bd] = axis === "s" ? [w, 0.6] : [0.6, w];
  k.box(x, y, z, bw + (axis === "s" ? 1 : 0), bd + (axis === "w" ? 1 : 0), 0.8, TRIM).box(x, y, z + 0.8, bw, bd, h, GLASS);
  const arch = new THREE.CylinderGeometry((w / 2) * S, (w / 2) * S, 0.6 * S, 14).rotateX(Math.PI / 2);
  if (axis === "w") arch.rotateY(Math.PI / 2);
  k.add(arch.translate(x * S, (z + 0.8 + h) * S, y * S), GLASS);
}

/** Con Edison's East River generating station, 14th Street at the river. */
function powerStation(k: Kit, stacks: THREE.Vector3[]) {
  k.box(557, 184, 0, 250, 62, 3, 0x8b8f90);
  k.box(505, 188, 3, 130, 50, 30, BRICK).box(505, 188, 33, 134, 54, 2.4, TRIM).box(505, 188, 35.4, 116, 38, 5, DARKBRICK);
  k.box(622, 185, 3, 100, 52, 40, DARKBRICK).box(622, 185, 43, 104, 56, 2.4, TRIM);
  k.gable(505, 188, 40.4, 112, 34, 8, SLATE, true);
  for (let x = 446; x < 566; x += 15) {
    arched(k, x, 213.2, 7, 6.5, 17, "s");
    k.box(x + 7.5, 213.6, 3, 2.4, 1.6, 30, TRIM);
  }
  for (let x = 580; x < 668; x += 13) {
    arched(k, x, 211.4, 9, 6, 24, "s");
    k.box(x + 6.5, 211.8, 3, 2, 1.6, 40, BRICK);
  }
  for (let y = 172; y < 208; y += 13) arched(k, 439.8, y, 7, 6, 17, "w");
  for (const [x, y, h] of [[598, 176, 128], [628, 176, 128], [464, 180, 96], [488, 180, 96]]) {
    k.cyl(x, y, 30, 6, 8.5, h - 30, CONCRETE, 20);
    for (let band = 0; band < 3; band++) k.cyl(x, y, h - 8 - band * 9, 6.35 + band * 0.22, 6.45 + band * 0.22, 4.5, 0xb0675d, 20);
    k.cyl(x, y, h, 7, 7, 1.6, DARK, 20).cyl(x, y, h + 1.6, 4.6, 4.6, 0.6, 0x171a1b, 20);
    stacks.push(at(x, y, (h + 4) * S));
  }
  for (let x = 436; x < 690; x += 16) { // switchyard along the north side
    k.box(x, 140, 0, 9, 7, 5, 0x7f8a8d).bar([x, 140, 5], [x, 140, 11], 0.7, DARK).ball(x, 140, 11.5, 1, TRIM, 0);
    k.bar([x, 140, 11], [x + 16, 140, 11], 0.3, DARK);
  }
  for (const y of [158, 164]) k.bar([440, y, 36], [680, y, 36], 2.2, 0xb8bdbd);
}

function church(k: Kit, x: number, y: number, wall: number, roof: number, twin: boolean) {
  k.box(x, y, 0, 24, 36, 1.2, CONCRETE).box(x, y - 2, 0, 18, 30, 16, wall).gable(x, y - 2, 16, 20, 31, 9, roof);
  for (let v = -12; v <= 8; v += 5) for (const side of [-9.2, 9.2]) {
    k.box(x + side, y + v + 2.5, 0, 1.6, 1.4, 13, TRIM).box(x + side * 0.99, y + v, 4, 0.6, 2.2, 7, GLASS).gable(x + side * 0.99, y + v, 11, 0.7, 2.2, 2, GLASS, true);
  }
  for (const dx of twin ? [-9, 9] : [-6]) {
    const h = twin ? 40 : 34;
    k.box(x + dx, y + 14, 0, 9, 9, h, wall).box(x + dx, y + 14, h, 10.4, 10.4, 1.6, TRIM).box(x + dx, y + 14, h * 0.62, 9.6, 9.6, 1, TRIM);
    k.box(x + dx, y + 18.6, h - 9, 3, 0.6, 6, DARK).box(x + dx + (dx < 0 ? -4.6 : 4.6), y + 14, h - 9, 0.6, 3, 6, DARK);
    k.cone(x + dx, y + 14, h + 1.6, 6.6, twin ? 30 : 24, roof, 4, Math.PI / 4);
    for (const a of [-4.6, 4.6]) for (const b of [-4.6, 4.6]) k.cone(x + dx + a, y + 14 + b, h + 1.6, 1.3, 6, TRIM, 4);
    const tip = h + 1.6 + (twin ? 30 : 24);
    k.bar([x + dx, y + 14, tip - 1], [x + dx, y + 14, tip + 5], 0.6, YELLOW).bar([x + dx - 1.6, y + 14, tip + 3], [x + dx + 1.6, y + 14, tip + 3], 0.6, YELLOW);
  }
  const rose = new THREE.CylinderGeometry(3.4 * S, 3.4 * S, 0.8 * S, 20).rotateX(Math.PI / 2);
  k.add(rose.translate((x + (twin ? 0 : 3)) * S, 13 * S, (y + 13.2) * S), TRIM);
  k.box(x + (twin ? 0 : 3), y + 13.2, 1.2, 4, 0.8, 6, DARKBRICK).gable(x + (twin ? 0 : 3), y + 13.4, 7.2, 5, 1, 2.6, TRIM);
}

/** The fountain and flower beds of Stuyvesant Oval. */
function oval(k: Kit, water: Kit, spray: Kit) {
  const [x, y] = [3, -19];
  k.cyl(x, y, 0, 27, 27, 0.5, STONE, 48).cyl(x, y, 0.5, 25, 25, 0.3, GREEN, 48);
  for (let a = 0; a < 8; a++) {
    const t = (a * Math.PI) / 4;
    k.box(x + Math.cos(t) * 20, y + Math.sin(t) * 20, 0.6, 11, 3.4, 0.4, STONE, -t);
    for (let i = 0; i < 9; i++) {
      const u = t + 0.18 + i * 0.05;
      k.ball(x + Math.cos(u) * 21.5, y + Math.sin(u) * 21.5, 1.3, 1, [0xd8617b, 0xf2c14e, 0xffffff, 0x9a6fc0][a % 4], 0);
    }
  }
  k.cyl(x, y, 0.5, 15.6, 16, 1.6, TRIM, 40).cyl(x, y, 0.5, 3, 3.6, 4, STONE).cyl(x, y, 4.5, 5.5, 2.5, 1, TRIM, 24).cyl(x, y, 5.5, 0.9, 1.2, 3.4, STONE);
  water.cyl(x, y, 1.2, 14.4, 14.4, 1, 0x6fc3d8, 40).cyl(x, y, 5.5, 4.8, 4.8, 0.2, 0xbfe9f2, 24);
  for (let z = 0; z < 6; z++) spray.ball(x, y, 9.4 + z * 1.1, 1.1 - z * 0.12, 0xffffff, 1);
  for (let a = 0; a < 10; a++) {
    const t = (a * Math.PI) / 5;
    for (let i = 1; i <= 7; i++) { // each jet arcs in toward the middle
      const u = i / 8, r = 13 - u * 8;
      spray.ball(x + Math.cos(t) * r, y + Math.sin(t) * r, 2.3 + Math.sin(u * Math.PI) * 4, 0.45, 0xffffff, 0);
    }
  }
}

/** Asser Levy bathhouse and its outdoor pool. */
function bathhouse(k: Kit, water: Kit) {
  const [x, y] = [400, -335];
  k.box(x, y, 0, 42, 22, 13, STONE).box(x, y, 13, 45, 25, 1.6, TRIM).gable(x, y, 14.6, 30, 18, 5, BRONZE, true);
  for (let dx = -15; dx <= 15; dx += 10) arched(k, x + dx, y + 11.1, 2, 5, 6, "s");
  for (let dx = -20; dx <= 20; dx += 10) k.cyl(x + dx, y + 13, 0, 1, 1.1, 13, TRIM);
  k.box(x, y + 34, 0, 46, 24, 0.8, CONCRETE);
  water.box(x, y + 34, 0.5, 38, 16, 0.6, 0x39b7d6);
  for (let v = -4; v <= 4; v += 4) k.box(x, y + 34 + v, 1.1, 36, 0.3, 0.1, TRIM);
}

function crane(k: Kit, x: number, y: number, height: number): THREE.Mesh {
  for (const [a, b] of [[-1.6, -1.6], [1.6, -1.6], [1.6, 1.6], [-1.6, 1.6]]) k.bar([x + a, y + b, 0], [x + a, y + b, height], 0.6, YELLOW);
  for (let z = 0; z < height - 4; z += 4.5) {
    k.bar([x - 1.6, y + 1.6, z], [x + 1.6, y + 1.6, z + 4.5], 0.35, YELLOW).bar([x - 1.6, y - 1.6, z + 4.5], [x - 1.6, y + 1.6, z], 0.35, YELLOW);
    k.bar([x - 1.6, y + 1.6, z], [x + 1.6, y + 1.6, z], 0.35, YELLOW);
  }
  // The jib turns, so it is built about its own mast and placed afterwards.
  const jib = new Kit();
  jib.box(0, 0, -1, 4.6, 4.6, 3, YELLOW).box(2.6, 1, -1, 2.6, 3, 2.6, TRIM);
  for (const v of [-1.1, 1.1]) jib.bar([-15, v, 2], [42, v, 2], 0.6, YELLOW);
  jib.bar([-15, 0, 4.4], [42, 0, 4.4], 0.5, YELLOW);
  for (let u = -15; u < 42; u += 4) for (const v of [-1.1, 1.1]) jib.bar([u, v, 2], [u + 2, 0, 4.4], 0.3, YELLOW).bar([u + 2, 0, 4.4], [u + 4, v, 2], 0.3, YELLOW);
  jib.box(-13, 0, -0.5, 6, 4, 2.6, DARK).bar([0, 0, 2], [0, 0, 12], 0.8, YELLOW).bar([0, 0, 12], [34, 0, 4.4], 0.25, DARK).bar([0, 0, 12], [-14, 0, 4.4], 0.25, DARK);
  jib.bar([30, 0, 2], [30, 0, -18], 0.2, DARK).box(30, 0, -20, 1.2, 1.2, 2, ORANGE).box(30, 0, -23, 9, 2.4, 0.8, 0x8d6e53);
  const mesh = jib.mesh({ metalness: 0.2, roughness: 0.55 });
  mesh.position.copy(at(x, y, height * S));
  mesh.userData.turn = x * 0.01 + y * 0.02;
  return mesh;
}

function digger(k: Kit, x: number, y: number, turn: number) {
  for (const v of [-1.8, 1.8]) k.box(x - v * Math.sin(turn), y + v * Math.cos(turn) * -1, 0, 6, 1.2, 1.2, DARK, turn);
  k.box(x, y, 1.2, 4.2, 3.4, 2.2, ORANGE, turn).box(x, y, 3.4, 2, 2, 1.6, GLASS, turn);
  const u: Pt = [Math.cos(turn), -Math.sin(turn)];
  k.bar([x + u[0] * 2, y + u[1] * 2, 3], [x + u[0] * 6, y + u[1] * 6, 7], 0.8, ORANGE).bar([x + u[0] * 6, y + u[1] * 6, 7], [x + u[0] * 9, y + u[1] * 9, 1.6], 0.6, ORANGE);
  k.box(x + u[0] * 9.4, y + u[1] * 9.4, 0, 2, 2.4, 1.6, DARK, turn);
}

/** A fenced building site: bare concrete frame, scaffold, crane, plant and spoil. */
function site(k: Kit, net: Kit, x: number, y: number, w: number, d: number, floors: number, seed: number) {
  const rand = seeded(seed);
  k.box(x, y, 0, w + 24, d + 20, 0.5, DIRT);
  for (let u = -(w + 24) / 2; u <= (w + 24) / 2; u += 4) for (const v of [-(d + 20) / 2, (d + 20) / 2]) k.box(x + u, y + v, 0.5, 3.6, 0.5, 2.4, rand() < 0.5 ? ORANGE : 0x6f7775);
  for (let v = -(d + 20) / 2; v <= (d + 20) / 2; v += 4) for (const u of [-(w + 24) / 2, (w + 24) / 2]) k.box(x + u, y + v, 0.5, 0.5, 3.6, 2.4, 0x6f7775);
  for (let f = 0; f < floors; f++) {
    const z = 0.5 + f * 3.6;
    const part = f === floors - 1 ? 0.55 : 1; // the top deck is still being poured
    for (let u = -w / 2 + 1; u <= (w * part) - w / 2; u += (w - 2) / 4) for (let v = -d / 2 + 1; v <= d / 2; v += (d - 2) / 3) {
      k.box(x + u, y + v, z, 0.9, 0.9, 3.2, CONCRETE);
      if (f === floors - 1) for (let r = -0.25; r <= 0.3; r += 0.25) k.bar([x + u + r, y + v, z + 3.6], [x + u + r, y + v, z + 5.4], 0.1, 0x8a4b2a);
    }
    k.box(x - (w * (1 - part)) / 2, y, z + 3.2, w * part, d, 0.45, CONCRETE);
  }
  k.box(x + w * 0.22, y - d * 0.12, 0.5, 7, 7, floors * 3.6 + 6, 0xb4b1a8); // lift core
  for (let u = -w / 2; u <= w / 2; u += 4.5) k.bar([x + u, y + d / 2 + 1.4, 0], [x + u, y + d / 2 + 1.4, floors * 2.6], 0.25, DARK);
  for (let z = 3.6; z < floors * 2.6; z += 3.6) k.box(x, y + d / 2 + 0.9, z, w, 1.4, 0.2, 0x9b7d55);
  net.box(x - w / 4, y + d / 2 + 1.6, 1, w / 2, 0.2, floors * 2.4, 0x8a9391);
  for (let i = 0; i < 3; i++) k.cone(x - w / 2 - 6 + rand() * 4, y - d / 3 + i * 7, 0.5, 3 + rand() * 2, 2 + rand() * 2, 0x8f6c46, 9);
  for (let i = 0; i < 4; i++) k.box(x + w / 2 + 6, y - d / 2 + i * 5, 0.5, 6, 2.6, 2.6, [0x2f6fa8, 0xd9d4c6, 0xc4483a, 0x3f8f7d][i]);
  for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) k.box(x - 8 + i * 3, y + d / 2 + 6, 0.5 + j * 0.5, 2.4, 6, 0.35, j % 2 ? 0x8a4b2a : 0x9b9a94);
  digger(k, x - w / 2 - 4, y + d / 2 + 4, 0.7);
  return crane(k, x - w / 2 - 3, y - d / 2 - 4, floors * 3.6 + 18);
}

/** Flood-wall works along the waterfront. */
function waterfront(k: Kit): THREE.Mesh {
  for (let y = -70; y <= 110; y += 9) {
    const x = shore(y) - 9;
    k.box(x, y, 0, 16, 9.4, 0.5, DIRT);
    k.box(x + 7, y, 0, 1.4, 9, y < 40 ? 4.6 : 2.2, y < 40 ? CONCRETE : 0x7a4f37);
    k.box(x - 8, y, 0.5, 0.5, 8, 2, ORANGE);
    if (y % 36 === 2) k.box(x - 2, y, 0.5, 4, 2.4, 2.4, 0xd9d4c6).cone(x + 2, y + 3, 0.5, 2.6, 2.2, 0x8f6c46, 8);
  }
  digger(k, shore(5) - 12, 5, -1.3);
  digger(k, shore(78) - 12, 78, 1.9);
  const bx = shore(30) + 26;
  k.box(bx, 30, 0.2, 18, 36, 2.4, 0x6d3f33).box(bx, 30, 2.6, 16, 34, 0.4, DARK).box(bx - 2, 40, 3, 6, 6, 4, YELLOW).bar([bx - 2, 40, 7], [bx - 18, 18, 24], 0.9, YELLOW).bar([bx - 18, 18, 24], [bx - 18, 18, 6], 0.2, DARK);
  return crane(k, shore(-30) - 14, -30, 40);
}

export function landmarks() {
  const k = new Kit(), water = new Kit(), net = new Kit(), spray = new Kit();
  const stacks: THREE.Vector3[] = [];
  powerStation(k, stacks);
  church(k, -358, -95, BRICK, SLATE, false);
  church(k, -389, -553, 0x8d796b, BRONZE, true);
  oval(k, water, spray);
  bathhouse(k, water);
  // Orthopedic hospital: rooftop helipad and red cross.
  const roof = (x: number, y: number) => (map.buildings as number[][]).find((b) => inside([x, y], pairs(b, 2)))?.[0];
  const top = roof(-210, -428) ?? 43;
  k.cyl(-208, -426, top, 11, 11, 1, DARK, 28).cyl(-208, -426, top + 1, 9.4, 9.4, 0.2, TRIM, 28).cyl(-208, -426, top + 1.1, 8.6, 8.6, 0.2, 0x55606a, 28);
  for (const dx of [-3, 3]) k.box(-208 + dx, -426, top + 1.3, 1.6, 9, 0.2, TRIM);
  k.box(-208, -426, top + 1.3, 6, 1.6, 0.2, TRIM).box(-190, -418, top, 8, 8, 9, TRIM).box(-190, -413.8, top + 2, 1.6, 0.4, 5, 0xc0392b).box(-190, -413.8, top + 3.7, 5, 0.4, 1.6, 0xc0392b);
  // Solar One's panels by the river.
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) {
    const panel = new THREE.BoxGeometry(6 * S, 0.3 * S, 4 * S).rotateX(0.45).translate((388 + i * 7.5) * S, 4 * S, (-132 + j * 7) * S);
    k.add(panel, 0x24476b).bar([388 + i * 7.5, -132 + j * 7, 0], [388 + i * 7.5, -132 + j * 7, 4], 0.4, DARK);
  }
  const cranes = [
    site(k, net, -652, -208, 28, 30, 9, 41), // mapped as under construction
    site(k, net, 487, -498, 46, 30, 7, 43), // mapped as under construction
    waterfront(k),
    site(k, net, 388, 42, 42, 54, 8, 47), // staged for the skyline: the map shows open ground here
  ];
  const group = new THREE.Group();
  group.add(
    k.mesh(),
    water.mesh({ roughness: 0.08, metalness: 0.3 }),
    net.mesh({ transparent: true, opacity: 0.55 }),
    spray.mesh({ transparent: true, opacity: 0.85, emissive: 0xbfe6f0, emissiveIntensity: 0.6 }),
  );
  group.add(...cranes);
  return { group, cranes, stacks };
}
