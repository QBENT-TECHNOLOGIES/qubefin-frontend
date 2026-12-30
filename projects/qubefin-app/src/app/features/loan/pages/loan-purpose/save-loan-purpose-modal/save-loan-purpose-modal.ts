import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { form, FormField, maxLength, required, schema, validate } from '@angular/forms/signals';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { LucideDynamicIcon } from '@lucide/angular';
import { AlertService, EMPTY_UUID } from 'qubefin-core';
import { LoanPurpose, SaveLoanPurposeRequest } from '../../../models/loan-purpose';
import { LoanPurposeService } from '../../../services/loan-purpose-service';

export interface SaveLoanPurposeModalData {
  purpose?: LoanPurpose | null;
}

interface LoanPurposeFormModel {
  description: string;
  isActive: boolean;
}

@Component({
  selector: 'qfin-save-loan-purpose-modal',
  imports: [
    CommonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    FormField,
    LucideDynamicIcon,
  ],
  templateUrl: './save-loan-purpose-modal.html',
})
export class SaveLoanPurposeModal {
  private readonly dialogRef = inject(MatDialogRef<SaveLoanPurposeModal>);
  private readonly data = inject<SaveLoanPurposeModalData | null>(MAT_DIALOG_DATA, {
    optional: true,
  });
  private readonly loanPurposeService = inject(LoanPurposeService);
  private readonly alertService = inject(AlertService);

  readonly isEditMode = computed(
    () => !!this.data?.purpose?.id && this.data.purpose.id !== EMPTY_UUID,
  );
  readonly isSaving = signal(false);

  protected readonly purposeModel = signal<LoanPurposeFormModel>({
    description: this.data?.purpose?.description ?? '',
    isActive: this.data?.purpose?.isActive ?? true,
  });

  protected readonly purposeSchema = schema<LoanPurposeFormModel>((path) => {
    required(path.description, { message: 'Purpose name is required' });
    maxLength(path.description, 200, { message: 'Max 200 characters allowed' });
    validate(path.description, ({ value }) => {
      const v = value();
      if (v && v.trim().length === 0) {
        return { kind: 'whitespace', message: 'Purpose name is required' };
      }
      return null;
    });
  });

  protected readonly purposeForm = form(this.purposeModel, this.purposeSchema);

  toggleActive() {
    this.purposeModel.update((state) => ({
      ...state,
      isActive: !state.isActive,
    }));
  }

  close(saved = false) {
    this.dialogRef.close(saved);
  }

  onSubmit() {
    this.purposeForm().markAsTouched();

    if (!this.purposeForm().valid() || this.isSaving()) {
      return;
    }

    const formVal = this.purposeForm().value();
    const payload: SaveLoanPurposeRequest = {
      id: this.isEditMode() ? (this.data?.purpose?.id ?? null) : null,
      description: formVal.description.trim(),
      isActive: formVal.isActive,
    };

    this.isSaving.set(true);

    this.loanPurposeService.savePurpose(payload).subscribe({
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
