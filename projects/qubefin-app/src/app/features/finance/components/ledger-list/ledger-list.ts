import { CommonModule } from '@angular/common';
import { Component, computed, input, output } from '@angular/core';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatSortModule, Sort } from '@angular/material/sort';
import { MatTableModule } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';
import { LucideDynamicIcon } from '@lucide/angular';
import { IAccountLedger } from '../../models/ledger';

@Component({
  selector: 'qfin-ledger-list',
  imports: [
    CommonModule,
    MatTableModule,
    MatPaginatorModule,
    MatSortModule,
    MatTooltipModule,
    LucideDynamicIcon,
  ],
  templateUrl: './ledger-list.html',
})
export class LedgerList {
  readonly data = input<IAccountLedger[]>([]);
  readonly totalRecords = input<number>(0);
  readonly pageIndex = input<number>(0);
  readonly pageSize = input<number>(10);
  readonly isCollapsed = input<boolean>(false);

  readonly pageChanged = output<PageEvent>();
  readonly sortChanged = output<Sort>();
  readonly onViewDetail = output<IAccountLedger>();

  readonly displayedColumns = computed<string[]>(() =>
    this.isCollapsed()
      ? ['description', 'accGroupName', 'action']
      : ['sl', 'description', 'code', 'alias', 'accGroupName', 'openingBalance', 'action'],
  );

  protected onPageChange(event: PageEvent) {
    this.pageChanged.emit(event);
  }

  protected onSortChange(sort: Sort) {
    this.sortChanged.emit(sort);
  }

  protected handleAction(row: IAccountLedger) {
    this.onViewDetail.emit(row);
  }
}
