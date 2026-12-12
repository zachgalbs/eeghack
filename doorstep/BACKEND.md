# How Doorstep talks to the backend

The backend is the server in the parent folder (`server/`, port 8790). `next.config.ts` forwards two paths to it:

| Doorstep path | Backend path | Used for |
|---|---|---|
| `/api/pilot/:id` | `/api/doorstep/pilot/:id` | Pilot state, polled every 1.2 s by `usePilot` (`src/lib/pilot.ts`) |
| `/backend/*` | `/api/*` | Everything else, through `src/lib/backend.ts` |

Set `BACKEND_URL` to point at a backend that is not on `http://localhost:8790`.

## The pilot API

`Pilot` is `{ stage, order? }`. Stages, in order: `pitched`, `opened`, `accepted`, `ordered`, `graduated`.
`order` is `{ items: [{ name, quantity, price }], total, payment }`, where `payment` is always `bilt_checkout_staging` and `reference` is the Checkout session.

| Method | Path | Does |
|---|---|---|
| `GET` | `/api/pilot/:id` | Returns the pilot; `{ "stage": "pitched" }` if there is none |
| `POST` | `/api/pilot/:id` | Body `{ stage }`. The stage only moves forward. `ordered` cannot be set here; only a payment sets it |
| `DELETE` | `/api/pilot/:id` | Resets to `pitched` |

## Other calls

| Call | Does |
|---|---|
| `POST /backend/venues/:id/research` | Starts research on a restaurant. `GET` the same path to poll it |
| `GET /backend/venues/:id/bilt-check` | Live lookup on Bilt through the Member MCP |
| `GET /backend/status` | Each data source, whether it is connected, and the outcome of its last call |
| `GET /backend/doorstep/menu/:id` | The restaurant's real menu items, or `problem` saying why there are none; and whether Checkout is connected |
| `POST /backend/doorstep/orders` | Body `{ venueId, items: [{ name, quantity }] }`. The server prices the order and returns `checkoutUrl`. Refused (503) when Bilt Checkout has no key; never simulated |
| `POST /backend/doorstep/visits/:id` | Body `{ outcome, objections?, note? }`. Logs a visit. `outcome` is `not_in`, `not_interested`, `follow_up` or `pitched`; `objections` are from `hardware`, `discounting`, `cost`, `member_demand`, `timing`, `other` |
| `GET /backend/doorstep/visits/:id` | That restaurant's visits, newest first |
| `GET /backend/doorstep/overview` | Per restaurant: stage, when each stage was reached, visits, paid orders, research status and account health; plus totals (funnel, outcomes, objections) |
| `GET /backend/doorstep/orders/:orderId` | Confirms a Checkout payment with Bilt after the member returns |

## Changing the restaurant list

The list lives in `src/lib/spots.json`. Do not edit it by hand. From the parent folder:

```
npm run data:doorstep
npm run web:build
```

That picks the restaurants (`scripts/sync-doorstep.ts`: every restaurant on Bilt in view, plus the top-ranked ones that are not), places each on its real building, and works out its walking routes (`doorstep/scripts/build-map.cjs`, OpenStreetMap data, ODbL). Pages list their IDs from the file at build time, so rebuild after changing it.

## Before real use

- The API has no authentication.
- Bilt Checkout only redirects back to `https` or `http://localhost`, so paying from a phone needs the app served over https.
- Keep keys in the parent folder's `.env` (ignored by git).
