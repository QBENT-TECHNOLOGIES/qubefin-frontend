import { httpResource } from '@angular/common/http';
import { computed, effect, Injectable, signal, untracked } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { debounceTime, distinctUntilChanged, skip } from 'rxjs';
import {
  LoanPurpose,
  LoanPurposeSummary,
  LoanSubPurpose,
  PagedResponse,
  PurposeStatusFilter,
} from '../models/loan-purpose';

interface ScrollPaging {
  skip: number;
  take: number;
}

@Injectable({
  providedIn: 'root',
})
export class LoanPurposeStore {
  private readonly purposeBasePath = 'loan-api/loan-purposes';
  private readonly subPurposeBasePath = 'loan-api/loan-sub-purposes';

  private readonly initialTake = 10;
  private readonly scrollTake = 5;
  private readonly maxTake = 100;

  readonly summaryResource = httpResource<LoanPurposeSummary>(
    () => `${this.purposeBasePath}/summary`,
  );
  readonly summary = computed<LoanPurposeSummary>(() =>
    this.summaryResource.hasValue()
      ? this.summaryResource.value()
      : { totalPurposes: 0, totalSubPurposes: 0, inactiveCount: 0 },
  );

  readonly dropdownPurposesResource = httpResource<LoanPurpose[]>(
    () => `${this.purposeBasePath}/dropdown`,
  );
  readonly dropdownPurposes = computed(() =>
    this.dropdownPurposesResource.hasValue() ? (this.dropdownPurposesResource.value() ?? []) : [],
  );

  readonly purposeSearchInput = signal<string>('');
  readonly purposeSearch = signal<string | null>(null);
  readonly purposeStatus = signal<PurposeStatusFilter>('all');
  readonly purposePaging = signal<ScrollPaging>({ skip: 0, take: this.initialTake });

  readonly purposesResource = httpResource<PagedResponse<LoanPurpose>>(() => {
    const paging = this.purposePaging();
    return {
      url: `${this.purposeBasePath}/search`,
      method: 'POST',
      body: {
        searchText: this.purposeSearch(),
        isActive: this.mapStatus(this.purposeStatus()),
        skip: paging.skip,
        take: paging.take,
      },
    };
  });

  readonly purposes = signal<LoanPurpose[]>([]);
  readonly purposeTotalRecords = signal<number>(0);
  readonly purposeLoading = computed(
    () => this.purposePaging().skip === 0 && this.purposesResource.isLoading(),
  );
  readonly purposeLoadingMore = computed(
    () => this.purposePaging().skip > 0 && this.purposesResource.isLoading(),
  );
  readonly purposeHasMore = computed(() => this.purposes().length < this.purposeTotalRecords());

  readonly selectedPurpose = signal<LoanPurpose | null>(null);
  readonly selectedPurposeId = computed(() => this.selectedPurpose()?.id ?? null);

  readonly subPurposeSearchInput = signal<string>('');
  readonly subPurposeSearch = signal<string | null>(null);
  readonly subPurposeStatus = signal<PurposeStatusFilter>('all');
  readonly subPurposePaging = signal<ScrollPaging>({ skip: 0, take: this.initialTake });

  readonly subPurposesResource = httpResource<PagedResponse<LoanSubPurpose>>(() => {
    const purposeId = this.selectedPurposeId();
    if (!purposeId) return undefined;

    const paging = this.subPurposePaging();
    return {
      url: `${this.subPurposeBasePath}/search`,
      method: 'POST',
      body: {
        purposeId,
        searchText: this.subPurposeSearch(),
        isActive: this.mapStatus(this.subPurposeStatus()),
        skip: paging.skip,
        take: paging.take,
      },
    };
  });

  readonly subPurposes = signal<LoanSubPurpose[]>([]);
  readonly subPurposeTotalRecords = signal<number>(0);
  readonly subPurposeLoading = computed(
    () => this.subPurposePaging().skip === 0 && this.subPurposesResource.isLoading(),
  );
  readonly subPurposeLoadingMore = computed(
    () => this.subPurposePaging().skip > 0 && this.subPurposesResource.isLoading(),
  );
  readonly subPurposeHasMore = computed(
    () => this.subPurposes().length < this.subPurposeTotalRecords(),
  );

  constructor() {
    toObservable(this.purposeSearchInput)
      .pipe(skip(1), debounceTime(300), distinctUntilChanged(), takeUntilDestroyed())
      .subscribe((query) => {
        const trimmed = query.trim();
        const nextSearch = trimmed ? trimmed : null;
        if (this.purposeSearch() !== nextSearch) {
          this.purposeSearch.set(nextSearch);
          this.purposePaging.set({ skip: 0, take: this.initialTake });
        }
      });

    toObservable(this.subPurposeSearchInput)
      .pipe(skip(1), debounceTime(300), distinctUntilChanged(), takeUntilDestroyed())
      .subscribe((query) => {
        const trimmed = query.trim();
        const nextSearch = trimmed ? trimmed : null;
        if (this.subPurposeSearch() !== nextSearch) {
          this.subPurposeSearch.set(nextSearch);
          this.subPurposePaging.set({ skip: 0, take: this.initialTake });
        }
      });

    effect(() => {
      if (!this.purposesResource.hasValue()) return;

      const resp = this.purposesResource.value();
      const incoming = resp?.results ?? [];
      const total = resp?.totalRecords ?? 0;

      untracked(() => {
        this.purposeTotalRecords.set(total);
        if (this.purposePaging().skip === 0) {
          this.purposes.set(incoming);
          this.syncSelectedPurpose(incoming);
        } else {
          this.purposes.update((current) => this.appendUnique(current, incoming));
        }
      });
    });

    effect(() => {
      if (!this.subPurposesResource.hasValue()) return;

      const resp = this.subPurposesResource.value();
      const incoming = resp?.results ?? [];
      const total = resp?.totalRecords ?? 0;

      untracked(() => {
        this.subPurposeTotalRecords.set(total);
        if (this.subPurposePaging().skip === 0) {
          this.subPurposes.set(incoming);
        } else {
          this.subPurposes.update((current) => this.appendUnique(current, incoming));
        }
      });
    });
  }

  setPurposeSearch(query: string) {
    this.purposeSearchInput.set(query);
  }

  setPurposeStatus(status: PurposeStatusFilter) {
    if (this.purposeStatus() === status) return;
    this.purposeStatus.set(status);
    this.purposePaging.set({ skip: 0, take: this.initialTake });
  }

  loadMorePurposes() {
    const loadedCount = this.purposes().length;
    if (
      this.purposesResource.isLoading() ||
      !this.purposeHasMore() ||
      this.purposePaging().skip === loadedCount
    ) {
      return;
    }

    this.purposePaging.set({ skip: loadedCount, take: this.scrollTake });
  }

  selectPurpose(purpose: LoanPurpose) {
    if (this.selectedPurposeId() === purpose.id) return;
    this.selectedPurpose.set(purpose);
    this.resetSubPurposeState();
  }

  setSubPurposeSearch(query: string) {
    this.subPurposeSearchInput.set(query);
  }

  setSubPurposeStatus(status: PurposeStatusFilter) {
    if (this.subPurposeStatus() === status) return;
    this.subPurposeStatus.set(status);
    this.subPurposePaging.set({ skip: 0, take: this.initialTake });
  }

  loadMoreSubPurposes() {
    const loadedCount = this.subPurposes().length;
    if (
      this.subPurposesResource.isLoading() ||
      !this.subPurposeHasMore() ||
      this.subPurposePaging().skip === loadedCount
    ) {
      return;
    }

    this.subPurposePaging.set({ skip: loadedCount, take: this.scrollTake });
  }

  refreshAll() {
    this.summaryResource.reload();
    this.dropdownPurposesResource.reload();
    this.reloadPurposes();
  }

  showNewestPurpose() {
    this.purposeSearchInput.set('');
    this.purposeSearch.set(null);
    this.purposeStatus.set('all');
    this.selectedPurpose.set(null);
    this.summaryResource.reload();
    this.dropdownPurposesResource.reload();

    const { skip, take } = this.purposePaging();
    if (skip !== 0 || take !== this.initialTake) {
      this.purposePaging.set({ skip: 0, take: this.initialTake });
    } else {
      this.purposesResource.reload();
    }
  }

  refreshSubPurposes() {
    this.summaryResource.reload();
    this.dropdownPurposesResource.reload();
    this.reloadPurposes();
    this.reloadSubPurposes();
  }

  private reloadPurposes() {
    const { skip, take } = this.purposePaging();
    const keep = Math.min(Math.max(this.purposes().length, this.initialTake), this.maxTake);
    if (skip !== 0 || take !== keep) {
      this.purposePaging.set({ skip: 0, take: keep });
    } else {
      this.purposesResource.reload();
    }
  }

  private reloadSubPurposes() {
    if (!this.selectedPurposeId()) return;
    const { skip, take } = this.subPurposePaging();
    const keep = Math.min(Math.max(this.subPurposes().length, this.initialTake), this.maxTake);
    if (skip !== 0 || take !== keep) {
      this.subPurposePaging.set({ skip: 0, take: keep });
    } else {
      this.subPurposesResource.reload();
    }
  }

  private resetSubPurposeState() {
    this.subPurposes.set([]);
    this.subPurposeTotalRecords.set(0);
    this.subPurposeSearchInput.set('');
    this.subPurposeSearch.set(null);
    this.subPurposeStatus.set('all');
    this.subPurposePaging.set({ skip: 0, take: this.initialTake });
  }

  private syncSelectedPurpose(list: LoanPurpose[]) {
    const currentId = this.selectedPurposeId();
    if (list.length === 0) {
      this.selectedPurpose.set(null);
      this.subPurposes.set([]);
      this.subPurposeTotalRecords.set(0);
      return;
    }

    const matched = currentId ? list.find((p) => p.id === currentId) : null;
    if (matched) {
      this.selectedPurpose.set(matched);
    } else {
      this.selectedPurpose.set(list[0]);
      this.resetSubPurposeState();
    }
  }

  private mapStatus(status: PurposeStatusFilter): boolean | null {
    if (status === 'active') return true;
    if (status === 'inactive') return false;
    return null;
  }

  private appendUnique<T extends { id: string }>(current: T[], incoming: T[]): T[] {
    const existingIds = new Set(current.map((item) => item.id));
    const uniqueIncoming = incoming.filter((item) => !existingIds.has(item.id));
    return [...current, ...uniqueIncoming];
  }
}
