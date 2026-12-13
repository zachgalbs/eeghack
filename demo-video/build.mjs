// Cuts the raw clips from record.mjs into the demo video: out/doorstep-demo.mp4 (1920x1080, 30 fps).
// Usage: node demo-video/build.mjs      Needs ffmpeg on the PATH and Google Chrome installed.
// The captions and phone frames are drawn as pictures by Chrome, then laid over the clips by ffmpeg.
import { chromium } from 'playwright-core';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const RAW = join(HERE, 'out', 'raw'), ART = join(HERE, 'out', 'art'), CUT = join(HERE, 'out', 'cut');
for (const d of [ART, CUT]) mkdirSync(d, { recursive: true });
const marks = (name) => JSON.parse(readFileSync(join(RAW, `${name}.json`), 'utf8'));

const W = 1920, H = 1080, FPS = 30;
const PAPER = '#F5F4F0', INK = '#1A1A18', MUTED = '#6B6A63';
const PHONE = { w: 430, h: 932, bezel: 16, radius: 32 };
const TOP = (H - PHONE.h) / 2;
/** Where each phone's screen sits, and how wide the words beside it may run. */
const LAYOUT = {
  single: { phones: [{ x: 1190 }], text: { x: 150, w: 880, size: 68 } },
  dual: { phones: [{ x: 912, label: 'The rep' }, { x: 1414, label: 'The owner' }], text: { x: 90, w: 700, size: 54 } },
};
const FADE = 0.35;

// ---- pictures ----
const page = (body, transparent = false) => `<!doctype html><meta charset="utf-8"><style>
  * { margin: 0; box-sizing: border-box; }
  html, body { width: ${W}px; height: ${H}px; overflow: hidden; background: ${transparent ? 'transparent' : PAPER}; color: ${INK};
    font-family: -apple-system, "SF Pro Display", "Helvetica Neue", sans-serif; -webkit-font-smoothing: antialiased; }
  .abs { position: absolute; }
  .label { font-size: 22px; font-weight: 600; letter-spacing: .08em; text-transform: uppercase; color: ${MUTED}; }
  h1 { font-weight: 700; letter-spacing: -.025em; line-height: 1.06; text-wrap: balance; }
  p { color: ${MUTED}; line-height: 1.35; text-wrap: pretty; }
</style>${body}`;

const shell = ({ x, label }, ring) => {
  const { w, h, bezel: b, radius: r } = PHONE;
  const box = `left:${x - b}px;top:${TOP - b}px;width:${w + 2 * b}px;height:${h + 2 * b}px;border-radius:${r + b}px;`;
  if (ring) return `<div class="abs" style="${box}border:${b}px solid #111;"></div>`;
  return `<div class="abs" style="${box}background:#111;box-shadow:0 30px 80px rgba(30,28,20,.22),0 4px 14px rgba(30,28,20,.12);"></div>`
    + (label ? `<div class="abs label" style="left:${x}px;width:${w}px;top:${TOP - b - 40}px;text-align:center;font-size:18px">${label}</div>` : '');
};
const backdrop = (layout) => page(LAYOUT[layout].phones.map((p) => shell(p, false)).join(''));
const rings = (layout) => page(LAYOUT[layout].phones.map((p) => shell(p, true)).join(''), true);
const caption = (layout, { label, title, sub, note }) => {
  const { x, w, size } = LAYOUT[layout].text;
  return page(`<div class="abs" style="left:${x}px;width:${w}px;top:0;height:${H}px;display:flex;flex-direction:column;justify-content:center;gap:26px">
    ${label ? `<div class="label">${label}</div>` : ''}
    <h1 style="font-size:${size}px">${title}</h1>
    ${sub ? `<p style="font-size:${Math.round(size * 0.47)}px">${sub}</p>` : ''}
    ${note ? `<p style="font-size:20px;margin-top:10px;opacity:.8">${note}</p>` : ''}
  </div>`, true);
};
const card = ({ title, sub, note }) => page(`<div class="abs" style="inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:30px;text-align:center">
  <h1 style="font-size:150px">${title}</h1>
  <p style="font-size:42px;max-width:1300px;color:${INK}">${sub}</p>
  ${note ? `<p style="font-size:24px;max-width:1200px;margin-top:26px">${note}</p>` : ''}
</div>`);

const browser = await chromium.launch({ channel: 'chrome' });
const artist = await (await browser.newContext({ viewport: { width: W, height: H } })).newPage();
let pictures = 0;
async function picture(html) {
  const path = join(ART, `${String(++pictures).padStart(2, '0')}.png`);
  await artist.setContent(html);
  await artist.screenshot({ path, omitBackground: true });
  return path;
}

// ---- cutting ----
/** A clip cut into pieces, each at its own speed. `at(t)` turns a moment in the recording into a moment in the cut. */
function cutting(pieces) {
  let out = 0;
  const laid = pieces.map(([from, to, speed = 1]) => { const p = { from, to, speed, out }; out += (to - from) / speed; return p; });
  const at = (t) => { const p = laid.findLast((p) => t >= p.from) ?? laid[0]; return p.out + (Math.min(t, p.to) - p.from) / p.speed; };
  return { pieces: laid, length: out, at };
}

const ffmpeg = (args) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args], { stdio: 'inherit' });
const still = (path, length) => ['-loop', '1', '-framerate', String(FPS), '-t', String(length), '-i', path];
const fades = (length) => `fade=t=in:st=0:d=${FADE}:color=${PAPER},fade=t=out:st=${(length - FADE).toFixed(3)}:d=${FADE}:color=${PAPER}`;
const encode = ['-r', String(FPS), '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-pix_fmt', 'yuv420p'];
const scenes = [];

/** A full-screen card of words. */
async function titleScene(name, length, words) {
  const out = join(CUT, `${name}.mp4`);
  ffmpeg([...still(await picture(card(words)), length), '-vf', `${fades(length)},format=yuv420p`, ...encode, out]);
  scenes.push(out);
}

/**
 * One or two phones playing clips, with captions beside them.
 * clips: [{ file, cut, shift?, from? }] in the order of the layout's phones. `shift` moves a clip later in the scene,
 * and `from` hides it until that moment. captions: [{ from, to, ...words }] in scene time.
 */
async function phoneScene(name, layout, length, clips, captions) {
  const out = join(CUT, `${name}.mp4`);
  const inputs = [...still(await picture(backdrop(layout)), length)];
  const graph = [`[0:v]format=rgba[s0]`];
  let n = 0, stage = 0;
  clips.forEach(({ file, cut, shift = 0, from = 0 }, i) => {
    inputs.push('-i', join(RAW, file));
    const src = ++n, parts = cut.pieces.map((_, j) => `[c${i}p${j}]`);
    graph.push(`[${src}:v]split=${parts.length}${cut.pieces.map((_, j) => `[c${i}s${j}]`).join('')}`);
    cut.pieces.forEach((p, j) => graph.push(`[c${i}s${j}]trim=start=${p.from}:end=${p.to},setpts=(PTS-STARTPTS)/${p.speed}${parts[j]}`));
    graph.push(`${parts.join('')}concat=n=${parts.length}:v=1:a=0,fps=${FPS},setpts=PTS+${shift}/TB[c${i}]`);
    graph.push(`[s${stage}][c${i}]overlay=${LAYOUT[layout].phones[i].x}:${TOP}:eof_action=repeat:enable='gte(t,${from})'[s${++stage}]`);
  });
  inputs.push(...still(await picture(rings(layout)), length));
  graph.push(`[s${stage}][${++n}:v]overlay=0:0[s${++stage}]`);
  for (const { from, to, ...words } of captions) {
    inputs.push(...still(await picture(caption(layout, words)), length));
    const a = Math.max(0, from), b = Math.min(length, to);
    graph.push(`[${++n}:v]format=rgba,fade=t=in:st=${a.toFixed(3)}:d=${FADE}:alpha=1,fade=t=out:st=${(b - FADE).toFixed(3)}:d=${FADE}:alpha=1[w${n}]`);
    graph.push(`[s${stage}][w${n}]overlay=0:0[s${++stage}]`);
  }
  graph.push(`[s${stage}]${fades(length)},format=yuv420p[v]`);
  ffmpeg([...inputs, '-filter_complex', graph.join(';'), '-map', '[v]', '-t', String(length), ...encode, out]);
  scenes.push(out);
  console.log(name, `${length.toFixed(1)}s`);
}

// ---- the video ----
await titleScene('1-title', 4, { title: 'Doorstep', sub: 'For the rep who signs up restaurants to Bilt, door to door.' });

{ // The map: who is walking, where the restaurants are, which one next.
  // The picker is on screen for a second and a half, so it plays at half speed.
  const m = marks('map'), cut = cutting([[0.4, m.map, 0.5], [m.map, m.brief + 0.4]]);
  await phoneScene('2-map', 'single', cut.length, [{ file: 'map.webm', cut }], [
    { from: 0, to: cut.at(m.map) + 0.9, label: 'Start of the day', title: 'Say who is walking.', sub: 'The team can see which restaurant each rep is visiting.' },
    { from: cut.at(m.map) + 0.9, to: cut.at(m.card), label: '1 · The map', title: '1,270 restaurants around Stuyvesant Town, ranked.', sub: 'Each one shows its Google rating, the homes within a 5 minute walk, and the minutes on foot from where you stand.' },
    { from: cut.at(m.card), to: cut.length, label: '1 · The map', title: 'Tap one before you walk in.', sub: 'Its priority, its reviews, directions, and the brief.' },
  ]);
}

{ // Research: the wait is played faster, and the caption says so.
  const m = marks('research'), SPEED = 2;
  const cut = cutting([[0.3, m.start + 0.8], [m.start + 0.8, m.ready, SPEED], [m.ready, m.end - 0.3]]);
  await phoneScene('3-research', 'single', cut.length, [{ file: 'research.webm', cut }], [
    { from: 0, to: cut.at(m.start), label: '2 · Research', title: 'Public records first.', sub: 'Homes nearby, the health grade and the liquor licence, from New York City and State records.' },
    { from: cut.at(m.start), to: cut.at(m.ready) + 0.6, label: '2 · Research', title: 'One tap runs the research, live.', sub: 'The Google listing, recent reviews, the competition, Instagram and Yelp, each shown as it comes back.', note: `Shown at ${SPEED}× speed. This run took ${Math.round(m.ready - m.start)} seconds.` },
    { from: cut.at(m.ready) + 0.6, to: cut.length, label: '2 · Research', title: 'A pitch written from the facts.', sub: 'Who to ask for, a headline, three talking points, and what unhappy reviewers say.', note: 'Written by Claude, from the research above and nothing else.' },
  ]);
}

{ // The handoff: both phones on one clock. The owner's phone stays dark until the page opens on it.
  const r = marks('rep'), o = marks('owner');
  const start = 1.2, end = r.end - 0.4, lag = (o.t0 - r.t0) / 1000;
  const rep = cutting([[start, end]]), owner = cutting([[o.opened, end - lag]]);
  const t = (k) => rep.at(r[k]);
  await phoneScene('4-handoff', 'dual', rep.length, [{ file: 'rep.webm', cut: rep }, { file: 'owner.webm', cut: owner, shift: t('opened'), from: t('opened') }], [
    { from: 0, to: t('opened'), label: '3 · The handoff', title: 'The owner scans a QR code.', sub: 'Nothing to install. It opens a pitch made for their own restaurant.' },
    { from: t('opened'), to: t('payoff'), label: '3 · The handoff', title: 'The pitch, one card at a time.', sub: 'Their rating, the homes around them, the neighbours already on Bilt. It moves on by itself, or with a tap.' },
    { from: t('payoff'), to: t('how'), label: '3 · The handoff', title: 'Does it pay? They set the numbers.', sub: 'Their extra guests and their average check, against Bilt’s published price. Arithmetic, not a forecast.' },
    { from: t('how'), to: t('form'), label: '3 · The handoff', title: 'How it works, small print included.', sub: 'Who funds the rewards, how to cancel, and where the price is set.' },
    { from: t('form'), to: t('sent'), label: '3 · The handoff', title: 'Then the form, already filled in.', sub: 'The owner checks what the research found, then says who they are.' },
    { from: t('sent'), to: t('back'), label: '3 · The handoff', title: 'The rep sees each step as it happens.', sub: 'Opened, details confirmed, tapped through to Bilt’s own sign-up.' },
    { from: t('back'), to: rep.length, label: '3 · The handoff', title: 'And keeps the contact.', sub: 'The details are saved for the rep. The application itself stays on Bilt’s site.', note: 'The owner’s name, number and email in this demo are made up.' },
  ]);
}

{ // Where it all comes from.
  const m = marks('sources'), cut = cutting([[0.3, m.end - 0.3]]);
  await phoneScene('5-sources', 'single', cut.length, [{ file: 'sources.webm', cut }], [
    { from: 0, to: cut.length, label: 'Sources', title: 'Nothing is invented.', sub: 'Every figure names where it came from, and a call that fails is shown as failed.' },
  ]);
}

await titleScene('6-close', 4.5, { title: 'Doorstep', sub: 'Find the door. Know the pitch. Hand it over.', note: 'Recorded live against Google Maps, New York City and State open data, Bilt’s member MCP, and Claude.' });
await browser.close();

// Join the scenes, with a silent soundtrack so every player accepts the file.
const list = join(CUT, 'scenes.txt'), final = join(HERE, 'out', 'doorstep-demo.mp4');
writeFileSync(list, scenes.map((s) => `file '${s}'\n`).join(''));
ffmpeg(['-f', 'concat', '-safe', '0', '-i', list, '-f', 'lavfi', '-i', 'anullsrc=channel_layout=stereo:sample_rate=48000', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '96k', '-shortest', '-movflags', '+faststart', final]);
console.log(final);
