/**
 * A departure board that shuffles into LOADING, then into the things being built.
 *
 * Everything here moves with CSS transforms on purpose: building the city freezes scripts for
 * a moment, and only CSS animations keep running through that.
 */
const WORDS = ["LOADING", "STREETS", "ROOFTOP", "AWNINGS", "SHADOWS"];
const ROLL = 5; // letters that flash past before a tile lands
const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const HOLD = 1.5; // seconds per word
const SPIN = 0.55; // of which the tiles are shuffling

/** Each tile's strip of letters. It starts and ends on the same letter, so the loop has no seam. */
const REELS = Array.from(WORDS[0], (_, tile) => {
  const strip = [WORDS[WORDS.length - 1][tile]];
  WORDS.forEach((word, w) => {
    for (let i = 1; i < ROLL; i++) strip.push(ALPHABET[(tile * 7 + w * 11 + i * 5) % 26]);
    strip.push(word[tile]);
  });
  return strip;
});

const at = (seconds: number) => `${((seconds / (WORDS.length * HOLD)) * 100).toFixed(2)}%`;
const step = (cells: number) => `transform: translateY(${-cells * 1.5}em)`;
const KEYFRAMES = `@keyframes reel {${WORDS.map((_, w) =>
  `${at(w * HOLD)} { ${step(w * ROLL)}; animation-timing-function: cubic-bezier(0.3, 0.6, 0.3, 1); } ${at(w * HOLD + SPIN)} { ${step((w + 1) * ROLL)} }`,
).join(" ")} 100% { ${step(WORDS.length * ROLL)} } }`;

export function LoadingScreen({ name, drawn }: { name: string; drawn: boolean }) {
  return (
    <div className="w-full max-w-sm">
      <style>{KEYFRAMES}</style>
      <span className="sr-only">Loading</span>
      <div aria-hidden className="flex justify-center gap-1 text-[2rem] font-semibold sm:text-[2.5rem]">
        {REELS.map((strip, tile) => (
          <span key={tile} className="relative h-[1.5em] w-[1.1em] overflow-hidden rounded-[0.18em] bg-[var(--ink)] text-[#7df5da]">
            <span className="reel block" style={{ animationDuration: `${WORDS.length * HOLD}s`, animationDelay: `${tile * 0.07}s` }}>
              {strip.map((letter, i) => (
                <span key={i} className="flex h-[1.5em] items-center justify-center">{letter}</span>
              ))}
            </span>
            <span className="absolute inset-x-0 top-1/2 h-px bg-black/60" />
          </span>
        ))}
      </div>
      <div aria-hidden className="relative mt-8 h-2 overflow-hidden rounded-full bg-[var(--teal-light)]">
        <span className="loading-fill absolute inset-0 origin-left bg-[var(--teal)]" />
        {drawn && <span className="loading-finish absolute inset-0 origin-left bg-[var(--teal)]" />}
      </div>
      <p className="mt-5 text-lg">{drawn ? "Your block is ready." : "Building your block"}</p>
      <p className="mt-1 text-sm text-[var(--muted-ink)]">Raising the streets around {name} and adding the shadows.</p>
    </div>
  );
}
