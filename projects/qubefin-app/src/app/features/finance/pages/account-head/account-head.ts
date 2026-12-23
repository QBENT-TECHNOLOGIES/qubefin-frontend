import { Component, computed, inject } from '@angular/core';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatTableModule } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';
import { LucideDynamicIcon } from '@lucide/angular';
import {
  AccountGroup,
  AccountHead as IAccountHead,
  AccountTypeFilter,
} from '../../models/account-head';
import { AccountHeadStore } from '../../stores/account-head-store';
import { SaveAccountGroupModal } from './save-account-group-modal/save-account-group-modal';
import { SaveAccountHeadModal } from './save-account-head-modal/save-account-head-modal';

@Component({
  selector: 'qfin-account-head',
  imports: [MatDialogModule, MatTableModule, MatTooltipModule, LucideDynamicIcon],
  templateUrl: './account-head.html',
})
export class AccountHead {
  readonly store = inject(AccountHeadStore);
  private readonly dialog = inject(MatDialog);

  readonly displayedColumns = computed(() =>
    this.store.hasSystemGroups()
      ? ['sl', 'code', 'name', 'type', 'actions']
      : ['sl', 'code', 'name', 'actions'],
  );

  readonly typeFilters: { value: AccountTypeFilter; label: string }[] = [
    { value: 'all', label: 'All' },
    { value: 'system', label: 'System' },
    { value: 'custom', label: 'Custom' },
  ];

  trackByGroup(_index: number, item: AccountGroup): string {
    return item.id;
  }

  onHeadSearchInput(event: Event) {
    this.store.headSearch.set((event.target as HTMLInputElement).value);
  }

  onGroupSearchInput(event: Event) {
    this.store.groupSearch.set((event.target as HTMLInputElement).value);
  }

  openAddHeadModal() {
    this.openHeadModal(null);
  }

  openEditHeadModal(head: IAccountHead) {
    this.openHeadModal(head);
  }

  private openHeadModal(head: IAccountHead | null) {
    const ref = this.dialog.open(SaveAccountHeadModal, {
      width: '540px',
      maxWidth: '95vw',
      disableClose: true,
      data: { head },
    });

    ref.afterClosed().subscribe((saved) => {
      if (saved) {
        this.store.refreshHeads();
      }
    });
  }

  openAddGroupModal() {
    this.openGroupModal(null);
  }

  openEditGroupModal(group: AccountGroup) {
    this.openGroupModal(group);
  }

  private openGroupModal(group: AccountGroup | null) {
    const head = this.store.selectedHead();
    if (!head) return;

    const ref = this.dialog.open(SaveAccountGroupModal, {
      width: '540px',
      maxWidth: '95vw',
      disableClose: true,
      data: { group, head },
    });

    ref.afterClosed().subscribe((saved) => {
      if (saved) {
        this.store.refreshGroups();
      }
    });
  }
}
