import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { form, FormField, required, Schema, schema } from '@angular/forms/signals';
import { MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { LucideDynamicIcon } from '@lucide/angular';
import { AlertService, EMPTY_UUID } from 'qubefin-core';
import { ILoanTypeDetails } from '../../../models/loan-products';
import { LoanProductService } from '../../../services/loan-product-service';
import { LoanProductStore } from '../../../stores/loan-product-store';

@Component({
  selector: 'qfin-loan-category-modal',
  imports: [
    CommonModule,
    FormsModule,
    FormField,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatSlideToggleModule,
    LucideDynamicIcon,
  ],
  templateUrl: './loan-category-modal.html',
  styles: ``,
})
export class LoanCategoryModal {
  readonly dialogRef = inject(MatDialogRef<LoanCategoryModal>);
  readonly loanProductService = inject(LoanProductService);
  readonly alertService = inject(AlertService);
  readonly loanProductStore = inject(LoanProductStore);

  protected readonly loanCategoryModel = signal<ILoanTypeDetails>({
    id: EMPTY_UUID,
    name: '',
    alias: '',
    isActive: true,
  });

  protected readonly loanCategorySchema: Schema<ILoanTypeDetails> = schema((path) => {
    required(path.name, { message: 'Loan Category Name is required' });
    required(path.alias, { message: 'Loan Category Alias is required' });
  });

  protected readonly loanCategoryForm = form(this.loanCategoryModel, this.loanCategorySchema);

  protected onActiveChange(checked: boolean): void {
    this.loanCategoryModel.update((state) => ({
      ...state,
      isActive: checked,
    }));
  }

  onCancel(): void {
    this.dialogRef.close();
  }

  onSubmit(): void {
    this.loanCategoryForm().markAsTouched();
    if (!this.loanCategoryForm().valid()) {
      return;
    }

    const dataToSave = this.loanCategoryForm().value();
    this.loanProductService.createLoanType(dataToSave).subscribe({
      next: (resp: any) => {
        this.alertService.success('Success', resp).then(() => {
          this.dialogRef.close(true);
        });
      },
      error: (err: any) => {
        if (err.error?.isError) {
        }
      },
    });
  }
}
