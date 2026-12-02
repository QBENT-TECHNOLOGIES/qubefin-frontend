import { httpResource } from '@angular/common/http';
import { Injectable, computed, signal } from '@angular/core';
import { ApiPaths } from 'qubefin-core';
import { PagedResult, SortDirection } from '../models/geo';
import { GeoTag, GeoTagKind, GeoTagSearchRequest, GeoTagSortOn } from '../models/geo-tag';

/** Cascading filter options (2 Dec 2026): branch → Credit Officer → group, each from its own reference call. */
export interface BranchOption {
  id: string;
  name: string;
  code: string;
}
export interface CreditOfficerOption {
  employeeId: string;
  employeeCode: string;
  name: string;
}
export interface GroupOption {
  id: string;
  code: string;
  name: string;
}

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

  // ---- Cascading filter options: branch → Credit Officer → group ----

  /** The signed-in user's branches (`GET user-wise-branches`). */
  private readonly branchesResource = httpResource<BranchOption[]>(() => `${ApiPaths.TRACKING}/user-wise-branches`);
  readonly branches = computed(() => (this.branchesResource.hasValue() ? (this.branchesResource.value() ?? []) : []));
  readonly branchesLoading = computed(() => this.branchesResource.isLoading());

  /** Credit Officers of the chosen branch (`GET branch-wise-credit-officers`; a branch is required). */
  private readonly creditOfficersResource = httpResource<CreditOfficerOption[]>(() => {
    const branchId = this.branchId();
    if (!branchId || !CO_KINDS.includes(this.kind())) return undefined;
    return { url: `${ApiPaths.TRACKING}/branch-wise-credit-officers`, params: { organizationUnitId: branchId } };
  });
  readonly creditOfficers = computed(() =>
    this.branchId() && this.creditOfficersResource.hasValue() ? [...(this.creditOfficersResource.value() ?? [])].sort((a, b) => a.name.localeCompare(b.name)) : [],
  );
  readonly creditOfficersLoading = computed(() => this.creditOfficersResource.isLoading());

  /** Groups of the chosen Credit Officer (`GET credit-officer-wise-groups`; a CO is required). */
  private readonly groupsResource = httpResource<GroupOption[]>(() => {
    const coId = this.creditOfficerId();
    if (!coId || !GROUP_KINDS.includes(this.kind())) return undefined;
    return { url: `${ApiPaths.TRACKING}/credit-officer-wise-groups`, params: { coId } };
  });
  readonly groups = computed(() =>
    this.creditOfficerId() && this.groupsResource.hasValue() ? [...(this.groupsResource.value() ?? [])].sort((a, b) => a.name.localeCompare(b.name)) : [],
  );
  readonly groupsLoading = computed(() => this.groupsResource.isLoading());

  /** A new branch clears the Credit Officer and group chosen under the old one. */
  setBranch(branchId: string | null) {
    this.branchId.set(branchId);
    this.creditOfficerId.set(null);
    this.groupId.set(null);
    this.pageIndex.set(0);
  }

  /** A new Credit Officer clears the group chosen under the old one. */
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
