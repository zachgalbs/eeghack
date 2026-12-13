# Doorstep

A mobile web app for a sales rep signing up restaurants door to door, and the page the rep hands to the owner.

## The flow

1. **Map** (`/`): covers everything within a mile of the middle of Stuyvesant Town. Every restaurant is a small dot (solid for high priority, outlined for medium, pale for low, amber once researched, red if research failed). Those in view are also drawn as pills, researched ones and then the best first, with more appearing as you zoom in; a pill that would cover a better one is left out, and its dot stands in for it. A pill is the restaurant's name over three numbers: its Google rating, the homes within a 5 minute walk, and the minutes on foot from the blue dot (a straight line at an easy pace, not a route). An amber dot before the name means it has been researched, and a red "!" that research failed. Faint green dots are restaurants already on Bilt, and the blue dot is a made-up demo location in the middle of the area (not the device's real one; the map says so). Tapping a pill slides up a card with the next step (research it, or see the research) and walking directions in Google Maps; neighbours on Bilt, the health grade and contact details are on the restaurant's own screen. Tapping a green dot shows what Bilt offers there. The 50 highest-scoring are looked up on Bilt live without being asked, and any other when it is researched; any that Bilt already lists are removed.

2. **Research** (`/lead/:id`): public records first (homes nearby, health inspections, liquor licence, contact), then one button. About 30 seconds later the rep has a headline, three talking points, and a heads-up on what unhappy reviewers say. Each research step shows its headline figure, with "All data" underneath for everything else that came back: the week's busyness, opening hours, star breakdown, every review, the whole menu, and the ordering and booking systems the restaurant uses (marked when Bilt has announced that provider as a partner).
3. **QR code** (`/lead/:id/qr`): the owner scans it. The rep's screen shows when the page is opened, when the owner confirms their details, and when they tap through to Bilt's portal.
4. **Owner page** (`/for/:id`): the owner's own rating, a customer quote, their quiet hours, the neighbours already on Bilt, and how Bilt works for a restaurant. Then three steps: confirm the restaurant's details (pre-filled from the research), say who they are and agree to be contacted, and go to Bilt's own sign-up portal to apply. The details are saved for the rep only. Nothing is sent to Bilt, and the page never says the restaurant is registered: the owner applies on Bilt's site and Bilt reviews it.

`/sources` shows every data source and whether its last call worked.

## Run it

From the repository root, in two terminals:

```
npm run start:api      # backend, port 8790
npm run web:build && npm run web   # this app, port 3100
```

Open http://localhost:3100. To scan the QR code from a phone, the phone must be on the same Wi-Fi as this computer; the code already points at this computer's network address.

## Host it

The `Dockerfile` at the repository root builds one container: the API on port 8790 and this app in front of it on `$PORT`. Only the app is public. Once the app is on a public address the QR code points at that address, so any phone can scan it.

| Variable | What it is for |
|---|---|
| `DATA_DIR` | A persistent disk. The research, each pitch's progress (`state.json`) and the Bilt sign-in (`bilt-mcp-tokens.json`) are kept there. To carry them over, copy `.data/state.json` and `.secrets/bilt-mcp-tokens.json` into it |
| `DOORSTEP_PASSWORD` | The browser asks for it once (any user name) on every screen except the owner's page. Without it nothing is protected |
| `STRING_API_KEY`, `ANTHROPIC_API_KEY` | As in `.env` |

On Railway: a service with a volume mounted at `DATA_DIR`, the variables above, then `railway up`.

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

The priority is a rule of thumb, not a prediction. The scoring is documented on `rankLeads` in `server/data/venues.ts`.

## Not built yet

- Accounts. There is one shared password (`DOORSTEP_PASSWORD`), not a sign-in per rep. An owner's page is open to anyone who has its address.
