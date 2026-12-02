import { httpResource } from '@angular/common/http';
import { Injectable, computed, signal } from '@angular/core';
import { ApiPaths } from 'qubefin-core';
import { GroupSearchRequest, PagedResult, SortDirection, TrackingGroup } from '../models/geo';
import { GeoTag, GeoTagKind, GeoTagSearchRequest, GeoTagSortOn } from '../models/geo-tag';

/** Most groups the Group filter loads at once (the most `groups/search` returns in one page). */
const GROUP_OPTIONS_LIMIT = 500;

/** Kinds mapped to a Credit Officer (the CO filter and column apply). */
export const CO_KINDS: readonly GeoTagKind[] = ['GroupCentre', 'Member', 'OdMember'];
/** Kinds that belong to a group (the Group filter and column apply). */
export const GROUP_KINDS: readonly GeoTagKind[] = ['Member', 'OdMember'];

/** Geo Tags page (E1, `POST geo-tags/search`, paged since 19 Nov 2026; CO and group filters since 1 Dec 2026). */
@Injectable({ providedIn: 'root' })
export class GeoTagStore {
  readonly kind = signal<GeoTagKind>('Branch');
  readonly searchText = signal('');
  /** Branch filter; sent as `organizationUnitId` (E1). */
  readonly branchId = signal<string | null>(null);
  readonly onlyUntagged = signal(false);
  /** Places mapped to this Credit Officer (filter only); sent as `coId`. */
  readonly creditOfficerId = signal<string | null>(null);
  /** Members / OD members of this group. */
  readonly groupId = signal<string | null>(null);
  readonly pageIndex = signal(0);
  readonly pageSize = signal(25);
  readonly sortOn = signal<GeoTagSortOn>('name');
  readonly sortDirection = signal<SortDirection>('asc');

  readonly tagsResource = httpResource<PagedResult<GeoTag>>(() => ({
    url: `${ApiPaths.TRACKING}/geo-tags/search`,
    method: 'POST',
    body: {
      kind: this.kind(),
      searchText: this.searchText().trim() || null,
      organizationUnitId: this.branchId(),
      onlyUntagged: this.onlyUntagged(),
      coId: CO_KINDS.includes(this.kind()) ? this.creditOfficerId() : null,
      groupId: GROUP_KINDS.includes(this.kind()) ? this.groupId() : null,
      sortOn: this.sortOn(),
      sortDirection: this.sortDirection(),
      pageIndex: this.pageIndex(),
      pageSize: this.pageSize(),
    } satisfies GeoTagSearchRequest,
  }));

  /** The rows of the current page. */
  readonly tags = computed(() => (this.tagsResource.hasValue() ? (this.tagsResource.value().items ?? []) : []));
  /** Every row matching the filters (all pages). */
  readonly totalRecords = computed(() => (this.tagsResource.hasValue() ? (this.tagsResource.value().totalRecords ?? 0) : 0));
  readonly loading = computed(() => this.tagsResource.isLoading());
  readonly error = computed(() => this.tagsResource.error());
  /** Rows on this page with no location yet. */
  readonly untaggedCount = computed(() => this.tags().filter((t) => !t.location).length);

  /**
   * Group options for the filter, narrowed by the chosen branch and Credit Officer. Loaded only for members / OD members,
   * and once a branch or CO is chosen (or the user's scope is a single branch), so a whole division's groups are never listed.
   */
  readonly groupsEnabled = signal(false);
  private readonly groupsResource = httpResource<PagedResult<TrackingGroup>>(() => {
    if (!GROUP_KINDS.includes(this.kind())) return undefined;
    const branchId = this.branchId();
    const coId = this.creditOfficerId();
    if (!branchId && !coId && !this.groupsEnabled()) return undefined;
    return {
      url: `${ApiPaths.TRACKING}/groups/search`,
      method: 'POST',
      body: {
        searchText: null,
        organizationUnitId: branchId,
        coEmployeeId: coId,
        sortOn: 'name',
        sortDirection: 'asc',
        pageIndex: 0,
        pageSize: GROUP_OPTIONS_LIMIT,
      } satisfies GroupSearchRequest,
    };
  });
  readonly groups = computed(() => (this.groupsResource.hasValue() ? this.groupsResource.value().items : []));
  readonly groupsLoading = computed(() => this.groupsResource.isLoading());

  /** Branch → Credit Officer → group: a wider choice drops a narrower pick that no longer fits. */
  setBranch(branchId: string | null, coBranchIds: (coId: string) => string[] | undefined) {
    this.branchId.set(branchId);
    const co = this.creditOfficerId();
    if (branchId && co && !(coBranchIds(co) ?? []).includes(branchId)) this.creditOfficerId.set(null);
    this.groupId.set(null);
    this.pageIndex.set(0);
  }

  setCreditOfficer(coId: string | null) {
    this.creditOfficerId.set(coId);
    this.groupId.set(null);
    this.pageIndex.set(0);
  }

  /** Changing a filter goes back to the first page. */
  setFilter<T>(sig: { set(v: T): void }, value: T) {
    sig.set(value);
    this.pageIndex.set(0);
  }

  setPage(pageIndex: number, pageSize: number) {
    this.pageSize.set(pageSize);
    this.pageIndex.set(pageIndex);
  }

  refresh() {
    this.tagsResource.reload();
  }
}
