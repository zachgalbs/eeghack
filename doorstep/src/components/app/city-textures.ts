import * as THREE from "three";
import map from "@/lib/stuytown.json";
import { pairs, seeded, type Pt } from "./city-kit";

const canvas = (w: number, h: number, options?: CanvasRenderingContext2DSettings) => {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return [c, c.getContext("2d", options)!] as const;
};
function texture(c: HTMLCanvasElement, colour = true) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (colour) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
/** Fine grain so large flat areas don't look like plastic. */
function grain(g: CanvasRenderingContext2D, w: number, h: number, count: number, size: number, seed: number) {
  const rand = seeded(seed);
  for (let i = 0; i < count; i++) {
    g.fillStyle = rand() < 0.5 ? `rgba(0,0,0,${0.03 + rand() * 0.07})` : `rgba(255,255,255,${0.04 + rand() * 0.1})`;
    g.fillRect(rand() * w, rand() * h, 1 + rand() * size, 1 + rand() * size);
  }
}

/** Pulls a facade's colours toward grey, so buildings sit quietly beside the app's teal and paper. */
function mute(g: CanvasRenderingContext2D, w: number, h: number) {
  g.save();
  g.globalCompositeOperation = "saturation";
  g.globalAlpha = 0.45;
  g.fillStyle = "#808080";
  g.fillRect(0, 0, w, h);
  g.restore();
}

export type Style = "brick" | "tenement" | "stone" | "modern" | "glass";

/**
 * One facade tile: 2 bays (7.2 m) by 2 storeys (6.4 m). `surface` says where the glass is:
 * green channel = roughness, blue = metalness, so windows catch the sky and walls don't.
 */
export function facade(style: Style, seed: number) {
  const [c, g] = canvas(256, 256);
  const [m, s] = canvas(256, 256);
  const rand = seeded(seed);
  const base = { brick: "#a5543d", tenement: "#c9a58c", stone: "#e8dfca", modern: "#dfe2e1", glass: "#6e93a4" }[style];
  g.fillStyle = base;
  g.fillRect(0, 0, 256, 256);
  s.fillStyle = "rgb(0,225,0)";
  s.fillRect(0, 0, 256, 256);
  if (style === "brick" || style === "tenement") {
    for (let y = 0; y < 256; y += 6) for (let x = (y / 6) % 2 ? -7 : 0; x < 256; x += 14) {
      g.fillStyle = `rgba(${rand() < 0.5 ? "60,20,10" : "255,225,200"},${rand() * 0.16})`;
      g.fillRect(x + 1, y + 1, 12, 4);
    }
  }
  grain(g, 256, 256, 900, 3, seed + 1);
  const glass = (x: number, y: number, w: number, h: number) => {
    const sky = g.createLinearGradient(x, y, x + w * 0.4, y + h);
    const lit = rand() < 0.12;
    sky.addColorStop(0, lit ? "#ffe3a8" : "#a9c6d2");
    sky.addColorStop(0.45, lit ? "#e9b873" : "#4d6b79");
    sky.addColorStop(1, lit ? "#b98a55" : "#2c424d");
    g.fillStyle = sky;
    g.fillRect(x, y, w, h);
    if (rand() < 0.3) { g.fillStyle = "rgba(240,232,214,0.85)"; g.fillRect(x, y, w, h * (0.2 + rand() * 0.45)); } // a drawn blind
    s.fillStyle = "rgb(0,35,165)";
    s.fillRect(x, y, w, h);
  };
  for (let row = 0; row < 2; row++) {
    const top = row * 128;
    if (style === "glass") {
      glass(0, top + 8, 256, 112);
      g.fillStyle = "#c9d6da";
      g.fillRect(0, top + 120, 256, 8);
      for (let x = 0; x < 256; x += 42.67) { g.fillRect(x, top, 4, 128); s.fillStyle = "rgb(0,120,120)"; s.fillRect(x, top, 4, 128); }
      continue;
    }
    if (style === "modern") {
      glass(0, top + 30, 256, 66);
      g.fillStyle = "#8d9698";
      for (let x = 0; x < 256; x += 32) g.fillRect(x, top + 30, 3, 66);
      g.fillStyle = "#fbfbf9";
      g.fillRect(0, top + 96, 256, 9);
      g.fillStyle = "rgba(0,0,0,0.22)";
      g.fillRect(0, top + 105, 256, 5);
      continue;
    }
    for (let bay = 0; bay < 2; bay++) {
      const x = bay * 128 + (style === "brick" ? 32 : 34);
      const w = style === "brick" ? 64 : 60;
      const y = top + 26;
      g.fillStyle = style === "stone" ? "#cfc3a8" : "#efe6d6"; // lintel and frame
      g.fillRect(x - 7, y - 11, w + 14, 9);
      g.fillStyle = "#f6f3ea";
      g.fillRect(x - 3, y - 3, w + 6, 80);
      glass(x, y, w, 74);
      g.fillStyle = "#f6f3ea";
      g.fillRect(x + w / 2 - 2, y, 4, 74);
      g.fillRect(x, y + 32, w, 4);
      g.fillStyle = "#fbf8ef"; // sill and its shadow
      g.fillRect(x - 8, y + 77, w + 16, 7);
      g.fillStyle = "rgba(40,20,10,0.35)";
      g.fillRect(x - 6, y + 84, w + 14, 7);
      g.fillStyle = "rgba(0,0,0,0.3)"; // the window sits back in the wall
      g.fillRect(x, y, w, 7);
      if (rand() < 0.22) { // air conditioner
        g.fillStyle = "#cfd2d0";
        g.fillRect(x + 10, y + 58, w - 24, 22);
        g.fillStyle = "#7d8485";
        for (let k = 0; k < 4; k++) g.fillRect(x + 14, y + 62 + k * 4, w - 32, 2);
      }
    }
    if (style === "stone") { g.fillStyle = "rgba(90,70,40,0.18)"; g.fillRect(0, top + 118, 256, 3); }
    if (style === "tenement" && row === 1) { // fire escape
      g.strokeStyle = "rgba(30,32,34,0.85)";
      g.lineWidth = 4;
      g.strokeRect(150, top + 74, 90, 34);
      for (let x = 158; x < 240; x += 9) { g.beginPath(); g.moveTo(x, top + 74); g.lineTo(x, top + 108); g.stroke(); }
      g.beginPath(); g.moveTo(160, top + 108); g.lineTo(226, 46); g.moveTo(176, top + 108); g.lineTo(240, 46); g.stroke();
    }
  }
  mute(g, 256, 256);
  return { map: texture(c), surface: texture(m, false) };
}

/** Ground-floor shops: awnings, big panes and doors. 8 m wide, 4 m tall. */
export function storefront() {
  const [c, g] = canvas(512, 256);
  const rand = seeded(77);
  g.fillStyle = "#4a4643";
  g.fillRect(0, 0, 512, 256);
  const awnings = ["#c4483a", "#1f6f63", "#d59b2d", "#2f4a78", "#e9e3d5"];
  for (let i = 0; i < 2; i++) {
    const x = i * 256;
    g.fillStyle = ["#e7ded0", "#2c3133", "#7a4a38"][i + (rand() < 0.5 ? 1 : 0)];
    g.fillRect(x + 4, 8, 248, 60);
    g.fillStyle = "rgba(255,255,255,0.75)";
    g.fillRect(x + 50, 28, 150, 12);
    const pane = g.createLinearGradient(x, 100, x + 80, 240);
    pane.addColorStop(0, "#ffe9bd");
    pane.addColorStop(1, "#8a6a45");
    g.fillStyle = pane;
    g.fillRect(x + 16, 108, 150, 118);
    g.fillStyle = "#26383f";
    g.fillRect(x + 184, 108, 54, 148);
    g.fillStyle = "#d9d4c8";
    g.fillRect(x + 90, 108, 4, 118);
    const colour = awnings[Math.floor(rand() * awnings.length)];
    for (let k = 0; k < 10; k++) {
      g.fillStyle = k % 2 ? colour : "#f4efe2";
      g.fillRect(x + 10 + k * 17, 74, 17, 34);
    }
    g.fillStyle = "rgba(0,0,0,0.3)";
    g.fillRect(x + 10, 108, 170, 12);
  }
  mute(g, 512, 256);
  return texture(c);
}

export function gravel() {
  const [c, g] = canvas(256, 256);
  g.fillStyle = "#cfcdc6";
  g.fillRect(0, 0, 256, 256);
  grain(g, 256, 256, 5000, 3, 5);
  g.strokeStyle = "rgba(0,0,0,0.08)";
  for (let x = 0; x < 256; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 256); g.stroke(); }
  return texture(c);
}

/** Ripples, as a normal map for the river and pools. */
export function ripples() {
  const size = 256;
  const [c, g] = canvas(size, size);
  const image = g.createImageData(size, size);
  const k = (Math.PI * 2) / size;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = Math.cos(k * (3 * x + 2 * y)) * 0.5 + Math.cos(k * (7 * x - 5 * y)) * 0.35 + Math.cos(k * (13 * x + 11 * y)) * 0.2;
    const dy = Math.cos(k * (2 * x - 4 * y)) * 0.5 + Math.cos(k * (6 * x + 9 * y)) * 0.35 + Math.cos(k * (14 * y - 9 * x)) * 0.2;
    image.data.set([128 + dx * 60, 128 + dy * 60, 230, 255], (y * size + x) * 4);
  }
  g.putImageData(image, 0, 0);
  return texture(c, false);
}

export const GROUND = { x0: -820, y0: -700, w: 1600, h: 1240 }; // metres covered by the painted ground

/** Sidewalks, asphalt, lane paint, crossings, lawns, paths and the soft shade where walls meet the ground. */
export function ground() {
  const k = 2.56; // pixels per metre
  // Painted by the processor: the graphics card took over seven seconds on these thousands of tiny shapes.
  const [c, g] = canvas(Math.round(GROUND.w * k), Math.round(GROUND.h * k), { willReadFrequently: true });
  const rand = seeded(19);
  g.scale(k, k);
  g.translate(-GROUND.x0, -GROUND.y0);
  g.fillStyle = "#d3d0c6";
  g.fillRect(GROUND.x0, GROUND.y0, GROUND.w, GROUND.h);
  const speck = (n: number) => {
    for (let i = 0; i < n; i++) {
      g.fillStyle = rand() < 0.5 ? "rgba(60,60,50,0.07)" : "rgba(255,255,250,0.12)";
      g.fillRect(GROUND.x0 + rand() * GROUND.w, GROUND.y0 + rand() * GROUND.h, 0.6 + rand() * 2, 0.6 + rand() * 2);
    }
  };
  speck(26000);
  const trace = (pts: Pt[], close = false) => {
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    if (close) g.closePath();
  };
  g.lineJoin = g.lineCap = "round";

  for (const flat of map.green as number[][]) {
    const poly = pairs(flat);
    trace(poly, true);
    g.fillStyle = ["#8cae66", "#96b76d", "#84a861"][Math.floor(rand() * 3)];
    g.fill();
    g.strokeStyle = "#e6e1d2";
    g.lineWidth = 1.2;
    g.stroke();
    g.save();
    g.clip();
    const xs = poly.map((p) => p[0]), ys = poly.map((p) => p[1]);
    const x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, h = Math.max(...ys) - y0;
    for (let i = 0; i < Math.min(500, (w * h) / 6); i++) {
      g.fillStyle = rand() < 0.5 ? "rgba(45,90,35,0.28)" : "rgba(210,230,150,0.22)";
      g.beginPath();
      g.arc(x0 + rand() * w, y0 + rand() * h, 0.4 + rand() * 1.8, 0, 7);
      g.fill();
    }
    g.restore();
  }

  const roads = (map.roads as number[][]).map((r) => ({ cls: r[0], pts: pairs(r, 1) }));
  const stroke = (cls: number, width: number, colour: string) => {
    g.strokeStyle = colour;
    g.lineWidth = width;
    roads.filter((r) => r.cls === cls).forEach((r) => { trace(r.pts); g.stroke(); });
  };
  stroke(3, 4.4, "#b9b3a2");
  stroke(3, 3, "#e3dccb");
  const WIDTH = [22, 13, 6];
  for (const cls of [2, 1, 0]) stroke(cls, WIDTH[cls] + (cls === 2 ? 2 : 9), "#aaa9a3"); // curb
  for (const cls of [2, 1, 0]) stroke(cls, WIDTH[cls] + (cls === 2 ? 1 : 7.6), "#cbc9c1"); // sidewalk
  stroke(2, 6, "#868c8e");
  stroke(1, 13, "#62696d");
  stroke(0, 22, "#565d61");
  speck(14000);
  g.lineCap = "butt";
  stroke(0, 1.5, "#e3b23c"); // double yellow
  stroke(0, 0.5, "#565d61");
  g.setLineDash([5, 6]);
  for (const offset of [-5.5, 5.5]) {
    g.strokeStyle = "rgba(245,245,240,0.85)";
    g.lineWidth = 0.6;
    roads.filter((r) => r.cls === 0).forEach((r) => r.pts.slice(1).forEach((b, i) => {
      const a = r.pts[i], len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const nx = (-(b[1] - a[1]) / len) * offset, ny = ((b[0] - a[0]) / len) * offset;
      trace([[a[0] + nx, a[1] + ny], [b[0] + nx, b[1] + ny]]);
      g.stroke();
    }));
  }
  stroke(1, 0.5, "rgba(245,245,240,0.75)");
  g.setLineDash([]);

  // Zebra crossings wherever two streets share a point.
  const meets = new Map<string, number>();
  roads.forEach((r, i) => r.cls < 2 && r.pts.forEach((p) => {
    const key = p.join();
    meets.set(key, meets.has(key) && meets.get(key) !== i ? -1 : i);
  }));
  g.fillStyle = "rgba(248,248,242,0.92)";
  roads.forEach((r) => r.cls < 2 && r.pts.forEach((p, i) => {
    if (meets.get(p.join()) !== -1) return;
    for (const q of [r.pts[i - 1], r.pts[i + 1]]) {
      if (!q) continue;
      const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (len < 18) continue;
      g.save();
      g.translate(p[0], p[1]);
      g.rotate(Math.atan2(q[1] - p[1], q[0] - p[0]));
      const half = WIDTH[r.cls] / 2;
      for (let v = -half + 0.8; v < half - 0.8; v += 1.9) g.fillRect(13, v, 4, 1);
      g.restore();
    }
  }));

  // Contact shade around every footprint.
  g.shadowColor = "rgba(25,35,35,0.6)";
  g.shadowBlur = 7 * k;
  g.fillStyle = "#9b9a92";
  // All in one fill: blurring a shadow once per building froze the page for seconds.
  g.beginPath();
  for (const footprint of map.buildings as number[][]) {
    pairs(footprint, 2).forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.closePath();
  }
  g.fill();
  const t = texture(c);
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}
