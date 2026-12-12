"use client";
import { motion } from "motion/react";
import { REP, SPOTS, STATUS, type Spot } from "@/lib/data";
import map from "@/lib/stuytown.json";
import { SPRING, EASE } from "./shared";

/** Flat [x, y, x, y…] lists to one SVG path; `from` skips the leading numbers that aren't coordinates. */
const path = (lines: number[][], from = 0, close = false) =>
  lines.map((l) => `M${l.slice(from, from + 2)}L${l.slice(from + 2)}${close ? "Z" : ""}`).join("");

const data = map as { view: { x0: number; x1: number; y0: number; y1: number }; buildings: number[][]; roads: number[][]; green: number[][]; water: number[][]; routes: Record<string, { rep: number[] }> };
const WATER = path(data.water, 0, true);
const GREEN = path(data.green, 0, true);
const BUILDINGS = path(data.buildings, 2, true);
const road = (cls: number) => path(data.roads.filter((r) => r[0] === cls), 1);
const ROADS = [[road(3), 3, "#fff"], [road(2), 6, "#fff"], [road(1), 13, "#fff"], [road(0), 22, "#fff"]] as const;
const { x0, x1, y0, y1 } = data.view;
const WIDE = `${x0} ${y0} ${x1 - x0} ${y1 - y0}`;
const LABELS: [string, number, number, number?][] = [
  ["E 23rd St", -630, -478], ["E 20th St", -480, -240], ["E 14th St", -480, 224], ["E 13th St", -480, 312],
  ["2nd Ave", -546, 110, -90], ["1st Ave", -317, 110, -90], ["Avenue C", 330, 60, -90], ["East River", 530, -60, 90],
];

export function StreetMap({ visible, selected, onSelect, scanKey, focus, className }: {
  visible?: Set<string>; selected?: string; onSelect?: (id: string) => void; scanKey?: number; focus?: Spot; className?: string;
}) {
  const sel = SPOTS.find((s) => s.id === selected);
  const box = focus ? `${focus.x - 270} ${focus.y - 170} 540 340` : WIDE;
  const route = sel ? path([data.routes[sel.id].rep]) : "";
  return (
    <motion.svg className={className} initial={{ viewBox: WIDE }} animate={{ viewBox: box }} transition={{ duration: 1.8, delay: 0.3, ease: EASE }}
      preserveAspectRatio={focus ? "xMidYMid slice" : "xMidYMax meet"} role="group" aria-label="Map of the streets around Stuyvesant Town, from OpenStreetMap">
      <rect x="-3000" y="-3000" width="6000" height="6000" fill="#e9f1ee" />
      <path d={WATER} fill="#c9e6ee" />
      <path d={GREEN} fill="#cfe8da" />
      {ROADS.map(([d, width, color]) => <path key={width} d={d} fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" />)}
      <motion.path d={BUILDINGS} fill="#c3d8d2" stroke="#b0c9c2" strokeWidth="1" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 1.4 }} />
      <g fill="#5d6c6e" fontSize="18" fontWeight="700" textAnchor="middle" stroke="#fff" strokeWidth="4" paintOrder="stroke" aria-hidden>
        {LABELS.map(([name, x, y, turn]) => <text key={name} x={x} y={y} transform={turn ? `rotate(${turn} ${x} ${y})` : undefined}>{name}</text>)}
        <text x="0" y="-130" fontSize="26" fill="#1d5f55">Stuyvesant Town</text>
      </g>
      {scanKey !== undefined && (
        <motion.circle key={scanKey} cx={REP.x} cy={REP.y} fill="var(--teal)" fillOpacity="0.08" stroke="var(--teal)" strokeWidth="5"
          initial={{ r: 0, opacity: 1 }} animate={{ r: 1200, opacity: 0 }} transition={{ duration: 2.2, ease: "easeOut" }} pointerEvents="none" />
      )}
      {sel && (
        <g key={sel.id} pointerEvents="none">
          <motion.path d={route} fill="none" stroke="var(--teal)" strokeWidth="11" strokeLinecap="round" strokeLinejoin="round"
            initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.9, ease: EASE }} />
          <path className="march" d={route} fill="none" stroke="#fff" strokeWidth="3.5" strokeDasharray="2 10" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      )}
      <g aria-hidden>
        <motion.circle cx={REP.x} cy={REP.y} r="15" fill="var(--teal)" initial={{ opacity: 0.6, scale: 1 }} animate={{ opacity: 0, scale: 2.8 }} transition={{ duration: 1.8, repeat: Infinity }} />
        <circle cx={REP.x} cy={REP.y} r="15" fill="var(--teal)" stroke="#fff" strokeWidth="5" />
      </g>
      {SPOTS.map((s) => {
        const show = !visible || visible.has(s.id);
        if (!show) return null; // only the restaurants the page asks for are drawn
        const active = s.id === selected;
        const delay = Math.hypot(s.x - REP.x, s.y - REP.y) / 600; // pops as the sweep reaches it
        return (
          <g key={s.id} transform={`translate(${s.x} ${s.y})`}>
            <motion.g key={scanKey ?? 0} initial={{ scale: 0, y: -40 }} animate={{ scale: show ? (active ? 2 : 1.4) : 0.6, y: 0, opacity: show ? 1 : 0.3 }}
              transition={{ ...SPRING, delay: scanKey === undefined ? 0 : delay, scale: { ...SPRING, delay: 0 } }} whileHover={onSelect ? { scale: 1.8 } : undefined}
              onClick={() => onSelect?.(s.id)} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onSelect?.(s.id))}
              tabIndex={onSelect ? 0 : undefined} role={onSelect ? "button" : undefined} aria-label={`${s.name}, ${STATUS[s.status].label}`} aria-pressed={onSelect ? active : undefined}
              style={{ cursor: onSelect ? "pointer" : "default" }}>
              <circle r="24" fill="transparent" />
              <path d="M0 4 C -5 -4 -17 -10 -17 -23 a 17 17 0 1 1 34 0 C 17 -10 5 -4 0 4 Z" fill={STATUS[s.status].color} stroke="#fff" strokeWidth="3" />
              {s.status === "missing" ? <path d="M-6 -23 h12 M0 -29 v12" stroke="#fff" strokeWidth="3.5" strokeLinecap="round" />
                : s.status === "earns" ? <path d="M-7 -23 l5 5 l9 -10" fill="none" stroke="#fff" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
                : <circle cy="-23" r="5" fill="var(--ink)" />}
            </motion.g>
          </g>
        );
      })}
      <text x={x1 - 8} y={y1 - 8} textAnchor="end" fontSize="13" fill="#5d6c6e">© OpenStreetMap contributors</text>
    </motion.svg>
  );
}
