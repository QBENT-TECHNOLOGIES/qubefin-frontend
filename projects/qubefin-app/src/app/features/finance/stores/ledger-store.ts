import { httpResource } from '@angular/common/http';
import { computed, Injectable, signal } from '@angular/core';
import { IAccountGroupOption, IAccountLedger } from '../models/ledger';

@Injectable({
  providedIn: 'root',
})
export class LedgerStore {
  private readonly basePath = 'finance-api/account-ledgers';
  private readonly accountGroupsPath = 'finance-api/account-groups';

  readonly accGroupId = signal<string | null>(null);
  readonly searchQuery = signal<string | null>(null);
  readonly pageIndex = signal<number>(0);
  readonly pageSize = signal<number>(10);
  readonly sortOn = signal<string>('codeSequence');
  readonly sortDirection = signal<'asc' | 'desc'>('asc');

  readonly accountGroupsResource = httpResource<IAccountGroupOption[]>(
    () => this.accountGroupsPath,
  );
  readonly accountGroups = computed(() =>
    this.accountGroupsResource.hasValue() ? (this.accountGroupsResource.value() ?? []) : [],
  );

  readonly ledgersResource = httpResource<{
    results: IAccountLedger[];
    totalRecords: number;
  }>(() => ({
    url: `${this.basePath}/search`,
    method: 'POST',
    body: {
      accGroupId: this.accGroupId(),
      searchText: this.searchQuery(),
      sortOn: this.sortOn(),
      sortDirection: this.sortDirection(),
      pageIndex: this.pageIndex(),
      pageSize: this.pageSize(),
    },
  }));

  readonly ledgers = computed(() =>
    this.ledgersResource.hasValue() ? (this.ledgersResource.value()?.results ?? []) : [],
  );
  readonly totalRecords = computed(() =>
    this.ledgersResource.hasValue() ? (this.ledgersResource.value()?.totalRecords ?? 0) : 0,
  );
  readonly loading = computed(() => this.ledgersResource.isLoading());
  readonly error = computed(() => this.ledgersResource.error());

  setAccGroupId(id: string | null) {
    const trimmed = id?.trim();
    this.accGroupId.set(trimmed ? trimmed : null);
    this.pageIndex.set(0);
  }

  setSearchQuery(query: string | null) {
    const trimmed = query?.trim();
    this.searchQuery.set(trimmed ? trimmed : null);
    this.pageIndex.set(0);
  }

  setPage(index: number) {
    this.pageIndex.set(index);
  }

  setPageSize(size: number) {
    this.pageSize.set(size);
    this.pageIndex.set(0);
  }

  setSort(sort: string, direction: 'asc' | 'desc') {
    this.sortOn.set(sort);
    this.sortDirection.set(direction);
    this.pageIndex.set(0);
  }

  refreshList() {
    this.ledgersResource.reload();
  }

  refreshAccountGroups() {
    this.accountGroupsResource.reload();
  }
}
