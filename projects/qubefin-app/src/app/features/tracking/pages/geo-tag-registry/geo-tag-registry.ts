import { DatePipe, NgClass } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { GoogleMap, MapAdvancedMarker, MapCircle } from '@angular/google-maps';
import { MatCheckboxModule } from '@angular/material/checkbox';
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
import {
  DEFAULT_CENTER,
  centroid,
  formatCoords,
  formatDistance,
  googleMapsLink,
} from '../../utils/geo-utils';
import { MarkerContentCache } from '../../utils/marker-content';
import { GEO_TAG_KIND } from '../../utils/tracking-labels';
import { needsVerifiedLocation } from '../../utils/job-rules';
import { MapStatus } from '../../components/shared/map-status/map-status';
import {
  TrkSelectSearch,
  matchesWords,
} from '../../components/shared/select-search/trk-select-search';
import { ReportService } from '../../../Report/Service/report-service';

/**
 * View only (product owner, 4 Nov 2026): no location is changed from the web. Group, member and employee-home locations
 * are captured and verified on the mobile app; branch locations come from the Organisation Unit.
 */
@Component({
  selector: 'qfin-geo-tag-registry',
  imports: [
    DatePipe,
    NgClass,
    FormsModule,
    MatCheckboxModule,
    MatFormFieldModule,
    MatInputModule,
    MatPaginatorModule,
    MatSelectModule,
    MatTableModule,
    MatTooltipModule,
    LucideDynamicIcon,
    GoogleMap,
    MapAdvancedMarker,
    MapCircle,
    MapStatus,
    TrkSelectSearch,
  ],
  templateUrl: './geo-tag-registry.html',
})
export class GeoTagRegistry {
  readonly store = inject(GeoTagStore);
  private readonly reports = inject(ReportService);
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
    return [
      ...(kind !== 'Branch' ? ['photo'] : []),
      'name',
      ...(GROUP_KINDS.includes(kind) ? ['group'] : []),
      'branch',
      'location',
    ];
  });
  readonly hasCo = computed(() => CO_KINDS.includes(this.store.kind()));
  readonly hasGroup = computed(() => GROUP_KINDS.includes(this.store.kind()));

  /** Cascading filters (2 Dec 2026): branch → Credit Officer → group; each list comes from the one above it. */
  readonly coHint = computed(() => (!this.store.branchId() ? 'Choose a branch first' : null));
  readonly groupHint = computed(() =>
    !this.store.creditOfficerId() ? 'Choose a Credit Officer first' : null,
  );

  /** Search text inside each filter's dropdown (name or code). */
  readonly branchQuery = signal('');
  readonly coQuery = signal('');
  readonly groupQuery = signal('');
  readonly branchOptions = computed(() =>
    this.store.branches().filter((b) => matchesWords(this.branchQuery(), b.name, b.code)),
  );
  readonly coOptions = computed(() =>
    this.store.creditOfficers().filter((o) => matchesWords(this.coQuery(), o.name, o.employeeCode)),
  );
  readonly groupOptions = computed(() =>
    this.store.groups().filter((g) => matchesWords(this.groupQuery(), g.name, g.code)),
  );
  /** Filter row inside the list card (same pattern as Jobs & Tasks); the Filter button shows/hides it. */
  readonly showFilters = signal(true);
  readonly searchDraft = signal(this.store.searchText());

  readonly selectedId = signal<string | null>(null);
  readonly selected = computed(
    () => this.store.tags().find((t) => t.refId === this.selectedId()) ?? null,
  );

  readonly tagged = computed(() => this.store.tags().filter((t) => !!t.location));
  readonly mapCenter = computed(
    () =>
      this.selected()?.location ??
      centroid(
        this.tagged().map((t) => t.location!),
        DEFAULT_CENTER,
      ),
  );
  readonly mapZoom = computed(() =>
    this.selected()?.location ? 15 : this.store.kind() === 'Branch' ? 8 : 10,
  );

  readonly pins = computed(() => {
    const color = GEO_TAG_KIND[this.store.kind()].color;
    return this.tagged().map((t) => ({
      id: t.refId,
      position: t.location!,
      title: `${t.name} · ${t.refCode}`,
      content: this.markers.pin(`g-${t.refId}`, '', color, {
        small: t.refId !== this.selectedId(),
        selected: t.refId === this.selectedId(),
      }),
    }));
  });

  readonly circleOptions = computed<google.maps.CircleOptions>(() => {
    const c = GEO_TAG_KIND[this.store.kind()].color;
    return { strokeColor: c, strokeWeight: 1.5, fillColor: c, fillOpacity: 0.12, clickable: false };
  });
  readonly mapOptions: google.maps.MapOptions = {
    streetViewControl: false,
    mapTypeControl: true,
    fullscreenControl: true,
    clickableIcons: false,
  };

  constructor() {
    this.maps.load().catch(() => undefined);
  }

  /** A kind without a CO / group drops those filters, so they do not come back hidden. */
  setKind(kind: GeoTagKind) {
    if (!CO_KINDS.includes(kind)) this.store.creditOfficerId.set(null);
    if (!GROUP_KINDS.includes(kind)) this.store.groupId.set(null);
    this.store.setFilter(this.store.kind, kind);
    this.selectedId.set(null);
  }

  onBranch(branchId: string | null) {
    this.store.setBranch(branchId);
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
    return t.kind === 'Branch'
      ? `${t.radiusMeters / 1000} km operating radius`
      : `${t.radiusMeters} m match radius`;
  }

  /** Groups, members and OD members whose location is not verified yet (from the mobile app): badge only, they can still get tasks. */
  unverified(t: GeoTag) {
    // `verified` is not sent by E1 yet: only a definite false shows the badge.
    return !!t.location && t.verified === false && needsVerifiedLocation(t.kind);
  }

  /** Opens the tagging photo (a signed S3 link, valid for about 30 minutes after the list loaded). */
  openPhoto(t: GeoTag, e?: Event) {
    e?.stopPropagation();
    if (!t.photoUrl) return;
    const ext =
      /\.(\w{3,4})(?:\?|$)/.exec(new URL(t.photoUrl).pathname + '?')?.[1]?.toLowerCase() ?? 'jpg';
    this.documents.open({
      url: t.photoUrl,
      documentName: `${t.refCode}-geotag`,
      extension: ext,
      downloadAccess: true,
    });
  }

  exportList() {
    const kind = this.store.kind();
    this.reports.getGeoTagReport(kind).subscribe((blob) => {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `GeoTag_${kind}_Report.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
    });
  }
}
