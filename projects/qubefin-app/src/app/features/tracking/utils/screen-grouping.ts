import { GeoPoint } from '../models/geo';

/** Web-Mercator world pixel at zoom `z` (Google's tile maths). */
export function worldPx(p: GeoPoint, z: number): { x: number; y: number } {
  const size = 256 * 2 ** z;
  const sin = Math.min(Math.max(Math.sin((p.lat * Math.PI) / 180), -0.9999), 0.9999);
  return { x: ((p.lng + 180) / 360) * size, y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * size };
}

/**
 * Greedy grouping by on-screen distance at zoom `z`: any item closer than `radiusPx` to a group's first item joins it.
 * Items keep their order, so a group's first member (its seed) is stable while nothing moves.
 */
export function groupByScreenDistance<T>(items: readonly T[], at: (item: T) => GeoPoint, z: number, radiusPx: number): { singles: T[]; groups: T[][] } {
  const px = items.map((it) => worldPx(at(it), z));
  const grid = new Map<string, number[]>();
  px.forEach((w, i) => {
    const key = `${Math.floor(w.x / radiusPx)}:${Math.floor(w.y / radiusPx)}`;
    const cell = grid.get(key);
    if (cell) cell.push(i);
    else grid.set(key, [i]);
  });
  const taken = new Uint8Array(items.length);
  const singles: T[] = [];
  const groups: T[][] = [];
  items.forEach((item, i) => {
    if (taken[i]) return;
    taken[i] = 1;
    const members = [item];
    const cx = Math.floor(px[i].x / radiusPx);
    const cy = Math.floor(px[i].y / radiusPx);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (const j of grid.get(`${cx + dx}:${cy + dy}`) ?? []) {
          if (taken[j] || Math.hypot(px[j].x - px[i].x, px[j].y - px[i].y) >= radiusPx) continue;
          taken[j] = 1;
          members.push(items[j]);
        }
      }
    }
    if (members.length === 1) singles.push(item);
    else groups.push(members);
  });
  return { singles, groups };
}
