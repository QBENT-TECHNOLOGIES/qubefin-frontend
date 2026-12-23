import { httpResource } from '@angular/common/http';
import { computed, Injectable, signal } from '@angular/core';
import { AccountGroup, AccountHead, AccountTypeFilter, PagedResponse } from '../models/account-head';

@Injectable({
  providedIn: 'root',
})
export class AccountHeadStore {
  private readonly headPath = 'finance-api/account-heads';
  private readonly groupPath = 'finance-api/account-groups';

  // --- Left Panel: Account Heads (sob ekshathe load, search client-side) ---
  readonly headsResource = httpResource<AccountHead[]>(() => this.headPath);
  readonly heads = computed(() =>
    this.headsResource.hasValue() ? (this.headsResource.value() ?? []) : [],
  );
  readonly headsLoading = computed(
    () => this.headsResource.isLoading() && this.heads().length === 0,
  );

  readonly summary = computed(() => {
    const heads = this.heads();
    return {
      totalHeads: heads.length,
      totalGroups: heads.reduce((total, head) => total + head.groupCount, 0),
      systemHeads: heads.filter((head) => head.isSystemDefined).length,
    };
  });

  readonly showHeadTypeFilter = computed(() => this.hasBothTypes(this.heads()));

  readonly headSearch = signal<string>('');
  readonly headType = signal<AccountTypeFilter>('all');
  readonly filteredHeads = computed(() => {
    const q = this.headSearch().trim().toLowerCase();
    const type = this.showHeadTypeFilter() ? this.headType() : 'all';
    return this.heads().filter(
      (h) => this.matchesType(h.isSystemDefined, type) && h.name.toLowerCase().includes(q),
    );
  });

  // --- Selected Head (kichu select na thakle prothom head) ---
  private readonly selectedHeadIdSignal = signal<string | null>(null);
  readonly selectedHead = computed<AccountHead | null>(() => {
    const id = this.selectedHeadIdSignal();
    const list = this.filteredHeads();
    return list.find((h) => h.id === id) ?? list[0] ?? null;
  });
  // string id, tai head reload hole o group abar fetch hoy na
  readonly selectedHeadId = computed(() => this.selectedHead()?.id ?? null);

  // --- Right Panel: Account Groups (selected head er sob group, search client-side) ---
  readonly groupsResource = httpResource<PagedResponse<AccountGroup>>(() => {
    const accHeadId = this.selectedHeadId();
    if (!accHeadId) return undefined;
    return {
      url: `${this.groupPath}/search`,
      method: 'POST',
      body: { accHeadId, searchText: null, pageIndex: 0, pageSize: 0 },
    };
  });

  readonly groups = computed(() =>
    this.groupsResource.hasValue() ? (this.groupsResource.value()?.results ?? []) : [],
  );
  readonly groupsLoading = computed(
    () => this.groupsResource.isLoading() && this.groups().length === 0,
  );

  readonly groupSearch = signal<string>('');
  readonly showGroupTypeFilter = computed(() => this.hasBothTypes(this.groups()));
  readonly hasSystemGroups = computed(() => this.groups().some((g) => g.isSystemDefined));

  readonly groupType = signal<AccountTypeFilter>('all');
  readonly filteredGroups = computed(() => {
    const q = this.groupSearch().trim().toLowerCase();
    const type = this.showGroupTypeFilter() ? this.groupType() : 'all';
    return this.groups().filter(
      (g) =>
        this.matchesType(g.isSystemDefined, type) &&
        (g.name.toLowerCase().includes(q) || g.code.toLowerCase().includes(q)),
    );
  });

  selectHead(head: AccountHead) {
    if (this.selectedHeadId() === head.id) return;
    this.selectedHeadIdSignal.set(head.id);
    this.groupSearch.set('');
    this.groupType.set('all');
  }

  setHeadType(type: AccountTypeFilter) {
    this.headType.set(type);
  }

  setGroupType(type: AccountTypeFilter) {
    this.groupType.set(type);
  }

  refreshHeads() {
    this.headsResource.reload();
  }

  // group add/edit/delete er por: group list + head er groupCount dutoi reload
  refreshGroups() {
    this.headsResource.reload();
    this.groupsResource.reload();
  }

  private hasBothTypes(items: { isSystemDefined: boolean }[]): boolean {
    return items.some((i) => i.isSystemDefined) && items.some((i) => !i.isSystemDefined);
  }

  private matchesType(isSystemDefined: boolean, type: AccountTypeFilter): boolean {
    return type === 'all' || isSystemDefined === (type === 'system');
  }
}
