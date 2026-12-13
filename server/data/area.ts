// The ground this prototype covers: everything within a mile of the middle of StuyTown.
const center = { lat: 40.7335, lng: -73.9778 };
/** One mile. */
export const RADIUS_M = 1609;
const M_PER_DEG_LAT = 111_320;
const mPerDegLng = M_PER_DEG_LAT * Math.cos((center.lat * Math.PI) / 180);

export const AREA = {
  name: 'Stuyvesant Town',
  center,
  radiusMeters: RADIUS_M,
  /** The box around the circle; a place is in the area only if `inArea` says so. */
  bounds: {
    south: center.lat - RADIUS_M / M_PER_DEG_LAT,
    north: center.lat + RADIUS_M / M_PER_DEG_LAT,
    west: center.lng - RADIUS_M / mPerDegLng,
    east: center.lng + RADIUS_M / mPerDegLng,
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

/** Within a mile of the centre. */
export const inArea = (p: { lat: number; lng: number }) => distanceMeters(center, p) <= RADIUS_M;

/** Search points covering the circle: a square grid `spacing` metres apart, keeping the points in or just outside it. */
export function gridPoints(spacing: number): Array<{ lat: number; lng: number }> {
  const n = Math.ceil(RADIUS_M / spacing);
  const points = [];
  for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) {
    const p = { lat: center.lat + (i * spacing) / M_PER_DEG_LAT, lng: center.lng + (j * spacing) / mPerDegLng };
    if (distanceMeters(center, p) <= RADIUS_M + spacing / 2) points.push(p);
  }
  return points;
}
