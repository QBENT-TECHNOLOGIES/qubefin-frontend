import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { form, FormField } from '@angular/forms/signals';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { PageEvent } from '@angular/material/paginator';
import { MatSelectModule } from '@angular/material/select';
import { Sort } from '@angular/material/sort';
import { MatTooltipModule } from '@angular/material/tooltip';
import { LucideDynamicIcon } from '@lucide/angular';
import { EMPTY_UUID } from 'qubefin-core';
import { LedgerDetail } from '../../components/ledger-detail/ledger-detail';
import { LedgerList } from '../../components/ledger-list/ledger-list';
import { LedgerView } from '../../components/ledger-view/ledger-view';
import { IAccountLedger } from '../../models/ledger';
import { LedgerStore } from '../../stores/ledger-store';

export interface ILedgerSearchModel {
  searchText: string;
  accGroupId: string;
}

@Component({
  selector: 'qfin-account-ledger-component',
  imports: [
    CommonModule,
    FormsModule,
    FormField,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatTooltipModule,
    LucideDynamicIcon,
    LedgerList,
    LedgerView,
    LedgerDetail,
  ],
  templateUrl: './account-ledger-component.html',
})
export class AccountLedgerComponent {
  public readonly EMPTY_UUID = EMPTY_UUID;

  readonly isViewMode = signal<boolean>(true);
  readonly selectedLedgerId = signal<string>(EMPTY_UUID);
  readonly showFilterArea = signal<boolean>(false);

  readonly ledgerStore = inject(LedgerStore);

  readonly accountGroups = this.ledgerStore.accountGroups;
  readonly ledgers = this.ledgerStore.ledgers;

  readonly searchModel = signal<ILedgerSearchModel>({
    searchText: '',
    accGroupId: '',
  });

  readonly searchForm = form(this.searchModel);

  protected toggleFilterArea() {
    this.showFilterArea.update((v) => !v);
  }

  protected applyFilters() {
    this.ledgerStore.setSearchQuery(this.searchForm.searchText().value());
    this.ledgerStore.setAccGroupId(this.searchForm.accGroupId().value() || null);
  }

  protected resetFilters() {
    this.searchModel.set({
      searchText: '',
      accGroupId: '',
    });
    this.applyFilters();
  }

  protected pageChanged(event: PageEvent) {
    if (event.pageSize !== this.ledgerStore.pageSize()) {
      this.ledgerStore.setPageSize(event.pageSize);
    } else {
      this.ledgerStore.setPage(event.pageIndex);
    }
  }

  protected onSortChanged(sort: Sort) {
    if (!sort.direction) {
      this.ledgerStore.setSort('codeSequence', 'asc');
      return;
    }
    this.ledgerStore.setSort(sort.active, sort.direction as 'asc' | 'desc');
  }

  protected onAdd() {
    this.isViewMode.set(false);
    this.selectedLedgerId.set(EMPTY_UUID);
  }

  protected onView(item: IAccountLedger) {
    this.selectedLedgerId.set(item.id);
    this.isViewMode.set(true);
  }

  protected onEdit() {
    this.isViewMode.set(false);
  }

  protected closePanel() {
    this.selectedLedgerId.set(EMPTY_UUID);
    this.isViewMode.set(true);
  }

  protected handleSave() {
    this.closePanel();
  }

  protected onSearch(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.searchModel.update((m) => ({ ...m, searchText: input.value }));
    this.ledgerStore.setSearchQuery(input.value);
  }
}
