# Doorstep (hackathon prototype)

The owner's page is a three-card, 30-second pitch (`src/lib/pitch.ts`) over a 3D StuyTown (three.js, `src/components/app/city.ts`). Buildings, streets, parks and the river are real, from OpenStreetMap (© OpenStreetMap contributors, ODbL); rebuild with `node scripts/build-map.cjs <overpass-export.json>`. Landmarks are modelled by hand in `landmarks.ts`; the building site by Avenue C is staged and not on the map. The city is drawn in black and white; only the owner's building is in colour. The restaurants are real (positions from OpenStreetMap, research in `src/lib/briefs.ts`); whether they are on Bilt has not been checked. Fonts are in `src/fonts`, all SIL Open Font License: Ronzino, Absans and Necto Mono from Collletttivo, Patriot from Republish.

Field tool for restaurant reps: Find → Pitch → Prove → Graduate.

```
npm run build
npm start
```

Open the app by your computer's network address (not localhost) so a phone on the same Wi-Fi can scan the QR codes.

| Screen | Route | Who |
|---|---|---|
| Map and visit order | `/` | Rep |
| Briefing to read before a visit | `/brief/[id]` | Rep |
| QR and live status | `/pitch/[id]` | Rep |
| Counter walkthrough, estimate, pilot terms, counter QR | `/report/[id]` | Owner |
| Live counter screen | `/counter/[id]` | Owner |
| Order and pay | `/order/[id]` | Member |
| Onboarding handoff | `/graduate/[id]` | Rep |

## Not real yet

- Spend per person and visit order are our estimates, the order menu is a sample, and Bilt status is unchecked (`src/lib/data.ts`). The briefs are a snapshot from 12 December 2026.
- Bilt Member MCP (status lookup, table booking) is not connected.
- Bilt Checkout is simulated (`pay` in `src/app/order/[id]/page.tsx`).
- Onboarding handoff only flips a flag.
- Pilot state is in memory and resets with the server.
- Terms and fee percentage are placeholders.
