import { Component, DestroyRef, inject, signal } from '@angular/core';
import { PageEvent } from '@angular/material/paginator';
import { LucideDynamicIcon } from '@lucide/angular';
import { BusinessSourcingStore } from '../../../stores/business-sourcing-store';
import { SourcingMemberList } from '../sourcing-member-list/sourcing-member-list';

// Individual sourcing: the members the user can see, searched and paged on the server. Opening one starts the member's KYC.
@Component({
  selector: 'qfin-sourcing-individual-view',
  imports: [LucideDynamicIcon, SourcingMemberList],
  templateUrl: './sourcing-individual-view.html',
})
export class SourcingIndividualView {
  readonly store = inject(BusinessSourcingStore);
  readonly searchText = signal(this.store.individualSearch());
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
  }

  protected onSearch(text: string) {
    this.searchText.set(text);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.store.setIndividualSearch(text.trim()), 250);
  }

  protected pageChanged(event: PageEvent) {
    this.store.setIndividualPage(event.pageIndex, event.pageSize);
  }
}
