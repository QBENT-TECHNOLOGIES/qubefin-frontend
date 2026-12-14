import { GeoPoint } from '../models/geo';
import { distanceMeters } from './geo-utils';
import { GPS_CLEAN_RULES, cleanGpsFixes } from './gps-clean';
import { LiveGpsFix } from './live-message';

/**
 * Road check (8 Dec 2026): the shortest road distance through the places a person's accurate GPS fixes prove they were,
 * in the order they were there. It is a **minimum**: the real ride cannot be shorter. It does not depend on the noisy
 * fixes, so it holds on days with poor GPS, and an odometer reading below it is wrong (or another vehicle was used).
 * Checked on Sumanta Das Bairagya, 8 Dec 2026: 12 stops + 1 turnaround → 60.4 km on roads, odometer 24 km.
 */
export const ROAD_CHECK_RULES = {
  /** Only fixes at least this accurate place a waypoint. */
  maxAccuracyMeters: 20,
  /** The accurate trail is simplified until no point is farther than this from the simplified line. */
  toleranceMeters: 300,
  /** Waypoints closer than this to the previous one are dropped. */
  minGapMeters: 150,
  /** At most this many waypoints per day (the tolerance grows until it fits). */
  maxWaypoints: 60,
  /** An odometer reading below this share of the road minimum is flagged (room for rounding and road geometry). */
  odometerFlagRatio: 0.9,
} as const;

export type RoadCheckRules = { readonly [K in keyof typeof ROAD_CHECK_RULES]: number };

/** Waypoints for a day's road check, oldest first. Fewer than 2 means there is nothing to check. */
export function roadCheckWaypoints(fixes: readonly LiveGpsFix[], rules: RoadCheckRules = ROAD_CHECK_RULES): GeoPoint[] {
  const accurate = cleanGpsFixes(fixes, { ...GPS_CLEAN_RULES, maxAccuracyMeters: rules.maxAccuracyMeters }).fixes.map((f) => f.location);
  if (accurate.length < 2) return [];
  let tolerance = rules.toleranceMeters;
  let points = thin(simplify(accurate, tolerance), rules.minGapMeters);
  while (points.length > rules.maxWaypoints) {
    tolerance *= 1.5;
    points = thin(simplify(accurate, tolerance), rules.minGapMeters);
  }
  return points.length >= 2 ? points : [];
}

/** Dashed violet line for Google's road route of a road check (no `google` namespace needed before the map loads). */
export const ROAD_CHECK_LINE: google.maps.PolylineOptions = {
  strokeOpacity: 0,
  clickable: false,
  zIndex: 5,
  icons: [{ icon: { path: 'M 0,-1 0,1', strokeOpacity: 0.9, strokeColor: '#7C3AED', strokeWeight: 3, scale: 3 }, offset: '0', repeat: '14px' }],
};

/** True when an odometer distance is below what the roads allow (the reading is wrong, or another vehicle was used). */
export function odometerBelowRoads(odometerKm: number | null | undefined, roadKm: number | null | undefined, rules: RoadCheckRules = ROAD_CHECK_RULES): boolean {
  return odometerKm != null && roadKm != null && roadKm > 0 && odometerKm < roadKm * rules.odometerFlagRatio;
}

/** Douglas–Peucker on a local flat projection (fine for a day's area). Keeps the first and last point. */
function simplify(points: GeoPoint[], toleranceMeters: number): GeoPoint[] {
  const lat0 = (points[0].lat * Math.PI) / 180;
  const xy = points.map((p) => ({ x: p.lng * 111_320 * Math.cos(lat0), y: p.lat * 110_574 }));
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const stack: [number, number][] = [[0, points.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    let worst = -1;
    let worstD = toleranceMeters;
    for (let i = a + 1; i < b; i++) {
      const d = segmentDistance(xy[i], xy[a], xy[b]);
      if (d > worstD) {
        worstD = d;
        worst = i;
      }
    }
    if (worst > 0) {
      keep[worst] = 1;
      stack.push([a, worst], [worst, b]);
    }
  }
  return points.filter((_, i) => keep[i]);
}

function segmentDistance(p: { x: number; y: number }, a: { x: number; y: number }, b: { x: number; y: number }): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2)) : 0;
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/** Drops points closer than `gap` to the previous kept one; the last point is always kept. */
function thin(points: GeoPoint[], gap: number): GeoPoint[] {
  const out: GeoPoint[] = [];
  points.forEach((p, i) => {
    const last = out.at(-1);
    if (!last || distanceMeters(last, p) >= gap) out.push(p);
    else if (i === points.length - 1) out[out.length - 1] = p;
  });
  return out;
}
