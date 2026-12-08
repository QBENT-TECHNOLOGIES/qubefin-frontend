import { distanceMeters } from './geo-utils';
import { LiveGpsFix } from './live-message';

/**
 * Cleaning of a day's GPS fixes before they are drawn or summed (8 Dec 2026).
 *
 * Phones that fall back to tower / Wi-Fi location (battery saver, poor sky view) send fixes that are 100 m – 5 km off and
 * jump back and forth every few seconds. Summed raw, a Credit Officer who rode about 52 km showed 317.6 km: 96% of it came
 * from segments touching a fix worse than 50 m, 152 segments implied 120 – 1,170 km/h, and 90 fixes jumped out and back. The rules below keep the real
 * path and drop the noise; the same numbers should be applied by the backend for allowances (see the tracking API doc).
 */
export const GPS_CLEAN_RULES = {
  /** Fixes less accurate than this (the phone's own `accuracy`, metres) are left out. Unknown accuracy is kept. */
  maxAccuracyMeters: 50,
  /** A fix that would mean moving faster than this from the last kept fix is a jump and is left out. */
  maxSpeedKmph: 120,
  /** After this many jumps in a row the last kept fix was the odd one: restart from the current fix (no distance added). */
  reanchorAfterJumps: 3,
  /** Distance is counted only once the position has moved more than the fixes' error, and at least this much. */
  minStepMeters: 10,
  /**
   * Spike: a fix more than `spikeMinMeters` from both neighbours while the neighbours are close to each other (within
   * `spikeReturnRatio` of the shorter leg) is a jump out and straight back, and is left out.
   */
  spikeMinMeters: 100,
  spikeReturnRatio: 0.35,
} as const;

/** The rules as numbers, so a caller can pass other values (e.g. a stricter accuracy). */
export type GpsCleanRules = { readonly [K in keyof typeof GPS_CLEAN_RULES]: number };

export interface CleanedTrail {
  /** Fixes kept, oldest first: what the map draws. */
  fixes: LiveGpsFix[];
  /** Distance over the kept fixes, with standing-still jitter ignored. */
  distanceKm: number;
  /** Straight sum over every fix, as received (for comparison only). */
  rawDistanceKm: number;
  totalFixes: number;
  /** Left out for poor accuracy. */
  lowAccuracy: number;
  /** Left out as impossible jumps or out-and-back spikes. */
  jumps: number;
}

/** `fixes` oldest first. */
export function cleanGpsFixes(fixes: readonly LiveGpsFix[], rules: GpsCleanRules = GPS_CLEAN_RULES): CleanedTrail {
  // 1. Accuracy.
  let rawM = 0;
  const accurate: LiveGpsFix[] = [];
  for (let i = 0; i < fixes.length; i++) {
    const f = fixes[i];
    if (i > 0) rawM += distanceMeters(fixes[i - 1].location, f.location);
    if (f.accuracyMeters != null && f.accuracyMeters > rules.maxAccuracyMeters) continue;
    accurate.push(f);
  }
  const lowAccuracy = fixes.length - accurate.length;

  // 2. Out-and-back spikes (repeated until none is left, as removing one can reveal the next).
  const { kept: smooth, removed: spikes } = removeSpikes(accurate, rules.spikeMinMeters, rules.spikeReturnRatio);

  // 3. Impossible speed from the last kept fix.
  const kept: LiveGpsFix[] = [];
  /** Indexes in `kept` where the path restarts after an outlier: no distance is counted across them. */
  const restarts = new Set<number>();
  let jumps = spikes;
  let jumpRun = 0;
  for (const f of smooth) {
    const last = kept.at(-1);
    if (last) {
      const secs = (Date.parse(f.at) - Date.parse(last.at)) / 1000;
      const kmph = secs > 0 ? (distanceMeters(last.location, f.location) / secs) * 3.6 : Infinity;
      if (kmph > rules.maxSpeedKmph && ++jumpRun < rules.reanchorAfterJumps) {
        jumps++;
        continue;
      }
      if (kmph > rules.maxSpeedKmph) {
        // Several "jumps" in a row: the last kept fix was the outlier. Start again here (kept, so not counted as a jump);
        // no distance is counted across the restart.
        restarts.add(kept.length);
        kept.push(f);
        jumpRun = 0;
        continue;
      }
    }
    jumpRun = 0;
    kept.push(f);
  }

  // Distance: move an anchor only when the position has clearly changed, so jitter while standing still adds nothing.
  let m = 0;
  let anchor: LiveGpsFix | undefined;
  for (const [i, f] of kept.entries()) {
    if (!anchor || restarts.has(i)) {
      anchor = f;
      continue;
    }
    const d = distanceMeters(anchor.location, f.location);
    if (d > Math.max(anchor.accuracyMeters ?? 0, f.accuracyMeters ?? 0, rules.minStepMeters)) {
      m += d;
      anchor = f;
    }
  }
  return {
    fixes: kept,
    distanceKm: m / 1000,
    rawDistanceKm: rawM / 1000,
    totalFixes: fixes.length,
    lowAccuracy,
    jumps,
  };
}

function removeSpikes(fixes: LiveGpsFix[], minMeters: number, returnRatio: number): { kept: LiveGpsFix[]; removed: number } {
  let list = fixes;
  let removed = 0;
  for (let changed = true; changed && list.length > 2; ) {
    changed = false;
    const out: LiveGpsFix[] = [list[0]];
    for (let i = 1; i < list.length - 1; i++) {
      const a = out[out.length - 1].location;
      const b = list[i].location;
      const c = list[i + 1].location;
      const ab = distanceMeters(a, b);
      const bc = distanceMeters(b, c);
      if (ab > minMeters && bc > minMeters && distanceMeters(a, c) < returnRatio * Math.min(ab, bc)) {
        removed++;
        changed = true;
        continue;
      }
      out.push(list[i]);
    }
    out.push(list[list.length - 1]);
    list = out;
  }
  return { kept: list, removed };
}

/** Share of the day's fixes left out (0 – 1). */
export function droppedShare(t: Pick<CleanedTrail, 'totalFixes' | 'lowAccuracy' | 'jumps'>): number {
  return t.totalFixes ? (t.lowAccuracy + t.jumps) / t.totalFixes : 0;
}

/** Above this share of left-out fixes the screens say the day's GPS data was poor. */
export const POOR_GPS_SHARE = 0.1;
