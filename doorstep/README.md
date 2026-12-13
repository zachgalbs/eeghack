# Doorstep

A mobile web app for a sales rep signing up restaurants door to door, and the page the rep hands to the owner.

## Rep field tool (`/`)

The home page is a separate, mobile-first tool for Bilt dining reps: a map of open venues within a 5, 10 or 20 minute walk, claims shared by every rep live (`/api/reps/claims/stream`), a prep screen (`/venue/:id`) laid out as the rep brief's two steps (General info: identity and quiet hours, lead value, decision-maker, competing programs; My Bilt pitch: nearby partners, the gap on Bilt they'd fill, Bilt buildings, past visits), a rep-only preview of the pitch (`/venue/:id/preview`: same scenes and numbers, a banner, no claim or visit side effects) and a seven-scene pitch (`/venue/:id/pitch`). The map shows only independent venues not on Bilt, open now, within the walk. Member demand (members who love the cuisine within 5, 10 and 20 minutes, and what they usually spend against the venue's price) is in the pitch, not on prep. Below `LOW_LOCAL_MEMBERS` (50) members within 10 minutes, prep shows a small-numbers notice by the preview button. The pitch's "Numbers", "Payoff" and "Starting is simple" scenes come from Kate's owner pitch: Bilt's published partner figures (check size, tips, five-star ratings, pricing) are in `src/lib/bilt-facts.ts` with their sources and tagged CITED; the similar places and the projection are example figures from `src/mock/peers.ts`, labelled on screen. Its venues, reps and member figures are **mock data** from `src/mock` (tagged MOCK); only the "on Bilt" partners and their open tables are live from the Bilt Member MCP (`/api/live/*`, cached, at most 60 calls a minute), tagged LIVE. The real-data flow below starts at `/leads`, linked from the home page.

Both use Kate's Doorstep design (`src/app/globals.css`): mint paper, white cards, teal, her four fonts, and one phone-width column on every screen.

## The flow (`/leads`)

1. **Map** (`/leads`): numbered pins are independent restaurants not on Bilt (the number is the rank), grey-blue dots are restaurants already on Bilt, and the white dot is a made-up demo location in the middle of the top ten leads (not the device's real one; the map says so). Tapping a pin slides up a card with the two numbers worth saying to the owner (homes within a 5 minute walk, and the Google rating); neighbours on Bilt, the health grade and contact details are on the restaurant's own screen. Tapping a grey-blue dot shows what Bilt offers there. Each pin is looked up on Bilt live before it is shown; any that Bilt already lists are removed.
2. **Research** (`/lead/:id`): public records first (homes nearby, health inspections, liquor licence, contact), then one button. About 30 seconds later the rep has a headline, three talking points, and a heads-up on what unhappy reviewers say. Each research step shows its headline figure, with "All data" underneath for everything else that came back: the week's busyness, opening hours, star breakdown, every review, the whole menu, and the ordering and booking systems the restaurant uses (marked when Bilt has announced that provider as a partner).
3. **QR code** (`/lead/:id/qr`): the owner scans it. The rep's screen shows when the page is opened and when the owner asks to be contacted.
4. **Owner page** (`/for/:id`): the owner's own rating, a customer quote, their quiet hours, the neighbours already on Bilt, and one button: "I'm interested".

`/sources` shows every data source and whether its last call worked.

## Run it

From the repository root, in two terminals:

```
npm run start:api      # backend, port 8790
npm run web:build && npm run web   # this app, port 3100
```

Open http://localhost:3100. To scan the QR code from a phone, the phone must be on the same Wi-Fi as this computer; the code already points at this computer's network address.

## Where the data comes from

Nothing is invented and nothing falls back to a stand-in. A source that fails is shown in red, with the reason.

| What you see | Source |
|---|---|
| Restaurants, addresses, ratings | Google Maps search, via String |
| Which restaurants are on Bilt | Bilt Member MCP: a saved list, plus a live lookup each time a restaurant is researched |
| Reviews, busy hours | The restaurant's Google listing, via String |
| Menu | The restaurant's own website, read by String |
| Ordering and booking systems | The "Order" and "Reserve" links on the Google listing, and the host of the restaurant's website and menu page. The card terminal at the counter cannot be seen from outside and is not guessed |
| Homes within a 5 minute walk | New York City property records (PLUTO): homes in buildings centred within 400 m. They are homes, not Bilt members |
| Health grade, last and first inspection | New York City health department inspection results |
| Liquor licence and its holder | New York State Liquor Authority active licences |
| What Bilt offers at a restaurant on it | The saved Bilt Member MCP list |
| Headline, talking points, heads-up | Claude, from the facts above only |

The three public-record sources need no key. `npm run data:city` reads them (three requests) and matches each restaurant by address and name into `data/city.json`; a restaurant with no confident match in a dataset shows nothing for it. `/sources` lists how many restaurants each source covers.

A restaurant can be pitched only when its listing, reviews and summary all came back. Busy hours and the menu are extras: when they are missing, that part of the owner page is left out.

The ranking is a rule of thumb, not a prediction. It is documented on `rankLeads` in `server/data/venues.ts`.

## Not built yet

- Hosting. The QR code works only on the same Wi-Fi as the computer running the app.
- Sign-in. Anyone who can reach the app can see the leads and the owners' contact details.
