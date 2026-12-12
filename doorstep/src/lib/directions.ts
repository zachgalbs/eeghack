// Walking directions open in the rep's own maps app, from wherever they are now.
// Restaurants have no stored coordinates, so the destination is searched by name and street address.
import type { Spot } from "./data";

const place = (s: Spot) => encodeURIComponent(`${s.name}, ${s.address}, New York, NY`);

export const appleMaps = (s: Spot) => `https://maps.apple.com/?daddr=${place(s)}&dirflg=w`;
export const googleMaps = (s: Spot) => `https://www.google.com/maps/dir/?api=1&destination=${place(s)}&travelmode=walking`;
