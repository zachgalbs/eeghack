import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/** World units per metre. */
export const S = 1 / 25;
export const at = (x: number, y: number, height = 0) => new THREE.Vector3(x * S, height, y * S);

/** Repeatable pseudo-random numbers, so the city looks the same every visit. */
export function seeded(seed: number) {
  return () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
}

export type Pt = [number, number];
export type P3 = [number, number, number]; // map x, map y, height; all in metres
export const pairs = (flat: number[], from = 0): Pt[] => {
  const out: Pt[] = [];
  for (let i = from; i < flat.length; i += 2) out.push([flat[i], flat[i + 1]]);
  return out;
};
export function inside([x, y]: Pt, poly: Pt[]) {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

/** Collects simple solids, measured in metres, and merges them into one mesh. */
export class Kit {
  private parts: THREE.BufferGeometry[] = [];

  add(source: THREE.BufferGeometry, color: number) {
    const g = source.index ? source.toNonIndexed() : source;
    g.deleteAttribute("uv");
    const c = new THREE.Color(color);
    const colors = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) colors.set([c.r, c.g, c.b], i);
    g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    this.parts.push(g);
    return this;
  }
  /** `w` runs east-west, `d` north-south, standing on height `z`. */
  box(x: number, y: number, z: number, w: number, d: number, h: number, color: number, turn = 0) {
    return this.add(new THREE.BoxGeometry(w * S, h * S, d * S).rotateY(turn).translate(x * S, (z + h / 2) * S, y * S), color);
  }
  cyl(x: number, y: number, z: number, top: number, bottom: number, h: number, color: number, sides = 14) {
    return this.add(new THREE.CylinderGeometry(top * S, bottom * S, h * S, sides).translate(x * S, (z + h / 2) * S, y * S), color);
  }
  cone(x: number, y: number, z: number, r: number, h: number, color: number, sides = 14, turn = 0) {
    return this.add(new THREE.ConeGeometry(r * S, h * S, sides).rotateY(turn).translate(x * S, (z + h / 2) * S, y * S), color);
  }
  ball(x: number, y: number, z: number, r: number, color: number, detail = 1) {
    return this.add(new THREE.IcosahedronGeometry(r * S, detail).translate(x * S, z * S, y * S), color);
  }
  /** A square bar between two points, for lattices, cables and arms. */
  bar(a: P3, b: P3, thick: number, color: number) {
    const from = at(a[0], a[1], a[2] * S), to = at(b[0], b[1], b[2] * S);
    const g = new THREE.BoxGeometry(thick * S, thick * S, from.distanceTo(to));
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), to.clone().sub(from).normalize()));
    return this.add(g.translate((from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2), color);
  }
  /** A pitched roof whose ridge runs north-south (or east-west with `across`). */
  gable(x: number, y: number, z: number, w: number, d: number, h: number, color: number, across = false) {
    const span = across ? d : w, run = across ? w : d;
    const shape = new THREE.Shape([new THREE.Vector2((-span / 2) * S, 0), new THREE.Vector2((span / 2) * S, 0), new THREE.Vector2(0, h * S)]);
    const g = new THREE.ExtrudeGeometry(shape, { depth: run * S, bevelEnabled: false }).translate(0, 0, (-run / 2) * S);
    if (across) g.rotateY(Math.PI / 2);
    return this.add(g.translate(x * S, z * S, y * S), color);
  }
  geometry() {
    const g = mergeGeometries(this.parts);
    this.parts.forEach((p) => p.dispose());
    this.parts = [];
    return g;
  }
  mesh(options: THREE.MeshStandardMaterialParameters = {}) {
    const mesh = new THREE.Mesh(this.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, ...options }));
    mesh.castShadow = !options.transparent;
    mesh.receiveShadow = true;
    return mesh;
  }
}
