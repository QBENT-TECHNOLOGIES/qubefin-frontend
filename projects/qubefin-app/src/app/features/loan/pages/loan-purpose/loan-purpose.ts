import { CommonModule, DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatTableModule } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';
import { LucideDynamicIcon } from '@lucide/angular';
import {
  LoanPurpose as ILoanPurpose,
  LoanSubPurpose,
  PurposeStatusFilter,
} from '../../models/loan-purpose';
import { LoanPurposeService } from '../../services/loan-purpose-service';
import { LoanPurposeStore } from '../../stores/loan-purpose-store';
import { SaveLoanPurposeModal } from './save-loan-purpose-modal/save-loan-purpose-modal';
import { SaveLoanSubPurposeModal } from './save-loan-sub-purpose-modal/save-loan-sub-purpose-modal';

@Component({
  selector: 'qfin-loan-purpose',
  imports: [
    CommonModule,
    DatePipe,
    MatDialogModule,
    MatTableModule,
    MatTooltipModule,
    LucideDynamicIcon,
  ],
  templateUrl: './loan-purpose.html',
})
export class LoanPurpose {
  readonly store = inject(LoanPurposeStore);
  private readonly dialog = inject(MatDialog);
  private readonly loanPurposeService = inject(LoanPurposeService);

  readonly displayedColumns: string[] = ['sl', 'description', 'status', 'lastModified', 'actions'];

  readonly statusFilters: { value: PurposeStatusFilter; label: string }[] = [
    { value: 'all', label: 'All' },
    { value: 'active', label: 'Active' },
    { value: 'inactive', label: 'Inactive' },
  ];

  readonly togglingSubPurposeId = signal<string | null>(null);

  trackBySubPurpose(_index: number, item: LoanSubPurpose): string {
    return item.id;
  }

  onPurposeSearchInput(event: Event) {
    const value = (event.target as HTMLInputElement).value;
    this.store.setPurposeSearch(value);
  }

  onSubPurposeSearchInput(event: Event) {
    const value = (event.target as HTMLInputElement).value;
    this.store.setSubPurposeSearch(value);
  }

  onPurposeScroll(event: Event) {
    const el = event.target as HTMLElement;
    const nearBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 60;
    if (nearBottom) {
      this.store.loadMorePurposes();
    }
  }

  onSubPurposeScroll(event: Event) {
    const el = event.target as HTMLElement;
    const nearBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 60;
    if (nearBottom) {
      this.store.loadMoreSubPurposes();
    }
  }

  openAddPurposeModal() {
    const ref = this.dialog.open(SaveLoanPurposeModal, {
      width: '540px',
      maxWidth: '95vw',
      disableClose: true,
      data: { purpose: null },
    });

    ref.afterClosed().subscribe((saved) => {
      if (saved) {
        this.store.refreshAll();
      }
    });
  }

  openEditPurposeModal(purpose: ILoanPurpose) {
    const ref = this.dialog.open(SaveLoanPurposeModal, {
      width: '540px',
      maxWidth: '95vw',
      disableClose: true,
      data: { purpose },
    });

    ref.afterClosed().subscribe((saved) => {
      if (saved) {
        this.store.refreshAll();
      }
    });
  }

  openAddSubPurposeModal() {
    const selected = this.store.selectedPurpose();
    const ref = this.dialog.open(SaveLoanSubPurposeModal, {
      width: '540px',
      maxWidth: '95vw',
      disableClose: true,
      data: {
        subPurpose: null,
        purposeId: selected?.id ?? '',
        purposes: this.store.dropdownPurposes(),
      },
    });

    ref.afterClosed().subscribe((saved) => {
      if (saved) {
        this.store.refreshSubPurposes();
      }
    });
  }

  openEditSubPurposeModal(subPurpose: LoanSubPurpose) {
    const ref = this.dialog.open(SaveLoanSubPurposeModal, {
      width: '540px',
      maxWidth: '95vw',
      disableClose: true,
      data: {
        subPurpose,
        purposeId: subPurpose.purposeId,
        purposes: this.store.dropdownPurposes(),
      },
    });

    ref.afterClosed().subscribe((saved) => {
      if (saved) {
        this.store.refreshSubPurposes();
      }
    });
  }

  toggleSubPurposeStatus(item: LoanSubPurpose) {
    if (this.togglingSubPurposeId() === item.id) return;

    this.togglingSubPurposeId.set(item.id);
    this.loanPurposeService
      .saveSubPurpose({
        id: item.id,
        purposeId: item.purposeId,
        description: item.description,
        isActive: !item.isActive,
      })
      .subscribe({
        next: () => {
          this.togglingSubPurposeId.set(null);
          this.store.refreshSubPurposes();
        },
        error: () => {
          this.togglingSubPurposeId.set(null);
        },
      });
  }
}
