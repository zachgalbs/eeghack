// Every number the rep tool makes up lives here. Change one and the whole demo follows.
// Anything shown from this folder carries a MOCK tag in the app.

/** Same seed, same demo: change it to reshuffle venues and members. */
export const SEED = 14;

/** Where the rep stands when the phone won't share a location, or is far from StuyTown: 1st Ave & E 14th St. */
export const DEFAULT_REP_LOCATION = { lat: 40.7316, lng: -73.9822, label: "1st Ave & E 14th St" };
/** Farther than this from StuyTown and the app uses the default location instead (metres). */
export const MAX_LIVE_LOCATION_DISTANCE_M = 3000;

/** Walking speed for straight-line walk times (metres a minute). */
export const WALK_M_PER_MIN = 80;
export const RADIUS_OPTIONS_MIN = [5, 10, 20] as const;
export const DEFAULT_RADIUS_MIN = 5;

/** Fixes the clock for demos (0–23), or null for the real time. `?hour=15` in the URL does the same. */
export const DEMO_HOUR: number | null = null;

export const VENUE_COUNT = 40;
/** Share of venues in each Bilt state. The rest are not on Bilt. */
export const SHARE_BOOKABLE = 0.2;
export const SHARE_EARNS = 0.15;
/** Share of venues that are part of a chain. The map shows independents only. */
export const SHARE_CHAIN = 0.15;
/** Share of venues whose manager the scraper finds on their site or listings. */
export const SHARE_MANAGER_FOUND = 0.6;
/** Share of venues running each kind of competing program. */
export const SHARE_PROGRAMS = { loyalty: 0.3, reservation: 0.35, "card-offer": 0.15 } as const;
/** Share of venues another rep has already visited. */
export const SHARE_VISITED = 0.35;
/** Below this many members within 10 minutes, prep flags the numbers as small. */
export const LOW_LOCAL_MEMBERS = 50;
/** Share of venues opened in the last 12 months. */
export const SHARE_RECENTLY_OPENED = 0.3;
/** A venue counts as quiet when it is at most this busy (0–100). */
export const QUIET_BELOW = 40;

/** Mock Bilt members around StuyTown. Each lives near one of the buildings below. */
export const MEMBER_COUNT = 4200;
/** How far members live from their building (metres, about one standard deviation). */
export const MEMBER_SPREAD_M = 260;
/** Bilt buildings near StuyTown, with each one's share of the members. */
export const BUILDINGS = [
  { name: "Stuyvesant Town", lat: 40.7317, lng: -73.9776, weight: 0.42 },
  { name: "Peter Cooper Village", lat: 40.7365, lng: -73.9765, weight: 0.18 },
  { name: "E 11th St & 2nd Ave", lat: 40.7303, lng: -73.9868, weight: 0.1 },
  { name: "E 21st St & 2nd Ave", lat: 40.7368, lng: -73.9826, weight: 0.1 },
  { name: "Ave B & E 7th St", lat: 40.7241, lng: -73.9813, weight: 0.1 },
  { name: "Irving Pl & E 17th St", lat: 40.7356, lng: -73.9876, weight: 0.1 },
] as const;

/** How likely a member is to love each cuisine (weights, need not add to 1). */
export const CUISINE_TASTE: Record<string, number> = {
  Italian: 0.26, Japanese: 0.22, Mexican: 0.2, "Coffee & bakery": 0.3, Thai: 0.14, Korean: 0.14,
  Mediterranean: 0.16, American: 0.18, Indian: 0.12, Chinese: 0.15, Vegan: 0.08, "Wine bar": 0.12,
};
/** Share of members most comfortable at each price tier ($ to $$$$). */
export const PRICE_COMFORT = [0.18, 0.42, 0.3, 0.1] as const;
/** When members eat out, by hour (weights). */
export const DINING_HOURS: Record<number, number> = {
  8: 3, 9: 4, 10: 3, 11: 4, 12: 9, 13: 8, 14: 3, 15: 2, 16: 2, 17: 4, 18: 9, 19: 12, 20: 11, 21: 7, 22: 4, 23: 2,
};

/** Starting values for the estimate sliders on the pitch. */
export const ESTIMATE = { visitRatePct: 4, averageCheck: 32, ringMinutes: 10 } as const;

/** Average check at each price tier ($ to $$$$), our estimate. */
export const AVERAGE_CHECK_BY_PRICE = [14, 32, 58, 110] as const;
/**
 * Similar places on Bilt and the extra guests a week each gets: example figures, because Bilt publishes
 * nothing per restaurant. The best of three is picked from this range (quick spots under $20 get more visits);
 * the other two are 2 and 5 fewer. The projection is their average.
 */
export const PEER_GUESTS = { quick: [29, 40], sitDown: [15, 22], behindBest: [0, 2, 5] } as const;

/** The QR on the last pitch scene. A placeholder, not a real onboarding link. */
export const ONBOARDING_URL = (venueId: string) => `https://onboarding.example.com/bilt/${venueId}`;

/** Claims by other reps, made when the map opens and no other rep holds anything, so the demo shows them. */
export const SEEDED_OTHER_CLAIMS = 3;
