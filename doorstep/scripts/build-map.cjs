// Turns an OpenStreetMap (Overpass "out geom") export into src/lib/city-map.json, the pitch's 3D neighbourhood.
// Usage: node scripts/build-map.cjs <export.json>   (run from doorstep/)
// Map data © OpenStreetMap contributors, ODbL.
const fs = require("fs");
const d = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
const lat0 = 40.73175, lon0 = -73.9779, a = (29 * Math.PI) / 180; // Manhattan's grid sits 29° off north
const xy = ({ lat, lon }) => {
  const e = (lon - lon0) * Math.cos((lat0 * Math.PI) / 180) * 111320, n = (lat - lat0) * 110950;
  return [Math.round(e * Math.cos(a) - n * Math.sin(a)), Math.round(-(e * Math.sin(a) + n * Math.cos(a)))];
};
const VIEW = { x0: -880, x1: 660, y0: -800, y1: 560 }; // every lead is inside
const near = (pts, pad = 160) => pts.some(([x, y]) => x > VIEW.x0 - pad && x < VIEW.x1 + pad && y > VIEW.y0 - pad && y < VIEW.y1 + pad);
const centre = (pts) => pts.reduce((c, p) => [c[0] + p[0] / pts.length, c[1] + p[1] / pts.length], [0, 0]);
const area = (pts) => Math.abs(pts.reduce((s, p, i) => { const q = pts[(i + 1) % pts.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
const open = (pts) => (pts.length > 1 && pts[0][0] === pts.at(-1)[0] && pts[0][1] === pts.at(-1)[1] ? pts.slice(0, -1) : pts);

const buildings = [], roads = [], green = [];
const ROAD = { motorway: 0, trunk: 0, primary: 0, secondary: 0, motorway_link: 2, tertiary: 1, residential: 1, unclassified: 1, service: 2, footway: 3, path: 3, pedestrian: 3, cycleway: 3, living_street: 2, steps: 3 };

for (const el of d.elements) {
  const t = el.tags || {};
  if (t.building) {
    const rings = el.type === "way" ? [el.geometry] : (el.members || []).filter((m) => m.role === "outer" && m.geometry).map((m) => m.geometry);
    for (const ring of rings) {
      const pts = open(ring.map(xy));
      if (pts.length < 3 || !near(pts, 80)) continue;
      const h = Math.round(parseFloat(t.height) || (parseFloat(t["building:levels"]) || 3) * 3.2);
      const [cx, cy] = centre(pts);
      const stuy = cx > -325 && cx < 335 && cy > -480 && cy < 225;
      const civic = /church|synagogue|school|civic|public/.test(t.building) || t.amenity === "place_of_worship";
      const kind = civic ? 5 : h >= 60 ? 4 : stuy && h >= 28 ? 0 : [1, 1, 2, 3][Math.abs(Math.round(cx * 7 + cy * 13)) % 4];
      buildings.push({ h, kind, pts });
    }
  } else if (t.highway && el.geometry && ROAD[t.highway] !== undefined) {
    const pts = el.geometry.map(xy);
    if (!near(pts)) continue;
    const covered = t.tunnel === "yes";
    if (!covered && t.footway !== "sidewalk" && t.footway !== "crossing") roads.push({ c: ROAD[t.highway], pts });
  } else if ((t.leisure || t.landuse) && el.geometry) {
    const pts = open(el.geometry.map(xy));
    if (pts.length > 2 && near(pts)) green.push(pts);
  }
}

// The East River lies to the right of the coastline as it runs north.
const coast = d.elements.filter((e) => e.tags?.natural === "coastline").map((e) => e.geometry.map(xy));
coast.sort((p, q) => q[0][1] - p[0][1]);
const water = [[...coast.flat(), [2600, coast.at(-1).at(-1)[1]], [2600, coast[0][0][1]]]];

const out = {
  view: VIEW,
  buildings: buildings.map((b) => [b.h, b.kind, ...b.pts.flat()]),
  roads: roads.map((r) => [r.c, ...r.pts.flat()]),
  green: green.map((g) => g.flat()),
  water: water.map((w) => w.flat()),
};
fs.writeFileSync("src/lib/city-map.json", JSON.stringify(out));
console.log("buildings", out.buildings.length, "kB", Math.round(fs.statSync("src/lib/city-map.json").size / 1024));
