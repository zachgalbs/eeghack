# Backend routes

The app calls the backend through `/backend/*`, which `next.config.ts` forwards to `${BACKEND_URL}/api/*` (default `http://localhost:8790`). The shapes are in `src/types.ts` at the repository root and mirrored in `src/lib/backend.ts`.

| Route | What it does |
|---|---|
| `GET /backend/health` | `{ ok, lan }`. `lan` is this computer's network address, used for the QR code |
| `GET /backend/status` | Each data source, whether it is connected, and the outcome of its last call; how many restaurants each public record covers (`city`); and how much of each kind of data has come back so far (`coverage`) |
| `GET /backend/leads` | Everything the map shows: the area, the leads, best first (with location, score, the five signals behind it, phone, website and public records in `city`), the restaurants on Bilt (with Bilt's offer lines, description and link), and the progress of the live Bilt check |
| `GET /backend/leads/:id` | One lead with its research, what is missing, the neighbours on Bilt, and the owner's contact details once given |
| `POST /backend/leads/:id/research` | Starts research (`{ refresh: true }` to redo it). Returns at once; poll the lead |
| `POST /backend/leads/:id/stage` | `{ stage: "shown" \| "opened" }`. Forward only |
| `POST /backend/leads/:id/interest` | `{ name, phone }` from the owner. Sets the lead to `interested` |
| `DELETE /backend/leads/:id` | Forgets the pitch (stage and contact), keeps the research |
| `GET /backend/pitch/:id` | What the owner page shows, including `homesNearby` from city records. 409 until the research is good enough to pitch from |

A lead's `status` is one of `new`, `researching`, `failed`, `thin` (research finished but something required is missing), `ready`, `shown`, `opened`, `interested`.

Errors are `{ error: { code, message } }` with a 4xx or 5xx status; the message is written to be shown as is.
