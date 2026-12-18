import { httpResource } from '@angular/common/http';
import { computed, Injectable, signal } from '@angular/core';
import { AccountGroup, AccountHead, PagedResponse } from '../models/account-head';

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

  readonly headSearch = signal<string>('');
  readonly filteredHeads = computed(() => {
    const q = this.headSearch().trim().toLowerCase();
    const list = this.heads();
    return q ? list.filter((h) => h.name.toLowerCase().includes(q)) : list;
  });

  // --- Selected Head (kichu select na thakle prothom head) ---
  private readonly selectedHeadIdSignal = signal<string | null>(null);
  readonly selectedHead = computed<AccountHead | null>(() => {
    const id = this.selectedHeadIdSignal();
    const list = this.heads();
    return list.find((h) => h.id === id) ?? list[0] ?? null;
  });
  // string id, tai head reload hole o group abar fetch hoy na
  readonly selectedHeadId = computed(() => this.selectedHead()?.id ?? null);
  readonly selectedHeadIndex = computed(() => {
    const id = this.selectedHeadId();
    return id ? this.heads().findIndex((h) => h.id === id) : -1;
  });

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
  readonly filteredGroups = computed(() => {
    const q = this.groupSearch().trim().toLowerCase();
    const list = this.groups();
    if (!q) return list;
    return list.filter((g) => g.name.toLowerCase().includes(q) || g.code.toLowerCase().includes(q));
  });

  selectHead(head: AccountHead) {
    if (this.selectedHeadId() === head.id) return;
    this.selectedHeadIdSignal.set(head.id);
    this.groupSearch.set('');
  }

  refreshHeads() {
    this.headsResource.reload();
  }

  // group add/edit/delete er por: group list + head er groupCount dutoi reload
  refreshGroups() {
    this.headsResource.reload();
    this.groupsResource.reload();
  }
}
