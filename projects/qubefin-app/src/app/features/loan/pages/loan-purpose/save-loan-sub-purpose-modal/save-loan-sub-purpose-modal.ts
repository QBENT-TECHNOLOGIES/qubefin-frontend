import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import {
  disabled,
  form,
  FormField,
  maxLength,
  required,
  schema,
  validate,
} from '@angular/forms/signals';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { LucideDynamicIcon } from '@lucide/angular';
import { AlertService, EMPTY_UUID } from 'qubefin-core';
import {
  LoanPurpose,
  LoanSubPurpose,
  SaveLoanSubPurposeRequest,
} from '../../../models/loan-purpose';
import { LoanPurposeService } from '../../../services/loan-purpose-service';

export interface SaveLoanSubPurposeModalData {
  subPurpose?: LoanSubPurpose | null;
  purposeId?: string;
  purposes: LoanPurpose[];
}

interface LoanSubPurposeFormModel {
  purposeId: string;
  description: string;
  isActive: boolean;
}

@Component({
  selector: 'qfin-save-loan-sub-purpose-modal',
  imports: [
    CommonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    FormField,
    LucideDynamicIcon,
  ],
  templateUrl: './save-loan-sub-purpose-modal.html',
})
export class SaveLoanSubPurposeModal {
  private readonly dialogRef = inject(MatDialogRef<SaveLoanSubPurposeModal>);
  private readonly data = inject<SaveLoanSubPurposeModalData | null>(MAT_DIALOG_DATA, {
    optional: true,
  });
  private readonly loanPurposeService = inject(LoanPurposeService);
  private readonly alertService = inject(AlertService);

  readonly purposes = this.data?.purposes ?? [];
  readonly isEditMode = computed(
    () => !!this.data?.subPurpose?.id && this.data.subPurpose.id !== EMPTY_UUID,
  );
  readonly isSaving = signal(false);

  protected readonly subPurposeModel = signal<LoanSubPurposeFormModel>({
    purposeId: this.data?.subPurpose?.purposeId ?? this.data?.purposeId ?? '',
    description: this.data?.subPurpose?.description ?? '',
    isActive: this.data?.subPurpose?.isActive ?? true,
  });

  protected readonly subPurposeSchema = schema<LoanSubPurposeFormModel>((path) => {
    required(path.purposeId, { message: 'Please select a purpose' });
    required(path.description, { message: 'Sub purpose name is required' });
    disabled(path.purposeId, { when: () => true });
    maxLength(path.description, 200, { message: 'Max 200 characters allowed' });
    validate(path.description, ({ value }) => {
      const v = value();
      if (v && v.trim().length === 0) {
        return { kind: 'whitespace', message: 'Sub purpose name is required' };
      }
      return null;
    });
  });

  protected readonly subPurposeForm = form(this.subPurposeModel, this.subPurposeSchema);

  toggleActive() {
    this.subPurposeModel.update((state) => ({
      ...state,
      isActive: !state.isActive,
    }));
  }

  close(saved = false) {
    this.dialogRef.close(saved);
  }

  onSubmit() {
    this.subPurposeForm().markAsTouched();

    if (!this.subPurposeForm().valid() || this.isSaving()) {
      return;
    }

    const formVal = this.subPurposeForm().value();
    const payload: SaveLoanSubPurposeRequest = {
      id: this.isEditMode() ? (this.data?.subPurpose?.id ?? null) : null,
      purposeId: formVal.purposeId,
      description: formVal.description.trim(),
      isActive: formVal.isActive,
    };

    this.isSaving.set(true);

    this.loanPurposeService.saveSubPurpose(payload).subscribe({
      next: (resp: any) => {
        this.isSaving.set(false);
        this.alertService.success('Success', resp).then(() => {
          this.close(true);
        });
      },
      error: () => {
        this.isSaving.set(false);
      },
    });
  }
}
