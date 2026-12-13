// Records the raw phone-screen clips for the demo video, against the running app.
// Usage: node demo-video/record.mjs <map|research|handoff|sources> [leadId]
// Needs the API on :8790 and the app on :3100 (see doorstep/README.md), and Google Chrome installed.
// `research` uses up a restaurant: it must be one that has not been researched yet.
import { chromium } from 'playwright-core';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = process.env.APP_URL ?? 'http://localhost:3100';
const API = process.env.API_URL ?? 'http://localhost:8790';
const OUT = join(dirname(fileURLToPath(import.meta.url)), 'out', 'raw');
const VIEW = { width: 430, height: 932 };
const [segment, leadId = 'ama-raw-bar-east-village'] = process.argv.slice(2);
// Made up, for the owner's form. Nobody's real details.
const OWNER = { name: 'Sam Rivera', role: 'Owner', phone: '(212) 555-0142', email: 'sam@example.com', card: 'Toast' };

mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** A phone-sized page that is being recorded, with a dot drawn wherever it is tapped. */
async function phone(name, { rep = true } = {}) {
  // Its own browser: a second page in the same one stops painting while the other has focus.
  const browser = await chromium.launch({ channel: 'chrome' });
  const ctx = await browser.newContext({ viewport: VIEW, isMobile: true, hasTouch: true, recordVideo: { dir: OUT, size: VIEW } });
  await ctx.addInitScript((rep) => {
    if (rep) localStorage.setItem('rep-tool:rep', 'zach');
    // Headless Chrome leaves some repaints out of the recording on a still page. A corner pixel
    // that changes every frame makes it record all of them.
    addEventListener('DOMContentLoaded', () => {
      const tick = document.createElement('div');
      tick.style.cssText = 'position:fixed;right:0;bottom:0;width:2px;height:2px;pointer-events:none;z-index:2147483647';
      document.documentElement.append(tick);
      let n = 0;
      const frame = () => { tick.style.background = n++ & 1 ? '#f5f4f0' : '#f5f4f1'; requestAnimationFrame(frame); };
      frame();
    });
    addEventListener('pointerdown', (e) => {
      const dot = document.createElement('div');
      dot.style.cssText = `position:fixed;left:${e.clientX - 24}px;top:${e.clientY - 24}px;width:48px;height:48px;border-radius:50%;background:rgba(40,110,255,.35);border:2px solid rgba(40,110,255,.8);pointer-events:none;z-index:2147483647;transition:transform .5s ease-out,opacity .5s ease-out`;
      document.documentElement.append(dot);
      requestAnimationFrame(() => requestAnimationFrame(() => { dot.style.transform = 'scale(1.6)'; dot.style.opacity = '0'; }));
      setTimeout(() => dot.remove(), 600);
    }, true);
  }, rep);
  // Nothing outside this computer is visited (map tiles and fonts excepted).
  const page = await ctx.newPage();
  const t0 = Date.now();
  const marks = { t0 };
  return {
    page, marks,
    mark: (k) => { marks[k] = (Date.now() - t0) / 1000; },
    async done() {
      marks.end = (Date.now() - t0) / 1000;
      await ctx.close();
      await page.video().saveAs(join(OUT, `${name}.webm`));
      await page.video().delete();
      await browser.close();
      writeFileSync(join(OUT, `${name}.json`), JSON.stringify(marks, null, 2));
      console.log(name, marks);
    },
  };
}

/** Scrolls the page to `y` over `ms`, easing in and out. */
const scrollTo = (page, y, ms, within) => page.evaluate(([y, ms, within]) => new Promise((done) => {
  const el = within ? document.querySelector(within) : document.scrollingElement, from = el.scrollTop, start = performance.now();
  const to = Math.max(0, Math.min(y, el.scrollHeight - el.clientHeight));
  const step = (now) => {
    const k = Math.min(1, (now - start) / ms), e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
    el.scrollTop = from + (to - from) * e;
    if (k < 1) requestAnimationFrame(step); else done();
  };
  requestAnimationFrame(step);
}), [y, ms, within]);
/** Scrolls so `locator` sits `gap` pixels below the top of the screen. `within` names the part that scrolls, when it is not the page. */
const scrollToEl = async (page, locator, ms, gap = 90, within) => scrollTo(page, await locator.evaluate((el, [gap, within]) => {
  const box = within ? document.querySelector(within) : document.scrollingElement;
  return el.getBoundingClientRect().top + box.scrollTop - gap;
}, [gap, within]), ms, within);
const bottom = (page, ms) => scrollTo(page, 1e9, ms);
const statusOf = async (id) => (await (await fetch(`${API}/api/leads/${id}`)).json()).status;

const segments = {
  // The rep says who they are, looks around the map, taps a restaurant and opens its brief.
  async map() {
    const { page, mark, done } = await phone('map', { rep: false });
    await page.goto(APP);
    await page.getByText('Zach Galbraith').waitFor();
    await sleep(1600);
    await page.getByText('Zach Galbraith').click();
    mark('map');
    await page.locator('button.pill').first().waitFor();
    await sleep(3200);
    // Drag the map up and left, towards the avenue with the most restaurants.
    await page.mouse.move(200, 520); await page.mouse.down();
    for (let i = 1; i <= 40; i++) { await page.mouse.move(200 + i * 1.5, 520 - i * 5.5); await sleep(22); }
    await page.mouse.up();
    await sleep(2200);
    mark('zoom');
    await page.mouse.move(195, 470);
    for (let i = 0; i < 6; i++) { await page.mouse.wheel(0, -90); await sleep(160); }
    await sleep(3000);
    const pill = page.locator(`button.pill[aria-label^="${process.env.PILL ?? 'Ama Raw Bar East Village'}"]`);
    await pill.click();
    mark('card');
    await sleep(4200);
    await page.getByText('See the brief first').click();
    mark('brief');
    await page.waitForURL(/\/lead\//);
    await sleep(1500);
    await done();
  },

  // Public records, then the one button, then what came back.
  async research() {
    if ((await statusOf(leadId)) !== 'new') throw new Error(`${leadId} has been researched already; pick another`);
    const { page, mark, done } = await phone('research');
    await page.goto(`${APP}/lead/${leadId}`);
    const button = page.getByRole('button', { name: 'Research', exact: true });
    await button.waitFor();
    await sleep(3500);
    await bottom(page, 1800);
    await sleep(1200);
    await button.click();
    mark('start');
    await sleep(600);
    await scrollToEl(page, page.getByText('Google listing'), 900, 60);
    // Keep the newest finished step in view while the calls come back.
    while (['new', 'researching'].includes(await statusOf(leadId))) {
      await sleep(1500);
      const running = page.getByText(': running').first();
      if (await running.count()) await scrollToEl(page, running, 700, 420).catch(() => {});
    }
    mark('ready');
    await sleep(1500);
    await scrollToEl(page, page.getByText('Talking points'), 1600, 40);
    mark('points');
    await sleep(5500);
    await bottom(page, 3000);
    await sleep(3000);
    await done();
    console.log('status', await statusOf(leadId));
  },

  // Two phones: the rep shows a QR code, the owner goes through their page, the rep watches it happen.
  async handoff() {
    await fetch(`${API}/api/leads/${leadId}`, { method: 'DELETE' });
    const rep = await phone('rep'), owner = await phone('owner', { rep: false });
    const both = (k) => { rep.mark(k); owner.mark(k); };
    await owner.page.setContent(`<body style="margin:0;height:100vh;background:#111;display:grid;place-items:center;font:500 17px system-ui;color:#bbb"><div style="text-align:center"><div style="width:220px;height:220px;border:3px solid #fff;border-radius:28px;margin:0 auto 28px;opacity:.9"></div>Point the camera at the QR code</div></body>`);
    await rep.page.goto(`${APP}/lead/${leadId}`);
    await rep.page.getByText('Show QR code').waitFor();
    await rep.page.evaluate(() => { document.scrollingElement.scrollTop = 1e9; });
    await sleep(1800);
    await rep.page.getByText('Show QR code').click();
    both('qr');
    await rep.page.getByText('Waiting for a scan').waitFor();
    await sleep(2800);
    await owner.page.goto(`${APP}/for/${leadId}`);
    both('opened');
    const o = owner.page;
    // The owner's page is a deck of cards: it is tapped through, then the form on the last card.
    const DECK = 'main > div.overflow-y-auto';
    const card = async (k, title, ms) => { await o.getByText(title).first().waitFor(); both(k); await sleep(ms); };
    await card('hello', 'Tap to go on', 3200);
    await o.mouse.click(215, 740);
    await card('customers', 'What your customers say', 3400);
    await o.mouse.click(215, 760);
    await card('homes', 'Who lives near you', 3800);
    await o.mouse.click(215, 760);
    await card('neighbours', 'Your neighbours are already on Bilt.', 3400);
    await o.getByRole('button', { name: 'Next' }).click();
    await card('payoff', 'Does it pay?', 1800);
    for (const [label, to] of [['Extra guests a week', 0.62], ['Your average check', 0.34]]) {
      const slider = o.getByRole('slider', { name: label });
      await slider.scrollIntoViewIfNeeded();
      const box = await slider.boundingBox(), y = box.y + box.height / 2;
      const from = await slider.evaluate((el) => (el.value - el.min) / (el.max - el.min));
      const x = (k) => box.x + 12 + k * (box.width - 24);
      await o.mouse.move(x(from), y); await sleep(150); await o.mouse.down(); await sleep(150);
      for (let i = 1; i <= 30; i++) { await o.mouse.move(x(from + (to - from) * (i / 30)), y); await sleep(35); }
      await o.mouse.up(); await sleep(900);
      console.log(label, await slider.inputValue());
    }
    await sleep(1200);
    await o.getByRole('button', { name: 'Next' }).click();
    await card('how', 'How Bilt works for a restaurant', 3400);
    await o.getByRole('button', { name: 'How to join' }).click();
    await o.getByText('Is this your restaurant?').waitFor();
    both('form');
    await sleep(2500);
    await scrollToEl(o, o.getByRole('button', { name: 'That’s right' }), 3000, 640, DECK);
    await sleep(900);
    await o.getByRole('button', { name: 'That’s right' }).click();
    both('you');
    await o.getByText('And about you').waitFor();
    await scrollToEl(o, o.getByText('And about you'), 600, 110, DECK);
    await sleep(900);
    await o.getByRole('textbox', { name: 'Your name' }).pressSequentially(OWNER.name, { delay: 55 });
    await o.getByLabel('Your role').selectOption(OWNER.role); await sleep(450);
    await o.getByRole('textbox', { name: 'Mobile' }).pressSequentially(OWNER.phone, { delay: 45 });
    await o.getByRole('textbox', { name: 'Email' }).pressSequentially(OWNER.email, { delay: 45 });
    await scrollToEl(o, o.getByRole('textbox', { name: 'Email' }), 700, 200, DECK);
    await o.getByLabel('Card system at the counter').selectOption(OWNER.card); await sleep(500);
    await o.getByRole('checkbox').click(); await sleep(700);
    await scrollToEl(o, o.getByRole('button', { name: 'Send to my Bilt rep' }), 700, 560, DECK);
    await sleep(500);
    await o.getByRole('button', { name: 'Send to my Bilt rep' }).click();
    both('sent');
    await o.getByText('Sent to your rep').waitFor();
    await scrollToEl(o, o.getByText('Sent to your rep'), 600, 200, DECK);
    await sleep(3500);
    // The tap is recorded for the rep, but Bilt's site is not opened from here.
    await o.getByText('Apply on Bilt’s site').evaluate((a) => a.addEventListener('click', (e) => e.preventDefault()));
    await o.getByText('Apply on Bilt’s site').click();
    both('portal');
    await sleep(3500);
    await rep.page.getByText('Done', { exact: true }).click();
    both('back');
    await sleep(1200);
    await scrollTo(rep.page, 0, 500);
    await sleep(4500);
    await Promise.all([rep.done(), owner.done()]);
    // The made-up owner is not left behind in the app's data.
    await fetch(`${API}/api/leads/${leadId}`, { method: 'DELETE' });
  },

  // Where every figure comes from.
  async sources() {
    const { page, mark, done } = await phone('sources');
    await page.goto(APP);
    await page.locator('button.pill').first().waitFor();
    await sleep(1500);
    await page.getByText('Sources', { exact: true }).click();
    mark('sources');
    await page.getByText('Live Bilt check').waitFor();
    await sleep(2200);
    await bottom(page, 7000);
    await sleep(1500);
    await done();
  },
};

if (!segments[segment]) { console.error(`Unknown segment "${segment}". One of: ${Object.keys(segments).join(', ')}`); process.exit(1); }
await segments[segment]();
process.exit(0);
