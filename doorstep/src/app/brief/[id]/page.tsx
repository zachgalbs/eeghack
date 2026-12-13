"use client";
import { motion } from "motion/react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { AutoBrief } from "@/components/app/auto-brief";
import { Directions } from "@/components/app/directions";
import { PILL, Reveal, Roll, StatusChip, TopBar } from "@/components/app/shared";
import DynamicText from "@/components/kokonutui/dynamic-text";
import { Mark, MarkerText } from "@/components/kokonutui/marker-text";
import { BRIEFS, FACTS, OBJECTION_SOURCES, OBJECTIONS, RESEARCHED } from "@/lib/briefs";
import { getSpot, walkMinutes } from "@/lib/data";

const CARD = "rounded-[2rem] bg-[var(--surface)] p-6 sm:p-8";
const LINK = "underline underline-offset-2 hover:text-[var(--teal)]";

function List({ title, items, dot }: { title: string; items: string[]; dot: string }) {
  return (
    <Reveal className={CARD}>
      <h2 className="text-2xl">{title}</h2>
      <ul className="mt-4 space-y-3">
        {items.map((item, i) => (
          <motion.li key={item} className="flex gap-3" initial={{ opacity: 0, x: -14 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} transition={{ delay: 0.15 + i * 0.12 }}>
            <span aria-hidden className="mt-2 size-2 shrink-0 rounded-full" style={{ background: dot }} />
            {item}
          </motion.li>
        ))}
      </ul>
    </Reveal>
  );
}

/** Everything a rep needs before walking in, in the order they need it. */
export default function BriefPage() {
  const { id } = useParams<{ id: string }>();
  const spot = getSpot(id);
  const brief = BRIEFS[id];
  if (!spot) return <><TopBar /><p className="p-6">No restaurant with that ID. <Link href="/classic" className="underline">Back to the map</Link></p></>;
  if (!brief) return <AutoBrief spot={spot} />;
  const [before, after] = brief.opener.split(brief.key);
  const glance = [
    ["Walk from you", `${walkMinutes(spot)} min`],
    ["Google rating", spot.rating != null ? `${spot.rating} ★ (${(spot.reviews ?? 0).toLocaleString()})` : "Not listed"],
    ["Best time to walk in", brief.when],
    ["Ask for", brief.ask],
  ];

  return (
    <>
      <TopBar links={[{ href: "/classic", label: "Map" }, { href: `/pitch/${id}`, label: "Pitch" }, { href: "/pipeline", label: "Pipeline" }]} />
      <main className="mx-auto grid w-full max-w-4xl grid-cols-1 gap-4 px-4 pt-8 pb-12">
        <header className="text-center">
          <p className="mono text-xs text-[var(--teal)]">REP BRIEF · {spot.cuisine} · {spot.address}</p>
          {/* one decoder per word, so long names can wrap */}
          <h1 aria-label={spot.name} className="mt-2 flex flex-wrap justify-center gap-x-[0.6ch] text-3xl leading-tight sm:text-6xl">
            {spot.name.split(" ").map((word, i) => <DynamicText key={`${id}-${i}`} mode="decode" words={[word]} loop={false} />)}
          </h1>
          <p className="mx-auto mt-3 max-w-xl text-[var(--muted-ink)]">{brief.what}</p>
          <div className="mt-3 flex justify-center"><StatusChip status={spot.status} /></div>
        </header>

        <Reveal className="rounded-[2rem] bg-[var(--teal-light)] p-6 sm:p-10">
          <h2 className="mono text-xs text-[var(--teal)]">SAY THIS FIRST</h2>
          <MarkerText key={id} as="p" className="mt-3 text-2xl leading-snug sm:text-4xl">
            {before}<Mark type="highlight" color="#5fe0c1">{brief.key}</Mark>{after}
          </MarkerText>
        </Reveal>

        <Reveal>
          <dl className="grid grid-cols-2 gap-2 lg:grid-cols-4">
            {glance.map(([term, value]) => (
              <div key={term} className="rounded-3xl bg-[var(--surface)] p-4">
                <dt className="text-xs text-[var(--muted-ink)]">{term}</dt>
                <dd className="mt-1 text-lg leading-snug">{value}</dd>
              </div>
            ))}
          </dl>
          <Directions spot={spot} className="mt-2" />
        </Reveal>

        <Reveal className={CARD}>
          <h2 className="text-2xl">What diners score them</h2>
          {brief.ratings.length ? (
            <ul className="mt-4 grid gap-4 sm:grid-cols-3">
              {brief.ratings.map((r, i) => (
                <li key={r.site}>
                  <p className="poster text-5xl text-[var(--teal)]"><Roll value={r.score} decimals={1} /></p>
                  <span aria-hidden className="mt-2 block h-1.5 overflow-hidden rounded-full bg-[var(--wash)]">
                    <motion.span className="block h-full origin-left bg-[var(--teal)]" initial={{ scaleX: 0 }} whileInView={{ scaleX: r.score / 5 }} viewport={{ once: true }} transition={{ duration: 1.2, delay: i * 0.15 }} />
                  </span>
                  <p className="mt-2 text-sm">{r.site} <span className="text-[var(--muted-ink)]">· reviews: {r.count}</span></p>
                </li>
              ))}
            </ul>
          ) : <p className="mt-3 text-[var(--muted-ink)]">No star rating turned up in our search. Check the sources below before you mention reviews.</p>}
        </Reveal>

        <div className="grid gap-4 md:grid-cols-2">
          <List title="Compliment these" items={brief.love} dot="var(--teal)" />
          <List title="Don’t bring up" items={brief.careful} dot="var(--miss)" />
        </div>

        <List title="Your angle" items={brief.angle} dot="var(--book)" />

        <Reveal className={CARD}>
          <h2 className="text-2xl">If they ask</h2>
          <div className="mt-3 divide-y divide-[var(--line)]">
            {OBJECTIONS.map(([question, answer]) => (
              <details key={question} className="group py-3">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 font-medium">{question}<span aria-hidden className="text-xl transition-transform group-open:rotate-45">+</span></summary>
                <p className="mt-2 text-[var(--muted-ink)]">{answer}</p>
              </details>
            ))}
          </div>
          <p className="mt-3 text-xs text-[var(--muted-ink)]">Sources: {OBJECTION_SOURCES.map(([label, url], i) => <span key={url}>{i > 0 && ", "}<a href={url} target="_blank" rel="noreferrer" className={LINK}>{label}</a></span>)}</p>
        </Reveal>

        <Reveal>
          <ul className="grid gap-2 sm:grid-cols-3">
            {FACTS.map((f) => (
              <li key={f.big} className="rounded-3xl bg-[var(--surface)] p-5">
                <p className="poster text-4xl text-[var(--teal)]">{f.big}</p>
                <p className="mt-2 text-sm">{f.text}</p>
                <a href={f.source[1]} target="_blank" rel="noreferrer" className={`mt-2 inline-block text-xs text-[var(--muted-ink)] ${LINK}`}>{f.source[0]}</a>
              </li>
            ))}
          </ul>
        </Reveal>

        <Reveal className={CARD}>
          <h2 className="text-2xl">Before you go</h2>
          <p className="mt-3">Hours: {brief.hours}</p>
          <p className="mt-1">
            {brief.phone && <><a href={`tel:${brief.phone.replace(/[^+\d]/g, "")}`} className={LINK}>{brief.phone}</a> · </>}
            <a href={brief.site} target="_blank" rel="noreferrer" className={LINK}>Website</a>
          </p>
          {brief.gaps && <p className="mt-3 rounded-2xl bg-[var(--wash)] p-3 text-sm">What we couldn’t confirm: {brief.gaps}</p>}
          <p className="mt-4 text-xs text-[var(--muted-ink)]">
            Researched {RESEARCHED}, summarized in our words. Hours and contacts from OpenStreetMap. Sources:{" "}
            {brief.sources.map(([label, url], i) => <span key={url}>{i > 0 && ", "}<a href={url} target="_blank" rel="noreferrer" className={LINK}>{label}</a></span>)}
          </p>
        </Reveal>

        <Link href={`/pitch/${id}`} className={`${PILL} justify-self-center bg-[var(--ink)] text-[var(--paper)]`}>I’m ready: show the pitch</Link>
      </main>
    </>
  );
}
