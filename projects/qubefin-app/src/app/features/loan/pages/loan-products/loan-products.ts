import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { form, FormField } from '@angular/forms/signals';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { PageEvent } from '@angular/material/paginator';
import { MatSelectModule } from '@angular/material/select';
import { Sort } from '@angular/material/sort';
import { MatTooltipModule } from '@angular/material/tooltip';
import { LucideDynamicIcon } from '@lucide/angular';
import { LoanCategoryModal } from '../../components/loan-products-component/loan-category-modal/loan-category-modal';
import { LoanProductsList } from '../../components/loan-products-component/loan-products-list/loan-products-list';
import { ILoanProduct } from '../../models/loan-products';
import { LoanProductStore } from '../../stores/loan-product-store';
import { LoanProductsView } from '../../components/loan-products-component/loan-products-view/loan-products-view';

export interface ILoanProductSearchModel {
  searchText: string;
  loanTypeId: string;
}

@Component({
  selector: 'qfin-loan-products',
  imports: [
    CommonModule,
    FormsModule,
    FormField,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatTooltipModule,
    LucideDynamicIcon,
    LoanProductsList,
    LoanProductsView,
  ],
  templateUrl: './loan-products.html',
})
export class LoanProducts {
  readonly isViewMode = signal<boolean>(true);
  readonly selectedProduct = signal<ILoanProduct | null>(null);
  private readonly dialog = inject(MatDialog);
  readonly loanProductStore = inject(LoanProductStore);

  readonly showFilterArea = signal<boolean>(false);

  readonly loanTypes = this.loanProductStore.loanTypes;
  readonly loanProducts = this.loanProductStore.loanProducts;

  readonly searchModel = signal<ILoanProductSearchModel>({
    searchText: '',
    loanTypeId: '',
  });

  readonly searchForm = form(this.searchModel);

  protected toggleFilterArea() {
    this.showFilterArea.update((v) => !v);
  }

  protected applyFilters() {
    this.loanProductStore.setSearchQuery(this.searchForm.searchText().value());
    this.loanProductStore.setLoanTypeId(this.searchForm.loanTypeId().value());
  }

  protected resetFilters() {
    this.searchModel.set({
      searchText: '',
      loanTypeId: '',
    });
    this.applyFilters();
  }

  protected pageChanged(event: PageEvent) {
    this.loanProductStore.setPage(event.pageIndex);
    this.loanProductStore.setPageSize(event.pageSize);
  }

  protected onSortChanged(sort: Sort) {
    if (!sort.direction) {
      return;
    }
    this.loanProductStore.setSort(sort.active, sort.direction as 'asc' | 'desc');
  }

  protected openCategoryModal(): void {
    const dialogRef = this.dialog.open(LoanCategoryModal, {
      width: '500px',
      maxWidth: '105vw',
      disableClose: true,
      panelClass: 'glass-modal',
    });

    dialogRef.afterClosed().subscribe((updated) => {
      if (updated) {
        this.loanProductStore.refreshLoanTypes();
      }
    });
  }
  protected onView(item: ILoanProduct) {
    this.selectedProduct.set(item);
    this.isViewMode.set(true);
  }

  protected closePanel() {
    this.selectedProduct.set(null);
    this.isViewMode.set(true);
  }
  protected onSearch(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.searchModel.update((m) => ({ ...m, searchText: input.value }));
    this.loanProductStore.setSearchQuery(input.value);
  }
}
