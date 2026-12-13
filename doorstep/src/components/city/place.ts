// Where a restaurant sits on the 3D map. The projection matches scripts/build-map.cjs.
import map from "@/lib/city-map.json";
import { pairs } from "./city-kit";
import { REPLACED } from "./landmarks";

/** Metres east and south of Stuyvesant Oval, with the map turned so avenues run up and down. */
export function toXY({ lat, lng }: { lat: number; lng: number }): [number, number] {
  const lat0 = 40.73175, lng0 = -73.9779, turn = (29 * Math.PI) / 180;
  const e = (lng - lng0) * Math.cos((lat0 * Math.PI) / 180) * 111320, n = (lat - lat0) * 110950;
  return [e * Math.cos(turn) - n * Math.sin(turn), -(e * Math.sin(turn) + n * Math.cos(turn))];
}

export interface Spot { id: string; name: string; x: number; y: number; /** Index of its building. */ b: number }

/** The restaurant's building: the nearest one that isn't a tower block or a landmark. */
export function spotFor(v: { id: string; name: string; lat: number; lng: number }): Spot {
  const [vx, vy] = toXY(v);
  let spot = { id: v.id, name: v.name, x: vx, y: vy, b: -1 }, best = Infinity;
  (map.buildings as number[][]).forEach((b, i) => {
    const pts = pairs(b, 2);
    const x = pts.reduce((s, p) => s + p[0], 0) / pts.length;
    const y = pts.reduce((s, p) => s + p[1], 0) / pts.length;
    const d = Math.hypot(x - vx, y - vy);
    if (d >= best || REPLACED.includes(i)) return;
    const area = Math.abs(pts.reduce((s, p, j) => { const q = pts[(j + 1) % pts.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
    if (area > 2500) return;
    best = d;
    spot = { id: v.id, name: v.name, x, y, b: i };
  });
  return spot;
}
