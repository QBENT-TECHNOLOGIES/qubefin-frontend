import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { form, FormField, maxLength, required, schema, validate } from '@angular/forms/signals';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { LucideDynamicIcon } from '@lucide/angular';
import { AlertService, EMPTY_UUID } from 'qubefin-core';
import {
  AccountHead,
  AccountHeadFormModel,
  SaveAccountHeadModalData,
  SaveAccountHeadRequest,
} from '../../../models/account-head';
import { AccountHeadService } from '../../../services/account-head-service';

@Component({
  selector: 'qfin-save-account-head-modal',
  imports: [
    CommonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    FormField,
    LucideDynamicIcon,
  ],
  templateUrl: './save-account-head-modal.html',
})
export class SaveAccountHeadModal {
  private readonly dialogRef = inject(MatDialogRef<SaveAccountHeadModal>);
  private readonly data = inject<SaveAccountHeadModalData | null>(MAT_DIALOG_DATA, {
    optional: true,
  });
  private readonly accountHeadService = inject(AccountHeadService);
  private readonly alertService = inject(AlertService);

  readonly isEditMode = computed(() => !!this.data?.head?.id && this.data.head.id !== EMPTY_UUID);
  readonly isSaving = signal(false);

  protected readonly headModel = signal<AccountHeadFormModel>({
    name: this.data?.head?.name ?? '',
    isSystemDefined: this.data?.head?.isSystemDefined ?? false,
  });

  protected readonly headSchema = schema<AccountHeadFormModel>((path) => {
    required(path.name, { message: 'Account head name is required' });
    maxLength(path.name, 50, { message: 'Max 50 characters allowed' });
    validate(path.name, ({ value }) => {
      const v = value();
      if (v && v.trim().length === 0) {
        return { kind: 'whitespace', message: 'Account head name is required' };
      }
      return null;
    });
  });

  protected readonly headForm = form(this.headModel, this.headSchema);

  toggleSystemDefined() {
    this.headModel.update((state) => ({
      ...state,
      isSystemDefined: !state.isSystemDefined,
    }));
  }

  close(saved = false) {
    this.dialogRef.close(saved);
  }

  onSubmit() {
    this.headForm().markAsTouched();

    if (!this.headForm().valid() || this.isSaving()) {
      return;
    }

    const formVal = this.headForm().value();
    const payload: SaveAccountHeadRequest = {
      id: this.isEditMode() ? (this.data?.head?.id ?? null) : null,
      name: formVal.name.trim(),
      isSystemDefined: formVal.isSystemDefined,
    };

    this.isSaving.set(true);

    this.accountHeadService.saveHead(payload).subscribe({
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
