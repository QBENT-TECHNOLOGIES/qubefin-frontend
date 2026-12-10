import { CommonModule } from '@angular/common';
import { Component, computed, input, output } from '@angular/core';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatSortModule, Sort } from '@angular/material/sort';
import { MatTableModule } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';
import { LucideDynamicIcon } from '@lucide/angular';
import { ILoanProduct } from '../../../models/loan-products';
import { StatusBadgeComponentComponent } from 'qubefin-core';
@Component({
  selector: 'qfin-loan-products-list',
  imports: [
    CommonModule,
    MatTableModule,
    MatPaginatorModule,
    MatSortModule,
    MatTooltipModule,
    LucideDynamicIcon,
    StatusBadgeComponentComponent,
  ],
  templateUrl: './loan-products-list.html',
})
export class LoanProductsList {
  readonly data = input<ILoanProduct[]>([]);
  readonly totalRecords = input<number>(0);
  readonly pageIndex = input<number>(0);
  readonly pageSize = input<number>(10);

  readonly pageChanged = output<PageEvent>();
  readonly sortChanged = output<Sort>();
  readonly onViewDetail = output<ILoanProduct>();
  readonly isCollapsed = input<boolean>(false);

  readonly displayedColumns = computed<string[]>(() =>
    this.isCollapsed()
      ? ['name', 'loanTypeName', 'action']
      : [
          'sl',
          'name',
          'productCode',
          'loanTypeName',
          'interest',
          'amount',
          'tenure',
          'isActive',
          'action',
        ],
  );

  protected formatCompactAmount(value: number | null | undefined): string {
    if (value === null || value === undefined) return '-';
    if (value >= 10_000_000) {
      return `${+(value / 10_000_000).toFixed(2)}Cr`;
    }
    if (value >= 100_000) {
      return `${+(value / 100_000).toFixed(2)}L`;
    }
    if (value >= 1_000) {
      return `${+(value / 1_000).toFixed(2)}K`;
    }
    return `${value}`;
  }

  protected formatAmountRange(min?: number | null, max?: number | null): string {
    if (min == null && max == null) return '-';
    return `${this.formatCompactAmount(min)} – ${this.formatCompactAmount(max)}`;
  }

  protected formatTenureRange(
    min?: number | null,
    max?: number | null,
    unit?: string | null,
  ): string {
    if (min == null && max == null) return '-';
    const u = unit || 'M';
    if (min === max) return `${min} ${u}`;
    return `${min ?? '-'}–${max ?? '-'} ${u}`;
  }

  protected formatInterest(rate?: number | null, method?: string | null): string {
    if (rate == null) return '-';
    return method ? `${rate}% ${method}` : `${rate}%`;
  }

  protected onPageChange(event: PageEvent) {
    this.pageChanged.emit(event);
  }

  protected onSortChange(sort: Sort) {
    this.sortChanged.emit(sort);
  }

  protected handleAction(row: ILoanProduct) {
    this.onViewDetail.emit(row);
  }
}
