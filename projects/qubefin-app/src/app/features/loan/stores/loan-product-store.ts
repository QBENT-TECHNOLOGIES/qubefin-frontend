import { httpResource } from '@angular/common/http';
import { computed, Injectable, signal } from '@angular/core';
import { ApiPaths } from 'qubefin-core';
import { ILoanProduct, ILoanType } from '../models/loan-products';

@Injectable({
  providedIn: 'root',
})
export class LoanProductStore {
  private readonly basePath = `loan-api/loan-products`;
  private readonly loanTypesPath = `loan-api/loan-types`;

  readonly loanTypeId = signal<string | null>(null);
  readonly searchQuery = signal<string | null>(null);
  readonly pageIndex = signal(0);
  readonly pageSize = signal(10);
  readonly sortOn = signal('name');
  readonly sortDirection = signal<'asc' | 'desc'>('asc');

  // Category dropdown (Loan Types)
  readonly loanTypesResource = httpResource<ILoanType[]>(() => this.loanTypesPath);
  readonly loanTypes = computed(() =>
    this.loanTypesResource.hasValue() ? this.loanTypesResource.value() : [],
  );
  readonly loanTypesLoading = computed(() => this.loanTypesResource.isLoading());

  // Loan Products paginated search
  readonly loanProductsResource = httpResource<{
    results: ILoanProduct[];
    totalRecords: number;
  }>(() => ({
    url: `${this.basePath}/search`,
    method: 'POST',
    body: {
      loanTypeId: this.loanTypeId(),
      searchText: this.searchQuery(),
      sortOn: this.sortOn(),
      sortDirection: this.sortDirection(),
      pageIndex: this.pageIndex(),
      pageSize: this.pageSize(),
    },
  }));

  readonly loanProducts = computed(() =>
    this.loanProductsResource.hasValue() ? this.loanProductsResource.value()?.results : [],
  );
  readonly totalRecords = computed(() =>
    this.loanProductsResource.hasValue() ? this.loanProductsResource.value()?.totalRecords : 0,
  );
  readonly loading = computed(() => this.loanProductsResource.isLoading());
  readonly error = computed(() => this.loanProductsResource.error());

  setLoanTypeId(id: string | null) {
    const trimmed = id?.trim();
    this.loanTypeId.set(trimmed ? trimmed : null);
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

  setPageSize(items: number) {
    this.pageSize.set(items);
    this.pageIndex.set(0);
  }

  setSort(sort: string, direction: 'asc' | 'desc') {
    this.sortOn.set(sort);
    this.sortDirection.set(direction);
    this.pageIndex.set(0);
  }

  refreshList() {
    this.loanProductsResource.reload();
  }

  refreshLoanTypes() {
    this.loanTypesResource.reload();
  }
}
