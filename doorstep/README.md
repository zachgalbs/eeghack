# Doorstep

A mobile web app for a sales rep signing up restaurants door to door, and the page the rep hands to the owner.

## Rep field tool (`/`)

One mobile-first tool for Bilt dining reps, in Kate's Doorstep design (`src/app/globals.css`: mint paper, white cards, teal, her four fonts, one phone-width column on every screen).

1. **Map** (`/`): real restaurants near StuyTown that are independent and not on Bilt (Zach's lead list: Google Maps via String, each looked up on Bilt live), within a 5, 10 or 20 minute walk, best lead first by score out of 100. Claims are shared by every rep live (`/api/reps/claims/stream`); another rep's claim is amber with a dotted line from where they are. Venues the team has visited are yellow, and ones whose last visit was a no are grey (still tappable); tapping one shows the notes first. Unclaimed venues are red. Pin size and colour strength follow Zach's lead score (bigger, stronger = better lead). The map fills the screen; filter by venue type top-left, switch groups of venues on and off under "Layers" (off layers fade right back), and open the ranked list from "List" at the bottom. "Plan" takes a goal (say 5 venues) and picks the stops that best trade lead score against walking, numbered on the map with the route drawn; taken and declined venues are left out.
2. **Prep** (`/venue/:id`), in the rep brief's two steps. General info: the restaurant, public records (homes nearby from NYC PLUTO, health inspections, liquor licence, contact), and **research** on demand: Google listing, Bilt lookup, reviews, menu, then Claude's talking points, each step showing its source and what came back, with "All data" underneath. Then lead value, decision-maker (only when one is found) and competing programs (the ordering and booking systems research finds, once it has run). My Bilt pitch: nearby Bilt partners (live), the gap on Bilt they'd fill (Bilt's listings), Bilt buildings, past visits. Once research is ready, "Show the owner a QR code" opens `/lead/:id/qr`, which leads to the owner page (`/for/:id`) with an "I'm interested" button.
3. **Preview** (`/venue/:id/preview`) and **pitch** (`/venue/:id/pitch`): seven scenes. Member demand (members who love the cuisine within 5, 10 and 20 minutes, and what they spend) is in the pitch. Bilt's published partner figures are in `src/lib/bilt-facts.ts`, tagged CITED.

**What is real and what is mock.** Restaurants, ratings, categories, addresses, lead scores, public records, research, Bilt partners and the gap are real. The Bilt Member MCP has no member or per-restaurant data, so the members, each venue's price, opening and busy hours, manager, competing programs (until research), past visits and the reps are made up in `src/mock` and carry a red **MOCK** mark wherever they appear. Real sources are tagged LIVE or CITED, hidden until the rep taps "Show sources". Below `LOW_LOCAL_MEMBERS` (50) members within 10 minutes, prep shows a small-numbers notice. `/sources` shows every data source and whether its last call worked.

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
