import * as THREE from "three";
import map from "@/lib/city-map.json";
import { inside, pairs, S, seeded, type Pt } from "./city-kit";
import { CLEARINGS, REPLACED } from "./landmarks";
import type { Spot } from "./place";

const RADIUS = 400; // metres, a five minute walk
const TEAL = 0x2cf0c8; // restaurants on Bilt
const GOLD = 0xffb02e; // members who love this cuisine
type Place = [x: number, y: number, height: number];

/** A bright heart and a soft halo. */
function halo() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const pen = canvas.getContext("2d")!;
  const fade = pen.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [at, alpha] of [[0, 1], [0.16, 1], [0.26, 0.5], [0.55, 0.16], [1, 0]]) fade.addColorStop(at, `rgba(255,255,255,${alpha})`);
  pen.fillStyle = fade;
  pen.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(canvas);
}

/**
 * The lights around a restaurant: members on the rooftops (`lit` of `total` love its cuisine; their places
 * are made up) and the restaurants on Bilt, at their real positions.
 */
export function neighbourGlows(spot: Spot, total: number, lit: number, partners: [number, number][], pixelRatio: number) {
  const rand = seeded(11);
  const roofs = (map.buildings as number[][]).flatMap((b, index) => {
    const pts = pairs(b, 2) as Pt[];
    const x = pts.reduce((s, p) => s + p[0], 0) / pts.length;
    const y = pts.reduce((s, p) => s + p[1], 0) / pts.length;
    const gone = REPLACED.includes(index) || CLEARINGS.some(([cx, cy, r]) => Math.hypot(x - cx, y - cy) < r);
    if (index === spot.b || gone || Math.hypot(x - spot.x, y - spot.y) > RADIUS) return [];
    const area = Math.abs(pts.reduce((s, p, i) => { const q = pts[(i + 1) % pts.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
    return [{ pts, x, y, top: b[0], weight: area * b[0] }]; // weight is roughly its floor space
  });
  const space = roofs.reduce((s, r) => s + r.weight, 0);
  const anyRoof = () => {
    let left = rand() * space;
    return roofs.find((r) => (left -= r.weight) <= 0) ?? roofs[roofs.length - 1];
  };
  const far = ([x, y]: Place) => Math.hypot(x - spot.x, y - spot.y);

  // Members: scattered over the roofs, ordered by distance so they light up outward.
  const people: Place[] = [];
  for (let tries = 0; roofs.length && people.length < total && tries < total * 40; tries++) {
    const roof = anyRoof();
    const xs = roof.pts.map((p) => p[0]), ys = roof.pts.map((p) => p[1]);
    const x = Math.min(...xs) + rand() * (Math.max(...xs) - Math.min(...xs));
    const y = Math.min(...ys) + rand() * (Math.max(...ys) - Math.min(...ys));
    if (inside([x, y], roof.pts)) people.push([x, y, roof.top + 4]);
  }
  const chosen = new Set(people.map((_, i) => [rand(), i]).sort((a, b) => a[0] - b[0]).slice(0, lit).map(([, i]) => i));
  const split = (fit: boolean) => people.filter((_, i) => chosen.has(i) === fit).sort((a, b) => far(a) - far(b));

  const places: Place[] = partners.map(([x, y]): Place => [x, y, 26]).sort((a, b) => far(a) - far(b));

  const texture = halo();
  const cloud = (places: Place[], color: number, size: number) => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(places.flatMap(([x, y, h]) => [x * S, h * S, y * S]), 3));
    const material = new THREE.PointsMaterial({ color, size: size * pixelRatio, sizeAttenuation: false, map: texture, transparent: true, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, fog: false });
    const points = new THREE.Points(geometry, material);
    points.frustumCulled = false;
    points.renderOrder = 10;
    return { points, material, geometry, count: places.length, size: size * pixelRatio };
  };
  const others = cloud(split(false), 0xaab8bb, 13);
  const fits = cloud(split(true), GOLD, 24);
  const open = cloud(places, TEAL, 58);
  const all = [others, fits, open];
  const group = new THREE.Group();
  group.add(...all.map((c) => c.points));

  const set = (c: (typeof all)[number], opacity: number, grown: number, swell: number) => {
    c.points.visible = opacity > 0.01;
    c.material.opacity = opacity;
    c.material.size = c.size * swell;
    c.geometry.setDrawRange(0, Math.round(c.count * grown));
  };

  return {
    group,
    /** `members` and `restaurants` are how strongly each set shows; `grown` is how far they have lit, 0 to 1. */
    show(members: number, restaurants: number, grown: number, seconds: number) {
      const swell = 1 + 0.14 * Math.sin(seconds * 2.6); // a slow breath
      set(others, 0.5 * members, 1, 1);
      set(fits, members, grown, swell);
      set(open, restaurants, 1, swell);
    },
    dispose() {
      all.forEach((c) => { c.geometry.dispose(); c.material.dispose(); });
      texture.dispose();
    },
  };
}
