import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { ApiPaths } from 'qubefin-core';
import { map } from 'rxjs';
import { GeoPoint } from '../models/geo';
import {
  GeoTagPointMapRequest,
  GeoTagPointMapResponse,
  GeoTagPointSearchRequest,
  GeoTagPointSearchResponse,
  GeoTagPointSelectRequest,
  GeoTagPointSelectResponse,
  GeoTagPointSummary,
  PlaceAvailability,
} from '../models/geo-tag';

/** The backend sends `{ lat: 0, lng: 0 }` for a place that is not geo-tagged (seen 3 Dec 2026); the contract says `null`. */
function realLocation(p: GeoPoint | null | undefined): GeoPoint | null {
  return p && (p.lat !== 0 || p.lng !== 0) ? p : null;
}

/**
 * Since 2 Dec 2026 a missing or unverified location never blocks a place (contract rule 3.2.13), but the backend still
 * answers `Blocked` / `LocationNotVerified`. Such a place is treated as available; the "Location Not Verified" badge
 * comes from `verified` alone. Other reasons (pending with the same person, already in this job) are kept.
 */
function realAvailability(a: PlaceAvailability): PlaceAvailability {
  return a?.reason === 'LocationNotVerified' ? { ...a, state: 'Available', reason: null } : a;
}

/**
 * While the backend still blocks for location (its rows say `LocationNotVerified`), its `countByState.Blocked` also holds
 * every untagged / unverified place: move those to Available so "N available", "Select all N" and "N unavailable" add up.
 * Does nothing once the backend follows rule 3.2.13 (no row carries that reason any more).
 */
function realSummary(s: GeoTagPointSummary | null, legacy: boolean): GeoTagPointSummary | null {
  if (!s || !legacy) return s;
  const untagged = Object.values(s.untaggedByKind ?? {}).reduce((a, n) => a + (n ?? 0), 0);
  const blocked = s.countByState?.Blocked ?? 0;
  const moved = Math.min(blocked, untagged + (s.notVerifiedCount ?? 0));
  return { ...s, countByState: { ...s.countByState, Available: (s.countByState?.Available ?? 0) + moved, Blocked: blocked - moved } };
}

function clean<T extends { location: GeoPoint | null; availability: PlaceAvailability }>(p: T): T {
  return { ...p, location: realLocation(p.location), availability: realAvailability(p.availability) };
}

/**
 * Places for the task picker (Create job / Add tasks), filtered, paged, counted and clustered on the server.
 * The three calls take the same filter body, so the list, the map and the selection always agree.
 */
@Injectable({ providedIn: 'root' })
export class PlacePickerService {
  private readonly http = inject(HttpClient);
  private readonly basePath = `${ApiPaths.TRACKING}`;

  /** B5a: one page of the list, plus the facet counts when `includeSummary` is true. */
  search(req: GeoTagPointSearchRequest) {
    return this.http
      .post<GeoTagPointSearchResponse>(`${this.basePath}/v2/geo-tags/points/search`, req)
      .pipe(
        map((r) => {
          const legacy = r.items.some((p) => p.availability?.reason === 'LocationNotVerified');
          return { ...r, items: r.items.map(clean), summary: realSummary(r.summary, legacy) };
        }),
      );
  }

  /** B5b: pins (few enough) or clusters for the visible map area. */
  map(req: GeoTagPointMapRequest) {
    // A place with no real location has no pin.
    return this.http
      .post<GeoTagPointMapResponse>(`${this.basePath}/geo-tags/points/map`, req)
      .pipe(map((r) => ({ ...r, points: r.points.map(clean).filter((p) => !!p.location) })));
  }

  /** B5c: every selectable match (no area), or those in view (`bounds`) or in a drawn shape (`polygon`). */
  select(req: GeoTagPointSelectRequest) {
    return this.http
      .post<GeoTagPointSelectResponse>(`${this.basePath}/geo-tags/points/select`, req)
      .pipe(map((r) => ({ ...r, items: r.items.map(clean) })));
  }
}
