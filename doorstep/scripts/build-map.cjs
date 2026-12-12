// Turns an OpenStreetMap (Overpass "out geom") export into src/lib/stuytown.json.
// Usage: node scripts/build-map.cjs <export.json>
// Map data © OpenStreetMap contributors, ODbL.
const fs = require("fs");
const d = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
const lat0 = 40.73175, lon0 = -73.9779, a = (29 * Math.PI) / 180; // Manhattan's grid sits 29° off north
const xy = ({ lat, lon }) => {
  const e = (lon - lon0) * Math.cos((lat0 * Math.PI) / 180) * 111320, n = (lat - lat0) * 110950;
  return [Math.round(e * Math.cos(a) - n * Math.sin(a)), Math.round(-(e * Math.sin(a) + n * Math.cos(a)))];
};
const VIEW = { x0: -700, x1: 660, y0: -580, y1: 440 };
const near = (pts, pad = 160) => pts.some(([x, y]) => x > VIEW.x0 - pad && x < VIEW.x1 + pad && y > VIEW.y0 - pad && y < VIEW.y1 + pad);
const centre = (pts) => pts.reduce((c, p) => [c[0] + p[0] / pts.length, c[1] + p[1] / pts.length], [0, 0]);
const area = (pts) => Math.abs(pts.reduce((s, p, i) => { const q = pts[(i + 1) % pts.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
const open = (pts) => (pts.length > 1 && pts[0][0] === pts.at(-1)[0] && pts[0][1] === pts.at(-1)[1] ? pts.slice(0, -1) : pts);
const dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);

const buildings = [], roads = [], green = [], graph = new Map();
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
    if (t.highway !== "motorway" && t.highway !== "motorway_link" && !covered) {
      for (let i = 1; i < pts.length; i++) {
        const [u, v] = [pts[i - 1].join(), pts[i].join()], w = dist(pts[i - 1], pts[i]);
        if (!graph.has(u)) graph.set(u, []);
        if (!graph.has(v)) graph.set(v, []);
        graph.get(u).push([v, w]);
        graph.get(v).push([u, w]);
      }
    }
  } else if ((t.leisure || t.landuse) && el.geometry) {
    const pts = open(el.geometry.map(xy));
    if (pts.length > 2 && near(pts)) green.push(pts);
  }
}

// The East River lies to the right of the coastline as it runs north.
const coast = d.elements.filter((e) => e.tags?.natural === "coastline").map((e) => e.geometry.map(xy));
coast.sort((p, q) => q[0][1] - p[0][1]);
const water = [[...coast.flat(), [2600, coast.at(-1).at(-1)[1]], [2600, coast[0][0][1]]]];

// Real restaurants, written to src/lib/spots.json by ../scripts/sync-doorstep.ts in the backend project.
// Each is placed on the nearest real building to its real position.
const SPOTS_FILE = "src/lib/spots.json";
const spotsFile = JSON.parse(fs.readFileSync(SPOTS_FILE, "utf8"));
const WANT = Object.fromEntries(spotsFile.spots.map((s) => [s.id, s.want]));
const spots = {}, taken = new Set();
for (const [id, want] of Object.entries(WANT)) {
  let best = -1, bd = 1e9;
  buildings.forEach((b, i) => {
    if (taken.has(i) || area(b.pts) > 2500) return;
    const k = dist(centre(b.pts), want);
    if (k < bd) { bd = k; best = i; }
  });
  taken.add(best);
  const [x, y] = centre(buildings[best].pts).map(Math.round);
  spots[id] = { x, y, b: best, off: Math.round(bd) };
}

// Walking routes along the real street network.
const nodes = [...graph.keys()].map((k) => ({ k, p: k.split(",").map(Number) }));
// Only use the largest connected piece, so every route can be completed.
const seen = new Set(); let main = new Set();
for (const n of graph.keys()) {
  if (seen.has(n)) continue;
  const part = new Set([n]), todo = [n];
  while (todo.length) for (const [v] of graph.get(todo.pop())) if (!part.has(v)) { part.add(v); todo.push(v); }
  part.forEach((v) => seen.add(v));
  if (part.size > main.size) main = part;
}
const nearest = (p) => nodes.filter((n) => main.has(n.k)).reduce((b, n) => (dist(n.p, p) < dist(b.p, p) ? n : b)).k;
function route(from, to) {
  const s = nearest(from), goal = nearest(to), cost = new Map([[s, 0]]), back = new Map(), queue = [[0, s]];
  while (queue.length) {
    queue.sort((p, q) => q[0] - p[0]);
    const [c, u] = queue.pop();
    if (u === goal) break;
    if (c > cost.get(u)) continue;
    for (const [v, w] of graph.get(u)) if (c + w < (cost.get(v) ?? Infinity)) { cost.set(v, c + w); back.set(v, u); queue.push([c + w, v]); }
  }
  const path = [goal];
  while (back.has(path[0])) path.unshift(back.get(path[0]));
  return [from, ...path.map((k) => k.split(",").map(Number)), to];
}
const REP = [-310, 232], OVAL = [3, -19];
const routes = Object.fromEntries(Object.entries(spots).map(([id, s]) => [id, { rep: route(REP, [s.x, s.y]).flat(), member: route(OVAL, [s.x, s.y]).flat() }]));

const out = {
  view: VIEW,
  buildings: buildings.map((b) => [b.h, b.kind, ...b.pts.flat()]),
  roads: roads.map((r) => [r.c, ...r.pts.flat()]),
  green: green.map((g) => g.flat()),
  water: water.map((w) => w.flat()),
  spotBuilding: Object.fromEntries(Object.entries(spots).map(([id, s]) => [id, s.b])),
  routes,
};
fs.writeFileSync("src/lib/stuytown.json", JSON.stringify(out));
for (const s of spotsFile.spots) Object.assign(s, { x: spots[s.id].x, y: spots[s.id].y });
fs.writeFileSync(SPOTS_FILE, JSON.stringify(spotsFile, null, 1));
console.log("buildings", out.buildings.length, "roads", out.roads.length, "green", out.green.length, "kB", Math.round(fs.statSync("src/lib/stuytown.json").size / 1024));
console.log(JSON.stringify(Object.fromEntries(Object.entries(spots).map(([id, s]) => [id, [s.x, s.y, s.off, routes[id].rep.length / 2]]))));
