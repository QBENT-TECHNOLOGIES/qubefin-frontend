import { DatePipe, NgClass } from '@angular/common';
import { Component, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { GoogleMap, MapAdvancedMarker, MapCircle } from '@angular/google-maps';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatSelectModule } from '@angular/material/select';
import { MatTableModule } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';
import { LucideDynamicIcon } from '@lucide/angular';
import { DocumentModalService } from 'qubefin-core';
import { GeoTag, GeoTagKind } from '../../models/geo-tag';
import { MapsLoaderService } from '../../services/maps-loader.service';
import { CO_KINDS, GROUP_KINDS, GeoTagStore } from '../../stores/geo-tag-store';
import { unitIdsOf } from '../../models/field-officer';
import { TrackingLookupStore } from '../../stores/tracking-lookup-store';
import { DEFAULT_CENTER, centroid, formatCoords, formatDistance, googleMapsLink } from '../../utils/geo-utils';
import { MarkerContentCache } from '../../utils/marker-content';
import { GEO_TAG_KIND } from '../../utils/tracking-labels';
import { needsVerifiedLocation } from '../../utils/job-rules';
import { MapStatus } from '../../components/shared/map-status/map-status';

/**
 * View only (product owner, 4 Nov 2026): no location is changed from the web. Group, member and employee-home locations
 * are captured and verified on the mobile app; branch locations come from the Organisation Unit.
 */
@Component({
  selector: 'qfin-geo-tag-registry',
  imports: [DatePipe, NgClass, FormsModule, MatFormFieldModule, MatInputModule, MatPaginatorModule, MatSelectModule, MatTableModule, MatTooltipModule, LucideDynamicIcon, GoogleMap, MapAdvancedMarker, MapCircle, MapStatus],
  templateUrl: './geo-tag-registry.html',
})
export class GeoTagRegistry {
  readonly store = inject(GeoTagStore);
  readonly lookup = inject(TrackingLookupStore);
  readonly maps = inject(MapsLoaderService);
  private readonly documents = inject(DocumentModalService);

  readonly GEO_TAG_KIND = GEO_TAG_KIND;
  readonly kinds = Object.keys(GEO_TAG_KIND) as GeoTagKind[];
  readonly formatCoords = formatCoords;
  readonly formatDistance = formatDistance;
  readonly googleMapsLink = googleMapsLink;
  private readonly markers = new MarkerContentCache();

  /** Group and Credit Officer columns only where they apply (groups: CO; members / OD members: group + CO). */
  readonly columns = computed(() => {
    const kind = this.store.kind();
    return ['name', ...(GROUP_KINDS.includes(kind) ? ['group'] : []), 'branch', 'location'];
  });
  readonly hasCo = computed(() => CO_KINDS.includes(this.store.kind()));
  readonly hasGroup = computed(() => GROUP_KINDS.includes(this.store.kind()));

  /** Credit Officers for the filter (in the chosen branch). The mapping is for filtering only. */
  readonly creditOfficers = computed(() => {
    const branchId = this.store.branchId();
    return this.lookup
      .officers()
      .filter((o) => o.role === 'Credit Officer' && (!branchId || unitIdsOf(o).includes(branchId)))
      .sort((a, b) => a.name.localeCompare(b.name));
  });
  /** The group list needs a branch or a Credit Officer first, unless the user's scope is a single branch. */
  readonly groupHint = computed(() =>
    !this.store.branchId() && !this.store.creditOfficerId() && this.lookup.branches().length !== 1 ? 'Choose a branch or Credit Officer first' : null,
  );
  /** Filter row inside the list card (same pattern as Jobs & Tasks); the Filter button shows/hides it. */
  readonly showFilters = signal(true);
  readonly searchDraft = signal(this.store.searchText());

  readonly selectedId = signal<string | null>(null);
  readonly selected = computed(() => this.store.tags().find((t) => t.refId === this.selectedId()) ?? null);

  readonly tagged = computed(() => this.store.tags().filter((t) => !!t.location));
  readonly mapCenter = computed(() => this.selected()?.location ?? centroid(this.tagged().map((t) => t.location!), DEFAULT_CENTER));
  readonly mapZoom = computed(() => (this.selected()?.location ? 15 : this.store.kind() === 'Branch' ? 8 : 10));

  readonly pins = computed(() => {
    const color = GEO_TAG_KIND[this.store.kind()].color;
    return this.tagged().map((t) => ({
      id: t.refId,
      position: t.location!,
      title: `${t.name} · ${t.refCode}`,
      content: this.markers.pin(`g-${t.refId}`, '', color, { small: t.refId !== this.selectedId(), selected: t.refId === this.selectedId() }),
    }));
  });

  readonly circleOptions = computed<google.maps.CircleOptions>(() => {
    const c = GEO_TAG_KIND[this.store.kind()].color;
    return { strokeColor: c, strokeWeight: 1.5, fillColor: c, fillOpacity: 0.12, clickable: false };
  });
  readonly mapOptions: google.maps.MapOptions = { streetViewControl: false, mapTypeControl: true, fullscreenControl: true, clickableIcons: false };

  constructor() {
    this.maps.load().catch(() => undefined);
    effect(() => this.store.groupsEnabled.set(this.lookup.branches().length === 1));
  }

  /** A kind without a CO / group drops those filters, so they do not come back hidden. */
  setKind(kind: GeoTagKind) {
    if (!CO_KINDS.includes(kind)) this.store.creditOfficerId.set(null);
    if (!GROUP_KINDS.includes(kind)) this.store.groupId.set(null);
    this.store.setFilter(this.store.kind, kind);
    this.selectedId.set(null);
  }

  onBranch(branchId: string | null) {
    this.store.setBranch(branchId, (id) => {
      const o = this.lookup.officerById().get(id);
      return o ? unitIdsOf(o) : undefined;
    });
    this.selectedId.set(null);
  }

  onCreditOfficer(coId: string | null) {
    this.store.setCreditOfficer(coId);
    this.selectedId.set(null);
  }

  /** Search, branch and "Missing only" go back to page 1 (E1 is paged). */
  setFilter<T>(sig: { set(v: T): void }, value: T) {
    this.store.setFilter(sig, value);
    this.selectedId.set(null);
  }

  applySearch() {
    const text = this.searchDraft().trim();
    if (text !== this.store.searchText()) this.setFilter(this.store.searchText, text);
  }

  resetFilters() {
    this.searchDraft.set('');
    this.store.searchText.set('');
    this.store.branchId.set(null);
    this.store.creditOfficerId.set(null);
    this.store.groupId.set(null);
    this.setFilter(this.store.onlyUntagged, false);
  }

  onPage(e: PageEvent) {
    this.store.setPage(e.pageIndex, e.pageSize);
    this.selectedId.set(null);
  }

  radiusLabel(t: GeoTag) {
    return t.kind === 'Branch' ? `${t.radiusMeters / 1000} km operating radius` : `${t.radiusMeters} m match radius`;
  }

  /** Groups, members and OD members need a verified location (from the mobile app) before they can get tasks. */
  unverified(t: GeoTag) {
    // `verified` is not sent by E1 yet: only a definite false shows the badge.
    return !!t.location && t.verified === false && needsVerifiedLocation(t.kind);
  }

  openPhoto(t: GeoTag) {
    if (t.photoUrl) this.documents.open({ url: t.photoUrl, documentName: `${t.refCode}-geotag`, extension: 'png', downloadAccess: true });
  }
}
