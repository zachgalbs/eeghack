# Connecting a backend

## Run it

Node 20.9 or newer (built and tested on 24).

```
npm ci
npm run build
npm start
```

## What to replace

| What | Where | Today |
|---|---|---|
| Pilot state API | `src/app/api/pilot/[id]/route.ts` | An in-memory `Map`, lost on restart |
| Client of that API | `src/lib/pilot.ts` (`usePilot`) | Polls every 1.2 s |
| Types shared by both | `src/lib/stages.ts` | `Stage`, `Order`, `Pilot` |
| Restaurants and Bilt status | `src/lib/data.ts` (`SPOTS`) | Real restaurants, status `unchecked`; research for `/brief/:id` is in `src/lib/briefs.ts` |
| Payment | `pay` in `src/app/order/[id]/page.tsx` | A 1.2 s wait, then marks the order paid |

## The pilot API

`Pilot` is `{ stage, order? }`. Stages, in order: `pitched`, `opened`, `accepted`, `ordered`, `graduated`.
`order` is `{ items: [{ name, quantity, price }], total }`.

| Method | Path | Does |
|---|---|---|
| `GET` | `/api/pilot/:id` | Returns the pilot; `{ "stage": "pitched" }` if there is none |
| `POST` | `/api/pilot/:id` | Body `{ stage, order? }`. The stage only moves forward. `400` for an unknown stage |
| `DELETE` | `/api/pilot/:id` | Resets to `pitched` |

Keep these three responses the same and the screens need no changes.

## Before real use

- The API has no authentication, and `POST` does not validate `order` or recompute its total. Do both on the server.
- Take payment and prices on the server, never from the browser's request.
- Keep keys in `.env.local` (ignored by git, and not part of this export).

## Changing the restaurant list

- Pages under `/report`, `/pitch`, `/order`, `/counter` and `/graduate` list their IDs from `SPOTS` at build time (`generateStaticParams` in each `layout.tsx`).
- The 3D city imports `SPOTS` directly, and each restaurant's walking route is precomputed in `src/lib/stuytown.json` by `scripts/build-map.cjs`. A restaurant loaded from a database has no route or map position until you add one.
- To add one: add it to `SPOTS` and to `WANT` in `scripts/build-map.cjs`, then run `node scripts/build-map.cjs scripts/osm-export.json` (OpenStreetMap data, ODbL) and copy the printed `x`, `y` into `SPOTS`.
