# Doorstep (hackathon prototype)

The owner's page is a tap-through story over a 3D StuyTown (three.js, `src/components/app/city.ts`). Buildings, streets, parks and the river are real, from OpenStreetMap (© OpenStreetMap contributors, ODbL); rebuild with `node scripts/build-map.cjs <overpass-export.json>`. Landmarks are modelled by hand in `landmarks.ts`; the building site by Avenue C is staged and not on the map. The dome on the owner's roof is a [Shader Park](https://shaderpark.com) sculpture, recompiled with `node scripts/build-dome.mjs`. Restaurants are real (Google Maps, via String) and their Bilt status comes from the Bilt Member MCP. Fonts are in `src/fonts`, all SIL Open Font License: Ronzino, Absans and Necto Mono from Collletttivo, Patriot from Republish.

Field tool for restaurant reps: Find → Pitch → Prove → Graduate.

Doorstep needs the backend in the parent folder. From the parent folder:

```
npm run start:api     # backend on http://localhost:8790
npm run web:build     # build Doorstep
npm run web           # Doorstep on http://localhost:3100
```

Set `BACKEND_URL` if the backend is somewhere else. Open the app by your computer's network address (not localhost) so a phone on the same Wi-Fi can scan the QR codes.

| Screen | Route | Who |
|---|---|---|
| Map and visit order | `/` | Rep |
| QR and live status | `/pitch/[id]` | Rep |
| Counter walkthrough, estimate, pilot terms, counter QR | `/report/[id]` | Owner |
| Live counter screen | `/counter/[id]` | Owner |
| Order and pay | `/order/[id]` | Member |
| Onboarding handoff | `/graduate/[id]` | Rep |

## Where the data comes from

Nothing on these screens is invented, and nothing falls back to a stand-in. When a source fails, the screen says so in red, with the reason.

| What you see | Source |
|---|---|
| Restaurants, addresses, ratings | Google Maps search, via String |
| Which restaurants are on Bilt | Bilt Member MCP (`omnisearch`), as a saved list, plus a live `get_restaurant_by_name` lookup on each pitch page |
| Reviews, busy hours | The restaurant's Google listing, via String, fetched when the rep pitches it |
| Menu items and prices | The restaurant's own website, read by String |
| Talking points and the "About you" summary | Claude, from the facts above only |
| Payment | Bilt Checkout (staging) |
| Walking routes and the 3D city | OpenStreetMap |

- The map page has a "Where this data comes from" panel showing each service, whether it is connected, and whether its last call worked.
- Every piece of research lists its parts (listing, busy hours, reviews, menu, summary) with the source and what came back, or exactly why nothing did.
- A red bar appears on every page if the backend can't be reached.
- With no menu found, the order page shows no menu. With no Bilt Checkout key, orders are refused. Neither is simulated.

## What is an assumption, and labelled as one

- Member orders a week and the fee percentage on the estimate: sliders the owner sets.
- The average check, only when no menu price was found.
- The 8% fee on the counter screen.
- Pilot terms are a draft.
- Walking times start from a fixed point (1st Ave and E 14th St), not the rep's live location.
- "Mark as handed off" records the handoff here; nothing is sent to Bilt.
