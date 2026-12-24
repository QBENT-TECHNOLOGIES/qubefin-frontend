import { CommonModule, DatePipe } from '@angular/common';
import { Component, computed, inject, input, output, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { form, FormField, maxLength, required, schema, validate } from '@angular/forms/signals';
import { DateAdapter, provideNativeDateAdapter } from '@angular/material/core';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { LucideDynamicIcon } from '@lucide/angular';
import { AlertService, EMPTY_UUID } from 'qubefin-core';
import { of, tap } from 'rxjs';
import { IAccountLedgerFormModel, IAccountLedgerRequest } from '../../models/ledger';
import { AccountLedgerFormModel } from '../../models/ledger';
import { LedgerService } from '../../services/ledger.service';
import { LedgerStore } from '../../stores/ledger-store';

@Component({
  selector: 'qfin-ledger-detail',
  imports: [
    CommonModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatDatepickerModule,
    FormField,
    LucideDynamicIcon,
  ],
  providers: [provideNativeDateAdapter(), DatePipe],
  templateUrl: './ledger-detail.html',
})
export class LedgerDetail {
  ledgerId = input<string>(EMPTY_UUID);

  onSave = output<void>();
  onCancel = output<void>();

  readonly isEditMode = computed(() => !!this.ledgerId() && this.ledgerId() !== EMPTY_UUID);
  readonly isSaving = signal(false);

  private readonly ledgerStore = inject(LedgerStore);
  private readonly ledgerService = inject(LedgerService);
  private readonly alertService = inject(AlertService);
  private readonly dateAdapter = inject(DateAdapter<Date>);
  private readonly datePipe = inject(DatePipe);

  readonly accountGroups = this.ledgerStore.accountGroups;

  protected readonly ledgerModel = signal<IAccountLedgerFormModel>(new AccountLedgerFormModel());

  protected readonly ledgerSchema = schema<IAccountLedgerFormModel>((path) => {
    required(path.accGroupId, { message: 'Select an Account Group' });
    required(path.code, { message: 'Ledger code is required' });
    required(path.description, { message: 'Ledger name is required' });
    maxLength(path.description, 150, { message: 'Max 150 characters allowed' });
    validate(path.description, ({ value }) => {
      const v = value();
      if (v && v.trim().length === 0) {
        return { kind: 'whitespace', message: 'Ledger name is required' };
      }
      return null;
    });

    required(path.alias, { message: 'Alias is required' });
    maxLength(path.alias, 50, { message: 'Max 50 characters allowed' });
    validate(path.alias, ({ value }) => {
      const v = value();
      if (v && v.trim().length === 0) {
        return { kind: 'whitespace', message: 'Alias is required' };
      }
      return null;
    });

    maxLength(path.code, 50, { message: 'Max 50 characters allowed' });
  });

  protected readonly ledgerForm = form(this.ledgerModel, this.ledgerSchema);

  readonly ledgerResource = rxResource({
    params: () => ({ id: this.ledgerId(), editMode: this.isEditMode() }),
    stream: ({ params }) => {
      if (params.editMode && params.id !== EMPTY_UUID) {
        return this.ledgerService.getLedgerById(params.id).pipe(
          tap((resp) => {
            this.ledgerModel.set(new AccountLedgerFormModel(resp));
          }),
        );
      }

      this.ledgerModel.set(new AccountLedgerFormModel());
      return of(null);
    },
  });

  constructor() {
    this.dateAdapter.setLocale('en-GB');
  }

  toggleSystemDefined() {
    this.ledgerModel.update((state) => ({
      ...state,
      isSystemDefined: !state.isSystemDefined,
    }));
  }

  preventDateKeyInput(event: Event) {
    if (event instanceof KeyboardEvent && event.key === 'Tab') {
      return;
    }
    event.preventDefault();
  }

  preventInvalidNumberKeys(event: KeyboardEvent) {
    const blockedKeys = ['+', 'e', 'E', ' '];
    if (blockedKeys.includes(event.key)) {
      event.preventDefault();
    }
  }

  preventInvalidPaste(event: ClipboardEvent) {
    const pasted = event.clipboardData?.getData('text') ?? '';
    if (!/^-?\d*\.?\d*$/.test(pasted.trim())) {
      event.preventDefault();
    }
  }

  onNumberWheel(event: WheelEvent) {
    const target = event.target as HTMLInputElement | null;
    if (target && document.activeElement === target) {
      event.preventDefault();
      target.blur();
    }
  }

  clearOpeningDate() {
    this.ledgerModel.update((state) => ({ ...state, openingDate: null }));
  }

  private toNum(val: unknown): number | null {
    if (val === '' || val === null || val === undefined) return null;
    const n = Number(val);
    return Number.isNaN(n) ? null : n;
  }

  onSubmit() {
    if (this.isSaving()) {
      return;
    }

    this.ledgerForm().markAsTouched();

    if (!this.ledgerForm().valid()) {
      return;
    }

    const v = this.ledgerForm().value();
    const payload: IAccountLedgerRequest = {
      code: v.code?.trim() ? v.code.trim().toUpperCase() : null,
      description: v.description.trim(),
      alias: v.alias.trim().toUpperCase(),
      accGroupId: v.accGroupId,
      openingBalance: this.toNum(v.openingBalance),
      openingDate: v.openingDate
        ? this.datePipe.transform(new Date(v.openingDate), 'yyyy-MM-dd')
        : null,
      isSystemDefined: v.isSystemDefined,
    };

    this.isSaving.set(true);

    const request$ = this.isEditMode()
      ? this.ledgerService.updateLedger(this.ledgerId(), payload)
      : this.ledgerService.createLedger(payload);

    request$.subscribe({
      next: (resp: any) => {
        this.isSaving.set(false);
        this.alertService.success('Success', resp).then(() => {
          this.ledgerStore.refreshList();
          this.onSave.emit();
        });
      },
      error: () => {
        this.isSaving.set(false);
      },
    });
  }
}
