// The one neighbourhood this prototype covers: StuyTown + Peter Cooper Village and the streets bordering them.
export const AREA = {
  name: 'Stuyvesant Town',
  center: { lat: 40.7335, lng: -73.9778 },
  bounds: {
    south: 40.7295,
    north: 40.7385,
    west: -73.984,
    east: -73.9715,
  },
} as const;

/** Great-circle distance in metres. */
export function distanceMeters(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6_371_000;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
