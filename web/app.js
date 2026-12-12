// Placeholder frontend: rep page (/), pitch (/pitch/:id), owner sign-up (/join/:id), invoice (/pilot/:id).
// All data comes from the API in src/types.ts shapes; text is always inserted as text, never as HTML.
const app = document.getElementById('app');
const STATUS = { earns_points: 'Earns points', bookable_only: 'Bookable only', not_on_bilt: 'Not on Bilt' };
const COLOR = { earns_points: '#17803d', bookable_only: '#d49a1a', not_on_bilt: '#c23b2e' };
const usd = (cents) => (cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const hourLabel = (h) => `${h % 12 || 12}${h % 24 < 12 ? 'am' : 'pm'}`;
const walk = (meters) => `${Math.max(1, Math.round(meters / 80))} min walk`;
let pollTimer = null;

async function api(path, body) {
  const res = await fetch(`/api${path}`, body === undefined ? undefined : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error?.message ?? `Request failed (${res.status})`);
  return data;
}

/** h('p', { class: 'muted' }, 'text', childNode) */
function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs ?? {})) {
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) if (c != null && c !== false) el.append(c.nodeType ? c : String(c));
  return el;
}

function go(path) {
  history.pushState(null, '', path);
  scrollTo(0, 0);
  render();
}
const link = (path, text, cls) => h('a', { href: path, class: cls, onclick: (e) => { e.preventDefault(); go(path); } }, text);
const withId = (id, el) => { if (el) el.id = id; return el; };
const card = (title, ...children) => h('section', { class: 'card' }, title && h('h2', {}, title), ...children);
const foot = (text) => h('p', { class: 'muted foot' }, text);

function venueMap(el, center, zoom, venues, highlightId) {
  const map = L.map(el, { scrollWheelZoom: false }).setView([center.lat, center.lng], zoom);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap contributors' }).addTo(map);
  for (const v of venues) {
    const mine = v.id === highlightId;
    const marker = L.circleMarker([v.location.lat, v.location.lng], { radius: mine ? 11 : 6, color: mine ? '#14151a' : '#fff', fillColor: COLOR[v.biltStatus], fillOpacity: 0.95, weight: mine ? 3 : 1.5 }).addTo(map);
    marker.bindPopup(h('div', {}, h('b', {}, v.name), h('br'), STATUS[v.biltStatus], v.biltStatus === 'earns_points' || mine ? null : [h('br'), link(`/pitch/${v.id}`, 'Open pitch')]));
    if (mine) marker.bringToFront();
  }
  return map;
}

// ── Rep page ────────────────────────────────────────────────────────────────
// No venue photos in the data, so each card gets a coloured tile and an icon for its kind of food.
const KINDS = [
  ['Coffee', '☕', '#f3e4d3', /coffee|cafe|tea|juice/i], ['Deli', '🥪', '#e3efd9', /deli|sandwich/i], ['Pizza', '🍕', '#fbe3d6', /pizza/i],
  ['Bars', '🍸', '#e4e1f5', /\bbar\b|pub/i], ['Bakery', '🥯', '#f8ecc9', /bagel|bakery|brunch/i],
  ['Asian', '🍜', '#fde2e2', /chinese|dim sum|thai|vietnam|korean|japanese|sushi|filipino|indian/i],
  ['Burgers', '🍔', '#ffe9c7', /fast food|american|diner|barbecue|burger/i], ['More', '🍽️', '#e6edf2', /./],
].map(([name, emoji, color, match]) => ({ name, emoji, color, match }));
const kindOf = (v) => KINDS.find((k) => k.match.test(v.category));
const ratingText = (v) => (v.rating != null ? `${v.rating} ★ (${(v.reviews ?? 0).toLocaleString()}) · ` : '');
const filters = { kind: 'All', status: 'not_on_bilt', q: '' };

function venueCard(v, { rank, note, onclick } = {}) {
  const k = kindOf(v);
  return h(onclick ? 'button' : 'div', { class: 'vcard', onclick },
    h('span', { class: 'tile', style: `background:${k.color}` }, h('span', { class: 'emoji', 'aria-hidden': 'true' }, k.emoji),
      rank && h('span', { class: 'badge' }, `#${rank} to visit`), v.stage !== 'prospect' && h('span', { class: 'badge right' }, v.stage)),
    h('span', { class: 'vname' }, v.name),
    h('span', { class: 'vmeta' }, ratingText(v), v.category),
    h('span', { class: `vstatus ${v.biltStatus}` }, note ?? STATUS[v.biltStatus]));
}

async function repPage() {
  const [d, pipeline] = await Promise.all([api('/discover'), api('/pipeline')]);
  const byId = new Map(d.venues.map((v) => [v.id, v]));
  const next = new Map(d.visitNext.map((i) => [i.venueId, i]));
  const mapEl = h('div', { class: 'map tall' });
  const select = (id) => {
    api(`/venues/${id}/research`, {}).catch(() => {}); // start research now; the pitch page polls for it
    go(`/pitch/${id}`);
  };
  const open = (v) => (v.biltStatus === 'earns_points' ? undefined : () => select(v.id));
  const grid = h('div', { class: 'grid' });
  const count = h('span', { class: 'muted' });
  const kinds = h('div', { class: 'scroller kinds' });
  const chips = h('div', { class: 'scroller chips' });
  const draw = () => {
    kinds.replaceChildren(...[{ name: 'All', emoji: '🏙️' }, ...KINDS].map((k) =>
      h('button', { class: 'kind', 'aria-pressed': String(filters.kind === k.name), onclick: () => { filters.kind = k.name; draw(); } }, h('i', { 'aria-hidden': 'true' }, k.emoji), k.name)));
    chips.replaceChildren(...[['all', 'All'], ...Object.entries(STATUS)].map(([s, label]) =>
      h('button', { class: 'chip', 'aria-pressed': String(filters.status === s), onclick: () => { filters.status = s; draw(); } },
        `${label} · ${d.venues.filter((v) => s === 'all' || v.biltStatus === s).length}`)));
    const q = filters.q.trim().toLowerCase();
    const shown = d.venues
      .filter((v) => (filters.status === 'all' || v.biltStatus === filters.status) && (filters.kind === 'All' || kindOf(v).name === filters.kind) && (!q || `${v.name} ${v.category} ${v.address}`.toLowerCase().includes(q)))
      .sort((x, y) => (next.get(x.id)?.rank ?? 999) - (next.get(y.id)?.rank ?? 999) || x.name.localeCompare(y.name));
    count.textContent = plural(shown.length, 'place');
    grid.replaceChildren(...(shown.length ? shown.map((v) => venueCard(v, { rank: next.get(v.id)?.rank, onclick: open(v) })) : [h('p', { class: 'muted' }, 'Nothing matches these filters.')]));
  };
  const section = (id, title, sub, ...body) => h('section', { class: 'section', id }, h('div', { class: 'section-head' }, h('h2', {}, title), id === 'all' ? count : null), sub && h('p', { class: 'muted' }, sub), ...body);
  const scrollTo = (id) => () => document.getElementById(id)?.scrollIntoView();

  app.replaceChildren(
    h('p', { class: 'muted', style: 'margin:0' }, 'Pitching in'),
    h('h1', {}, d.neighborhood.name),
    h('input', { type: 'search', placeholder: 'Search restaurants', 'aria-label': 'Search restaurants', value: filters.q, oninput: (e) => { filters.q = e.target.value; draw(); } }),
    kinds, chips,
    section('next', 'Visit next', 'Not on Bilt yet, ranked for a pitch today. Tap one to prepare its pitch.',
      h('div', { class: 'scroller carousel' }, ...d.visitNext.slice(0, 12).map((i) => venueCard(byId.get(i.venueId), { rank: i.rank, note: i.reasons[0]?.label, onclick: () => select(i.venueId) })))),
    pipeline.entries.length ? section('pipeline', 'Your pipeline', null, h('table', {}, h('tbody', {}, ...pipeline.entries.map((e) =>
      h('tr', {}, h('td', { style: 'width:56px' }, h('span', { class: 'avatar', style: `background:${kindOf(e.venue).color}` }, kindOf(e.venue).emoji)),
        h('td', {}, link(`/pitch/${e.venue.id}`, e.venue.name), h('div', { class: 'muted' }, e.venue.category)), h('td', {}, h('span', { class: 'pill' }, e.stage)),
        h('td', { class: 'num' }, e.pilotId ? link(`/pilot/${e.pilotId}`, 'Invoice') : '')))))) : null,
    section('map', 'On the map', `Bilt status as of ${new Date(d.biltSnapshotAt).toLocaleDateString()}. Green earns points, amber is bookable only, red is not on Bilt.`, mapEl),
    section('all', 'All restaurants', null, grid),
    h('nav', { class: 'dock', 'aria-label': 'Sections' }, h('button', { class: 'primary', onclick: scrollTo('next') }, 'Visit next'), h('button', { onclick: scrollTo('map') }, 'Map'), h('button', { onclick: scrollTo('all') }, 'All')),
  );
  draw();
  venueMap(mapEl, d.neighborhood.center, 16, d.venues);
}

// ── Pitch page ──────────────────────────────────────────────────────────────
function busyCard(research) {
  const b = research.busyness;
  if (!b) return null;
  const weekdays = b.byDay.filter((d) => d.day !== 'Saturday' && d.day !== 'Sunday');
  const hours = Array.from({ length: 24 }, (_, hour) => weekdays.reduce((n, d) => n + (d.hours.find((x) => x.hour === hour)?.pct ?? 0), 0) / Math.max(weekdays.length, 1));
  const open = hours.map((p, i) => (p > 0 ? i : -1)).filter((i) => i >= 0);
  if (!open.length) return null;
  const [first, last] = [open[0], open[open.length - 1]];
  const range = Array.from({ length: last - first + 1 }, (_, i) => first + i);
  const quiet = b.quietWindows.find((w) => w.days === 'Weekdays');
  const isQuiet = (hour) => quiet && hour >= quiet.startHour && hour < quiet.endHour;
  return withId('busy', card('When you are busy, on a typical weekday',
    h('div', { class: 'bars', role: 'img', 'aria-label': 'Typical busyness by hour on weekdays' }, ...range.map((hour) =>
      h('div', { class: isQuiet(hour) ? 'quiet' : '', style: `height:${Math.max(hours[hour], 2)}%`, title: `${hourLabel(hour)}: ${Math.round(hours[hour])}% of your busiest hour` }))),
    h('div', { class: 'axis' }, ...range.map((hour) => h('span', {}, (hour - first) % 3 === 0 ? hourLabel(hour) : ''))),
    ...b.quietWindows.map((w) => h('p', {}, h('b', {}, `${w.days}: `), `your slowest stretch is ${hourLabel(w.startHour)} to ${hourLabel(w.endHour)}, at about ${w.averagePct}% of your busiest hour.`)),
    h('p', { class: 'muted' }, h('span', { class: 'legend' }), 'Slowest stretch: where an offer to nearby Bilt members would help most.'),
  ));
}

function estimateCard(pitch) {
  const values = Object.fromEntries(pitch.estimate.inputs.map((i) => [i.key, i.default]));
  const out = h('div', { class: 'result', 'aria-live': 'polite' });
  const show = (i, v) => (i.key === 'memberVisitsPerMonth' ? `${v}` : usd(v));
  const update = () => {
    const gross = values.memberVisitsPerMonth * values.averageSpendCents;
    const fee = values.memberVisitsPerMonth * values.perOrderFeeCents;
    out.replaceChildren(
      h('div', { class: 'muted' }, 'Estimated monthly sales from Bilt members, after fees'),
      h('div', { class: 'big' }, usd(gross - fee)),
      h('div', { class: 'muted' }, `${usd(gross)} in sales − ${usd(fee)} in Bilt fees`),
    );
  };
  const sliders = pitch.estimate.inputs.map((i) => {
    const value = h('b', {}, show(i, i.default));
    return h('label', {},
      h('span', { class: 'slider-head' }, h('span', {}, i.label, ': ', value), h('span', { class: `pill ${i.provenance === 'real' ? 'real' : ''}` }, i.provenance === 'real' ? i.basis ?? 'From your data' : 'Sample starting value')),
      h('input', { type: 'range', min: i.min, max: i.max, step: i.step, value: i.default, oninput: (e) => { values[i.key] = Number(e.target.value); value.textContent = show(i, values[i.key]); update(); } }));
  });
  update();
  return card('What Bilt members could be worth to you', ...sliders, out, h('p', { class: 'muted', style: 'margin-top:10px' }, pitch.estimate.disclaimer));
}

function researchBlocks(pitch, status) {
  const r = pitch.research;
  if (!r) {
    const run = h('button', { class: 'secondary', onclick: async () => { await api(`/venues/${pitch.venue.id}/research`, {}); render(); } }, status === 'failed' ? 'Try again' : 'Research this restaurant');
    return [h('section', { class: 'card' },
      status === 'pending'
        ? h('p', {}, h('span', { class: 'spinner' }), 'Researching this restaurant: reviews, busy times and menu. This takes about 30 seconds.')
        : h('div', {}, h('p', { class: status === 'failed' ? 'error' : '' }, status === 'failed' ? 'Could not gather research on this restaurant.' : 'No research on this restaurant yet.'), h('div', { class: 'actions' }, run)))];
  }
  const p = r.profile ?? {};
  const stats = [
    p.rating != null && h('div', { class: 'stat' }, h('b', {}, `${p.rating} ★`), h('span', {}, `from ${(p.reviewCount ?? 0).toLocaleString()} Google reviews`)),
    r.reviews && h('div', { class: 'stat' }, h('b', {}, `${Math.round(r.reviews.positiveShare * 100)}%`), h('span', {}, `of ${r.reviews.sampled} sampled reviews give 4 or 5 stars`)),
    r.menu && h('div', { class: 'stat' }, h('b', {}, usd(r.menu.medianPriceCents)), h('span', {}, `median price across ${r.menu.itemCount} menu items`)),
    r.busyness && h('div', { class: 'stat' }, h('b', {}, `${r.busyness.peak.day.slice(0, 3)} ${hourLabel(r.busyness.peak.hour)}`), h('span', {}, 'your busiest hour of the week')),
  ].filter(Boolean);
  return [
    r.summary && h('section', { class: 'summary', id: 'overview' },
      h('p', { class: 'headline' }, r.summary.headline),
      h('ul', {}, ...r.summary.points.map((x) => h('li', {}, x))),
      h('p', { class: 'muted' }, 'Summary written by AI from the facts on this page.')),
    stats.length ? h('div', { class: 'stats' }, ...stats) : null,
    h('div', { class: 'cols' },
      busyCard(r),
      r.reviews?.highlights.length ? withId('reviews', card('What your customers say', ...r.reviews.highlights.map((x) => h('blockquote', {}, x.text, h('footer', {}, '★'.repeat(x.rating)))))) : null,
    ),
    r.systems?.length ? card('Systems you already use', h('p', {}, r.systems.map((s) => `${s.provider} (${s.kind === 'order' ? 'ordering' : 'reservations'})`).join(', '), '. Bilt works alongside them.')) : null,
  ];
}

async function pitchPage(id) {
  const [pitch, research, discover] = await Promise.all([api(`/venues/${id}/pitch`), api(`/venues/${id}/research`), api('/discover')]);
  const v = pitch.venue;
  if (v.stage === 'prospect') api(`/venues/${id}/stage`, { stage: 'pitched' }).catch(() => {});
  const mapEl = h('div', { class: 'map' });
  const kind = kindOf(v);
  const tabs = h('nav', { class: 'scroller tabs', 'aria-label': 'Sections' });
  const joinUrl = `${location.origin}${pitch.signupPath}`;
  const qr = qrcode(0, 'M');
  qr.addData(joinUrl);
  qr.make();
  const qrSvg = h('div');
  qrSvg.innerHTML = qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true }); // SVG generated locally from our own URL
  const local = ['localhost', '127.0.0.1'].includes(location.hostname);
  const sources = pitch.research?.sources ?? [];

  app.replaceChildren(
    h('div', { class: 'hero', style: `background:${kind.color}` }, h('span', { class: 'emoji', 'aria-hidden': 'true' }, kind.emoji), link('/', '←', 'back')),
    h('div', { class: 'store' }, h('span', { class: 'logo', 'aria-hidden': 'true' }, kind.emoji), h('h1', {}, v.name),
      h('p', { class: 'muted' }, ratingText(v), v.category, ' · ', v.address), h('span', { class: `vstatus ${v.biltStatus}` }, STATUS[v.biltStatus])),
    tabs,
    h('div', { class: 'stack' },
      ...researchBlocks(pitch, research.status),
      h('div', { class: 'cols' },
        withId('block', card(`Your block: ${pitch.block.label}`, mapEl,
          h('p', { style: 'margin-top:12px' }, `Within a ${walk(pitch.nearby.radiusMeters)}: ${plural(pitch.nearby.earnsPoints, 'restaurant')} where Bilt members earn points, ${pitch.nearby.bookableOnly} bookable through Bilt, and ${pitch.nearby.notOnBilt} not on Bilt.`))),
        card('Neighbours already on Bilt', h('table', {}, h('tbody', {}, ...pitch.neighborsOnBilt.map((n) =>
          h('tr', {}, h('td', {}, h('b', {}, n.name), h('div', { class: 'muted' }, n.category)), h('td', {}, h('span', { class: `vstatus ${n.biltStatus}`, style: 'margin:0' }, STATUS[n.biltStatus])), h('td', { class: 'num muted' }, walk(n.distanceMeters))))))),
      ),
      h('div', { class: 'cols' },
        withId('estimate', estimateCard(pitch)),
        withId('signup', card('Start a pilot',
          h('ul', { class: 'terms' }, ...pitch.pilotTerms.summary.map((t) => h('li', {}, t))),
          h('div', { class: 'qr' }, h('b', {}, 'Scan to sign up on your phone'), qrSvg, link(pitch.signupPath, 'or open the sign-up page here'),
            local && h('span', { class: 'muted' }, 'This page is open on localhost, so the code only works on this computer. Open the app by this computer’s network address to scan from a phone.')))),
      ),
    ),
    sources.length ? h('p', { class: 'muted foot' }, 'Sources: ', ...sources.flatMap((s, i) => [i ? '; ' : '', s.url ? h('a', { href: s.url, target: '_blank', rel: 'noopener' }, s.label) : s.label])) : null,
    foot(pitch.disclaimer),
  );
  const jump = (id) => () => document.getElementById(id)?.scrollIntoView();
  tabs.replaceChildren(...[['overview', 'Overview'], ['busy', 'Busy times'], ['reviews', 'Reviews'], ['block', 'Your block'], ['estimate', 'Estimate'], ['signup', 'Sign up']]
    .filter(([id]) => document.getElementById(id)).map(([id, label]) => h('button', { class: 'chip', onclick: jump(id) }, label)));
  app.append(h('nav', { class: 'dock' }, h('button', { class: 'primary', onclick: jump('signup') }, 'Sign up with QR code')));
  venueMap(mapEl, pitch.block.center, 17, discover.venues, v.id);
  if (research.status === 'pending') pollTimer = setTimeout(render, 3000);
}

// ── Owner sign-up ───────────────────────────────────────────────────────────
async function joinPage(id) {
  const pitch = await api(`/venues/${id}/pitch`);
  const name = h('input', { type: 'text', autocomplete: 'name', required: true });
  const role = h('input', { type: 'text', value: 'Owner' });
  const error = h('p', { class: 'error', role: 'alert' });
  const submit = h('button', { type: 'submit', style: 'width:100%' }, 'Accept and start pilot');
  app.replaceChildren(h('div', { class: 'narrow stack' },
    h('div', {}, h('h1', {}, `Start a Bilt pilot at ${pitch.venue.name}`), h('p', { class: 'muted' }, pitch.venue.address)),
    card('Pilot terms', h('ul', { class: 'terms', style: 'margin-bottom:0' }, ...pitch.pilotTerms.summary.map((t) => h('li', {}, t)))),
    h('form', { class: 'card', onsubmit: async (e) => {
      e.preventDefault();
      submit.disabled = true;
      try {
        const pilot = await api('/pilots', { venueId: id, acceptedBy: { name: name.value, role: role.value } });
        go(`/pilot/${pilot.id}`);
      } catch (err) {
        error.textContent = err.message;
        submit.disabled = false;
      }
    } }, h('label', {}, 'Your name', name), h('label', {}, 'Your role', role), submit, error),
    foot(pitch.disclaimer),
  ));
}

// ── Pilot invoice ───────────────────────────────────────────────────────────
async function pilotPage(id) {
  const [pilot, ledger] = await Promise.all([api(`/pilots/${id}`), api(`/pilots/${id}/ledger`)]);
  const date = (iso) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  let handoff = null;
  if (pilot.status === 'graduated') {
    const hd = await api(`/pilots/${id}/handoff`);
    const p = hd.prefill;
    handoff = card('Handed off to Bilt onboarding',
      h('p', {}, h('b', {}, p.businessName), `, ${p.address}`), h('p', {}, `${p.category} · Contact: ${p.contactName} (${p.contactRole})`),
      h('p', {}, `Pilot: ${plural(p.pilotSummary.orders, 'order')}, ${usd(p.pilotSummary.orderAmountCents)} in sales, ${usd(p.pilotSummary.feeCents)} in fees `, p.pilotSummary.provenance === 'sample' && h('span', { class: 'pill' }, 'Includes sample orders')),
      h('p', {}, h('a', { href: hd.onboardingUrl, target: '_blank', rel: 'noopener' }, 'Continue at Bilt for Business')));
  }
  app.replaceChildren(h('div', { class: 'stack', style: 'max-width:820px;margin:0 auto' },
    h('div', {}, h('h1', {}, ledger.venue.name),
      h('div', { style: 'display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:8px 0' }, h('span', { class: `vstatus ${pilot.status === 'active' ? 'earns_points' : ''}` }, `Pilot ${pilot.status}`), h('span', { class: 'muted' }, `${ledger.venue.address} · Accepted by ${pilot.acceptedBy.name} (${pilot.acceptedBy.role})`))),
    h('div', { class: 'stats' },
      h('div', { class: 'stat' }, h('b', {}, ledger.totals.orders), h('span', {}, 'member orders')),
      h('div', { class: 'stat' }, h('b', {}, usd(ledger.totals.orderAmountCents)), h('span', {}, 'sales from members')),
      h('div', { class: 'stat' }, h('b', {}, usd(ledger.totals.feeCents)), h('span', {}, 'owed to Bilt'))),
    card(`Invoice ${ledger.invoiceNumber}`,
      h('p', { class: 'muted' }, `${date(ledger.periodStart)} to ${date(ledger.periodEnd)} · No upfront cost · ${usd(pilot.terms.perOrderFeeCents)} per member order`),
      ledger.entries.length
        ? h('table', { style: 'margin-top:8px' },
            h('thead', {}, h('tr', {}, h('th', {}, 'Date'), h('th', {}, 'Order'), h('th', { class: 'num' }, 'Order total'), h('th', { class: 'num' }, 'Bilt fee'))),
            h('tbody', {}, ...ledger.entries.map((e) => h('tr', {}, h('td', { class: 'muted' }, new Date(e.at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })),
              h('td', {}, e.description.replace(' (sample order)', ''), ' ', e.provenance === 'sample' && h('span', { class: 'pill' }, 'Sample')), h('td', { class: 'num' }, e.orderAmountCents != null ? usd(e.orderAmountCents) : ''), h('td', { class: 'num' }, usd(e.feeCents))))),
            h('tfoot', {}, h('tr', {}, h('th', { colspan: 2 }, plural(ledger.totals.orders, 'member order')), h('th', { class: 'num' }, usd(ledger.totals.orderAmountCents)), h('th', { class: 'num' }, usd(ledger.totals.feeCents)))))
        : h('p', { style: 'margin-top:12px' }, 'No member orders yet. You owe nothing.'),
      pilot.status === 'active' && h('div', { class: 'actions' },
        h('button', { class: 'secondary', onclick: async () => { await api(`/pilots/${id}/sample-order`, {}); render(); } }, 'Record a sample order'),
        h('button', { onclick: async () => { await api(`/pilots/${id}/graduate`, {}); render(); } }, 'Graduate to Bilt onboarding'))),
    handoff,
    foot('Prototype, not endorsed by Bilt.'),
  ));
}

async function render() {
  clearTimeout(pollTimer);
  const [, page, id] = location.pathname.split('/');
  try {
    if (!page) await repPage();
    else if (page === 'pitch' && id) await pitchPage(decodeURIComponent(id));
    else if (page === 'join' && id) await joinPage(decodeURIComponent(id));
    else if (page === 'pilot' && id) await pilotPage(decodeURIComponent(id));
    else app.replaceChildren(h('p', {}, 'Page not found. ', link('/', 'Back to restaurants')));
  } catch (e) {
    app.replaceChildren(h('section', { class: 'card' }, h('p', { class: 'error' }, e.message), h('p', {}, link('/', 'Back to restaurants'))));
  }
}
window.addEventListener('popstate', render);
document.querySelector('header.top a').addEventListener('click', (e) => { e.preventDefault(); go('/'); });
render();
