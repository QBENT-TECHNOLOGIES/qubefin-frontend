import { NgClass } from '@angular/common';
import { Component, computed, inject, output } from '@angular/core';
import { PageEvent } from '@angular/material/paginator';
import { Sort } from '@angular/material/sort';
import { MatTooltipModule } from '@angular/material/tooltip';
import { RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { MemberKycFilter } from '../../../models/business-sourcing';
import { BusinessSourcingStore } from '../../../stores/business-sourcing-store';
import { initials, toneOf } from '../../../utils/business-sourcing-utils';
import { SourcingMemberList } from '../sourcing-member-list/sourcing-member-list';

// The open group: summary (counts, KYC ring), tabs All / KYC Verified / Pending, search and the member table.
@Component({
  selector: 'qfin-sourcing-members-view',
  imports: [NgClass, RouterLink, MatTooltipModule, LucideDynamicIcon, SourcingMemberList],
  templateUrl: './sourcing-members-view.html',
})
export class SourcingMembersView {
  readonly store = inject(BusinessSourcingStore);
  readonly closePanel = output<void>();

  readonly group = computed(() => this.store.group());
  readonly groupRow = computed(() => this.store.groupRows().find((g) => g.id === this.store.selectedGroupId()));
  readonly tone = computed(() => toneOf(this.group()?.code || this.groupRow()?.code || this.group()?.name));
  readonly name = computed(() => this.group()?.name ?? this.groupRow()?.name ?? '');
  readonly code = computed(() => this.group()?.code ?? this.groupRow()?.code ?? '');
  readonly branchName = computed(() => this.group()?.branchName || this.groupRow()?.branchName || '');
  readonly creditOfficer = computed(() => {
    const name = this.groupRow()?.creditOfficerName || this.group()?.creditOfficerName || '';
    const code = this.groupRow()?.creditOfficerCode || '';
    return name ? (code ? `${name} (${code})` : name) : '';
  });
  readonly location = computed(() => this.group()?.areaName || this.groupRow()?.areaName || this.group()?.address || '');

  // KYC ring (pathLength 100 in the template, so the dash length is the percent).
  readonly percent = computed(() => {
    const total = this.store.members().length;
    return total ? Math.round((this.store.verifiedCount() / total) * 100) : 0;
  });

  readonly tabs: { key: MemberKycFilter; label: string; icon: string }[] = [
    { key: 'All', label: 'All', icon: 'users' },
    { key: 'Verified', label: 'KYC Verified', icon: 'shield-check' },
    { key: 'Pending', label: 'Pending', icon: 'clock' },
  ];

  protected initials = initials;

  protected countOf(filter: MemberKycFilter) {
    if (filter === 'Verified') return this.store.verifiedCount();
    if (filter === 'Pending') return this.store.pendingCount();
    return this.store.members().length;
  }

  protected pageChanged(event: PageEvent) {
    this.store.setMemberPage(event.pageIndex, event.pageSize);
  }

  protected onSortChanged(sort: Sort) {
    if (!sort.direction) return;
    this.store.setMemberSort(sort.active, sort.direction as 'asc' | 'desc');
  }
}
