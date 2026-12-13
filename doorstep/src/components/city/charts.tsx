"use client";
import { BarChart, LineChart, PieChart, ScatterChart } from "echarts/charts";
import { GridComponent, MarkLineComponent, TooltipComponent } from "echarts/components";
import { init, use as register, type ECharts, type EChartsCoreOption } from "echarts/core";
import { SVGRenderer } from "echarts/renderers";
import { motion, useReducedMotion } from "motion/react";
import { useEffect, useRef } from "react";
import { EASE } from "./tap-deck";
import { payoff } from "@/lib/bilt-facts";

register([BarChart, LineChart, PieChart, ScatterChart, GridComponent, MarkLineComponent, TooltipComponent, SVGRenderer]);

// The app's colours, as ECharts needs them spelled out.
const TEAL = "#0d7268", GLOW = "#17c9a5", GREY = "#c3cecc", INK = "#1f2123", MUTED = "#62696b", LINE = "#e1ebe9";
const usd = (n: number) => `${n < 0 ? "−" : ""}$${Math.abs(n).toLocaleString("en-US")}`;
const short = (n: number) => (Math.abs(n) < 1000 ? usd(n) : `${n < 0 ? "−" : ""}$${Math.abs(n) / 1000}k`);

/** One ECharts drawing that follows its box and its option. */
function Chart({ option, label, className }: { option: EChartsCoreOption; label: string; className: string }) {
  const host = useRef<HTMLDivElement>(null);
  const chart = useRef<ECharts>(null);
  const reduce = useReducedMotion();

  useEffect(() => {
    const made = init(host.current!, null, { renderer: "svg" });
    chart.current = made;
    const sizes = new ResizeObserver(() => made.resize());
    sizes.observe(host.current!);
    return () => {
      sizes.disconnect();
      made.dispose();
    };
  }, []);

  useEffect(() => {
    chart.current?.setOption({ animation: !reduce, textStyle: { fontFamily: "inherit" }, ...option });
  }, [option, reduce]);

  // The drawing is laid over its box, so it follows the box and never stretches it.
  return (
    <div role="img" aria-label={label} className={`relative ${className}`}>
      <div ref={host} className="absolute inset-0" />
    </div>
  );
}

/** What is left each month (up) against extra guests a week (across), with the chosen point and the similar places. */
export function PayoffChart({ check, guests, projected, max, peers }: { check: number; guests: number; projected: number; max: number; peers: { name: string; guests: number; left: number }[] }) {
  const at = (g: number) => payoff(check, g).left;
  const option: EChartsCoreOption = {
    grid: { left: 44, right: 14, top: 26, bottom: 36 },
    tooltip: {
      trigger: "axis", confine: true, axisPointer: { type: "line", lineStyle: { color: MUTED, type: "dashed" } },
      formatter: (items: { value: [number, number] }[]) => `${items[0].value[0]} guests a week<br/><b>${usd(items[0].value[1])}</b> left a month`,
    },
    xAxis: {
      type: "value", min: 0, max, name: "Extra guests a week", nameLocation: "middle", nameGap: 24,
      nameTextStyle: { color: MUTED }, axisLabel: { color: MUTED }, axisLine: { lineStyle: { color: LINE } }, splitLine: { show: false },
    },
    yAxis: {
      type: "value", name: "Left each month", nameTextStyle: { color: MUTED, align: "left", padding: [0, 0, 0, -36] },
      axisLabel: { color: MUTED, formatter: short }, splitLine: { lineStyle: { color: LINE } },
    },
    series: [
      {
        type: "line", symbol: "none", data: Array.from({ length: max + 1 }, (_, g) => [g, at(g)]),
        lineStyle: { color: TEAL, width: 3 }, itemStyle: { color: TEAL }, areaStyle: { color: GLOW, opacity: 0.16, origin: 0 },
        animationDuration: 1600, animationEasing: "cubicOut",
        markLine: {
          silent: true, symbol: "none", lineStyle: { color: INK, type: "dashed", width: 1 }, label: { color: MUTED },
          data: [
            { yAxis: 0, label: { formatter: "Break-even", position: "insideEndTop" } },
            { xAxis: projected, label: { formatter: "Projected", position: "end" }, lineStyle: { color: TEAL } },
          ],
        },
      },
      {
        type: "scatter", symbolSize: 9, z: 4, itemStyle: { color: "#fff", borderColor: TEAL, borderWidth: 2 },
        data: peers.map((p) => ({ name: p.name.slice(-1), value: [p.guests, p.left] })),
        label: { show: true, formatter: "{b}", position: "top", color: INK, fontSize: 11 },
        animationDelay: (i: number) => 1100 + i * 180,
      },
      {
        type: "scatter", symbolSize: 18, z: 5, data: [[guests, at(guests)]], animationDelay: 900,
        itemStyle: { color: GLOW, borderColor: "#fff", borderWidth: 3, shadowBlur: 14, shadowColor: GLOW },
      },
    ],
  };
  return <Chart option={option} label={`Money left each month rises with extra guests. At ${guests} guests a week it is ${usd(at(guests))}.`} className="min-h-40 w-full flex-1" />;
}

/** Two bars: everyone else in grey, Bilt's in teal. */
function Compare({ names, values, format, label }: { names: [string, string]; values: [number, number]; format: (n: number) => string; label: string }) {
  const option: EChartsCoreOption = {
    grid: { left: 0, right: 0, top: 16, bottom: 18 },
    xAxis: { type: "category", data: names, axisTick: { show: false }, axisLine: { lineStyle: { color: LINE } }, axisLabel: { color: MUTED, fontSize: 10, margin: 4, interval: 0 } },
    yAxis: { type: "value", show: false, min: 0 },
    series: [{
      type: "bar", barWidth: "56%", animationDuration: 1100, animationDelay: (i: number) => 300 + i * 350,
      data: [{ value: values[0], itemStyle: { color: GREY } }, { value: values[1], itemStyle: { color: TEAL } }],
      itemStyle: { borderRadius: [4, 4, 0, 0] },
      label: { show: true, position: "top", color: INK, fontSize: 11, formatter: ({ value }: { value: number }) => format(value) },
    }],
  };
  return <Chart option={option} label={label} className="h-full min-h-20 w-full max-w-64" />;
}

/** Two rings, each a share of the bill: Bilt's partners outside in teal, the typical tip inside in grey. */
function TipRings({ rate, typical }: { rate: number; typical: number }) {
  const ring = (value: number, color: string, radius: [string, string], delay: number) => ({
    type: "pie", radius, silent: true, label: { show: false }, animationDuration: 1300, animationDelay: delay,
    data: [{ value, itemStyle: { color, borderRadius: 6 } }, { value: 100 - value, itemStyle: { color: LINE } }],
  });
  const option: EChartsCoreOption = { series: [ring(rate, TEAL, ["80%", "100%"], 700), ring(typical, GREY, ["54%", "74%"], 300)] };
  return (
    <div className="flex size-full min-h-0 flex-col items-center">
      <Chart option={option} label={`Average tip: ${typical}% typically, ${rate}% at Bilt partners.`} className="min-h-20 w-full flex-1" />
      <p className="mt-1.5 flex flex-wrap justify-center gap-x-3 text-[11px] sm:text-xs">
        <span className="flex items-center gap-1"><i className="size-2 rounded-full bg-[var(--headline)]" />Partners {rate}%</span>
        <span className="flex items-center gap-1"><i className="size-2 rounded-full bg-[#c3cecc]" />Typical {typical}%</span>
      </p>
    </div>
  );
}

/** One little figure for each extra guest, walking in one after another. */
function Arrivals({ count }: { count: number }) {
  const reduce = useReducedMotion();
  return (
    <div className="grid grid-cols-8 content-center gap-x-1 gap-y-1" role="img" aria-label={`${count} figures, one for each extra guest a week.`}>
      {Array.from({ length: count }, (_, i) => (
        <motion.svg key={i} viewBox="0 0 16 22" className={`${count > 24 ? "w-2.5" : "w-3"} fill-[var(--headline)]`}
          initial={reduce ? false : { opacity: 0, x: -60 }} animate={{ opacity: 1, x: 0, y: reduce ? 0 : [0, -4, 0, -3, 0] }}
          transition={{ delay: 0.5 + i * (1.6 / count), duration: 0.7, ease: EASE }}>
          <circle cx="8" cy="5" r="4.5" />
          <path d="M1 22v-4.5a7 7 0 0 1 14 0V22z" />
        </motion.svg>
      ))}
    </div>
  );
}

const STAR = "M12 2l2.9 6.3 6.9.8-5.1 4.7 1.4 6.8L12 17.2l-6.1 3.4 1.4-6.8L2.2 9.1l6.9-.8z";

/** Screen two: four figures, each with its own picture. */
export function NumberTiles({ guests, check, lift, tip, typicalTip, stars }: { guests: number; check: number; lift: number; tip: number; typicalTip: number; stars: number }) {
  const reduce = useReducedMotion();
  const member = Math.round(check * (100 + lift)) / 100;
  const dollars = (n: number) => `$${n % 1 ? n.toFixed(2) : n}`;
  const pop = (i: number, delay: number) => ({ initial: reduce ? false : { opacity: 0, scale: 0.3 }, animate: { opacity: 1, scale: 1 }, transition: { delay: delay + i * 0.08, duration: 0.5, ease: EASE } }) as const;
  const tiles = [
    { title: "New guests", value: `+${guests}`, line: "extra guests a week, projected (example)", picture: <Arrivals count={guests} /> },
    { title: "Check size", value: `+${lift}%`, line: "from members, shown at your prices", picture: <Compare names={["Others", "Members"]} values={[check, member]} format={dollars} label={`Average check: ${dollars(check)} for others, ${dollars(member)} for Bilt members.`} /> },
    { title: "Your staff", value: `${tip}%`, line: "average tip at partners", picture: <TipRings rate={tip} typical={typicalTip} /> },
    {
      title: "Reputation", value: `${stars}K`, line: "five-star ratings by mobile checkout",
      picture: (
        <div className="flex items-center gap-0.5" role="img" aria-label="Five stars.">
          {Array.from({ length: 5 }, (_, i) => (
            <motion.svg key={i} {...pop(i, 0.5)} viewBox="0 0 24 24" className="size-6 fill-[var(--glow)]"><path d={STAR} /></motion.svg>
          ))}
        </div>
      ),
    },
  ];
  return (
    <ul className="mt-4 grid min-h-0 flex-1 grid-cols-2 grid-rows-2 gap-3">
      {tiles.map((t) => (
        <li key={t.title} className="flex min-h-0 min-w-0 flex-col items-center rounded-3xl bg-[var(--wash)] px-3 py-3 text-center">
          <p className="text-sm font-medium">{t.title}</p>
          <p className="display mt-1 text-3xl leading-none tabular-nums text-[var(--headline)] sm:text-5xl">{t.value}</p>
          <div className="my-2 flex min-h-0 w-full flex-1 items-center justify-center">{t.picture}</div>
          <p className="text-balance text-xs leading-snug text-[var(--muted-ink)]">{t.line}</p>
        </li>
      ))}
    </ul>
  );
}
