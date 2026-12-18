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
import { AccountGroup, AccountHead } from '../../../models/account-head';
import { AccountHeadService } from '../../../services/account-head-service';

export interface SaveAccountGroupModalData {
  group?: AccountGroup | null;
  head: AccountHead;
}

interface AccountGroupFormModel {
  accHeadId: string;
  code: string;
  name: string;
}

@Component({
  selector: 'qfin-save-account-group-modal',
  imports: [
    CommonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    FormField,
    LucideDynamicIcon,
  ],
  templateUrl: './save-account-group-modal.html',
})
export class SaveAccountGroupModal {
  private readonly dialogRef = inject(MatDialogRef<SaveAccountGroupModal>);
  private readonly data = inject<SaveAccountGroupModalData>(MAT_DIALOG_DATA);
  private readonly accountHeadService = inject(AccountHeadService);
  private readonly alertService = inject(AlertService);

  readonly heads: AccountHead[] = [this.data.head];

  readonly isEditMode = computed(() => !!this.data.group?.id && this.data.group.id !== EMPTY_UUID);
  readonly isSaving = signal(false);

  protected readonly groupModel = signal<AccountGroupFormModel>({
    accHeadId: this.data.group?.accHeadId ?? this.data.head.id,
    code: this.data.group?.code ?? '',
    name: this.data.group?.name ?? '',
  });

  protected readonly groupSchema = schema<AccountGroupFormModel>((path) => {
    required(path.accHeadId, { message: 'Account head is required' });
    disabled(path.accHeadId, { when: () => true });

    required(path.code, { message: 'Code is required' });
    maxLength(path.code, 10, { message: 'Max 10 characters allowed' });
    validate(path.code, ({ value }) => {
      const v = value();
      if (v && v.trim().length === 0) {
        return { kind: 'whitespace', message: 'Code is required' };
      }
      return null;
    });

    required(path.name, { message: 'Account group name is required' });
    maxLength(path.name, 50, { message: 'Max 50 characters allowed' });
    validate(path.name, ({ value }) => {
      const v = value();
      if (v && v.trim().length === 0) {
        return { kind: 'whitespace', message: 'Account group name is required' };
      }
      return null;
    });
  });

  protected readonly groupForm = form(this.groupModel, this.groupSchema);

  close(saved = false) {
    this.dialogRef.close(saved);
  }

  onSubmit() {
    this.groupForm().markAsTouched();

    if (!this.groupForm().valid() || this.isSaving()) {
      return;
    }

    const formVal = this.groupForm().value();
    const group = this.data.group;

    // ParentId nullable, tai create e null. Edit e existing value jemon ache temon thake (overwrite hobe na)
    const base = {
      name: formVal.name.trim(),
      code: formVal.code.trim(),
      accHeadId: this.data.head.id,
      parentId: group?.parentId ?? null,
    };

    const request$ =
      this.isEditMode() && group
        ? this.accountHeadService.updateGroup({ id: group.id, ...base })
        : this.accountHeadService.createGroup(base);

    this.isSaving.set(true);

    request$.subscribe({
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
