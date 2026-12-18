import { CommonModule } from '@angular/common';
import { Component, computed, input, output } from '@angular/core';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatSortModule, Sort } from '@angular/material/sort';
import { MatTableModule } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';
import { LucideDynamicIcon } from '@lucide/angular';
import { ISourcingGroupRow } from '../../../stores/business-sourcing-store';
import { initials, toneOf } from '../../../utils/business-sourcing-utils';

// Business Sourcing groups with their KYC progress (same table pattern as Employee Records).
// Collapsed, it is the side panel next to the open group.
@Component({
  selector: 'qfin-sourcing-group-list',
  imports: [CommonModule, MatTableModule, MatPaginatorModule, MatSortModule, MatTooltipModule, LucideDynamicIcon],
  templateUrl: './sourcing-group-list.html',
})
export class SourcingGroupList {
  readonly data = input<ISourcingGroupRow[]>([]);
  readonly totalRecords = input(0);
  readonly pageIndex = input(0);
  readonly pageSize = input(10);
  readonly sortOn = input('name');
  readonly sortDirection = input<'asc' | 'desc'>('asc');
  readonly selectedId = input('');
  readonly isCollapsed = input(false);

  pageChanged = output<PageEvent>();
  onOpen = output<string>();
  sortChanged = output<Sort>();

  readonly columns = computed(() =>
    this.isCollapsed() ? ['groupCompact', 'action'] : ['sl', 'group', 'code', 'branch', 'creditOfficer', 'members', 'progress', 'pending', 'action'],
  );

  protected initials = initials;
  protected toneOf(row: ISourcingGroupRow) {
    return toneOf(row.code || row.name);
  }

  protected percent(row: ISourcingGroupRow) {
    const s = row.summary;
    return s?.members ? Math.round((s.verified / s.members) * 100) : 0;
  }
}
