import { CommonModule } from '@angular/common';
import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { PageEvent } from '@angular/material/paginator';
import { MatSelectModule } from '@angular/material/select';
import { Sort } from '@angular/material/sort';
import { MatTooltipModule } from '@angular/material/tooltip';
import { LucideDynamicIcon } from '@lucide/angular';
import { EMPTY_UUID } from 'qubefin-core';
import { KycWorkspace } from '../../components/business-sourcing/kyc-workspace/kyc-workspace';
import { SourcingIndividualView } from '../../components/business-sourcing/sourcing-individual-view/sourcing-individual-view';
import { SourcingLanding } from '../../components/business-sourcing/sourcing-landing/sourcing-landing';
import { SourcingGroupList } from '../../components/business-sourcing/sourcing-group-list/sourcing-group-list';
import { SourcingMembersView } from '../../components/business-sourcing/sourcing-members-view/sourcing-members-view';
import { GroupKycFilter } from '../../models/business-sourcing';
import { BusinessSourcingStore } from '../../stores/business-sourcing-store';

// Business Sourcing (Loans): one route. It opens on the home (Groups or Individual). Groups: the groups table is full width; opening a group shrinks it to the
// side panel and shows the group's members; opening a member shows the KYC workspace across the page.
// What is open lives in BusinessSourcingStore (selectedGroupId / selectedMemberId / kycStep), not in the URL.
@Component({
  selector: 'qfin-business-sourcing',
  imports: [
    CommonModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatTooltipModule,
    LucideDynamicIcon,
    SourcingGroupList,
    SourcingLanding,
    SourcingIndividualView,
    SourcingMembersView,
    KycWorkspace,
  ],
  templateUrl: './business-sourcing.html',
})
export class BusinessSourcingPage {
  readonly EMPTY_UUID = EMPTY_UUID;
  readonly store = inject(BusinessSourcingStore);

  readonly showFilterArea = signal<boolean>(false);
  readonly searchText = signal(this.store.groupSearch());

  readonly hasGroup = computed(() => this.store.selectedGroupId() !== EMPTY_UUID);
  readonly hasMember = computed(() => this.store.selectedMemberId() !== EMPTY_UUID);
  readonly mode = this.store.mode;

  readonly kycFilters: { value: GroupKycFilter; label: string }[] = [
    { value: 'All', label: 'All groups' },
    { value: 'HasPending', label: 'Has pending KYC' },
    { value: 'AllVerified', label: 'All verified' },
  ];

  readonly kpis = computed(() => {
    const loading = this.store.summariesLoaded() < this.store.totalGroups();
    return [
      { label: 'Groups', value: this.store.totalGroups(), icon: 'users-round', tone: 'from-violet-500 to-indigo-600', loading: false },
      { label: 'Members', value: this.store.totalMembers(), icon: 'users', tone: 'from-sky-500 to-blue-600', loading },
      { label: 'KYC verified', value: this.store.totalVerified(), icon: 'shield-check', tone: 'from-green-500 to-emerald-600', loading },
      { label: 'KYC pending', value: this.store.totalPending(), icon: 'clock', tone: 'from-amber-400 to-orange-500', loading },
    ];
  });

  private searchTimer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    // Always open on the home (Groups / Individual).
    this.store.openMode('home');
    inject(DestroyRef).onDestroy(() => clearTimeout(this.searchTimer));
  }

  protected toggleFilterArea() {
    this.showFilterArea.update((v) => !v);
  }

  protected onSearch(text: string) {
    this.searchText.set(text);
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => this.store.setGroupSearch(text.trim()), 250);
  }

  protected resetFilters() {
    clearTimeout(this.searchTimer);
    this.searchText.set('');
    this.store.setGroupSearch('');
    this.store.setGroupKycFilter('All');
  }

  protected pageChanged(event: PageEvent) {
    this.store.setGroupPage(event.pageIndex, event.pageSize);
  }

  protected onSortChanged(sort: Sort) {
    if (!sort.direction) return;
    this.store.setGroupSort(sort.active, sort.direction as 'asc' | 'desc');
  }
}
