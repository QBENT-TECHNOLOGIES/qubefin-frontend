import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { ApiPaths } from 'qubefin-core';
import {
  GeoTagPointMapRequest,
  GeoTagPointMapResponse,
  GeoTagPointSearchRequest,
  GeoTagPointSearchResponse,
  GeoTagPointSelectRequest,
  GeoTagPointSelectResponse,
} from '../models/geo-tag';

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
    return this.http.post<GeoTagPointSearchResponse>(`${this.basePath}/v2/geo-tags/points/search`, req);
  }

  /** B5b: pins (few enough) or clusters for the visible map area. */
  map(req: GeoTagPointMapRequest) {
    return this.http.post<GeoTagPointMapResponse>(`${this.basePath}/geo-tags/points/map`, req);
  }

  /** B5c: every selectable match (no area), or those in view (`bounds`) or in a drawn shape (`polygon`). */
  select(req: GeoTagPointSelectRequest) {
    return this.http.post<GeoTagPointSelectResponse>(`${this.basePath}/geo-tags/points/select`, req);
  }
}
