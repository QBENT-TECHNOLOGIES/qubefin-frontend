import { CommonModule } from '@angular/common';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { form, FormField, readonly, required, schema, Schema } from '@angular/forms/signals';
import {
  MatAutocompleteModule,
  MatAutocompleteSelectedEvent,
} from '@angular/material/autocomplete';
import { MatButtonModule } from '@angular/material/button';
import { MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { LucideDynamicIcon } from '@lucide/angular';
import { debounceTime, distinctUntilChanged, Subject, switchMap } from 'rxjs';
import { AlertService, DocumentModalService, EMPTY_UUID } from 'qubefin-core';

import { EmployeeSearchByText } from '../../../models/employee-search-by-text';
import { ILeavePrayerDetailItem } from '../../../models/leave-prayer';
import { EmployeeService } from '../../../services/employee-service';
import { LeavePrayerService } from '../../../services/leave-prayer-service';
import { LeavePrayerStore } from '../../../stores/leave-prayer-store';

interface ILeavePrayerForOthersForm extends ILeavePrayerDetailItem {
  employeeId: string;
}

@Component({
  selector: 'qfin-leave-prayer-for-others-modal',
  imports: [
    CommonModule,
    FormField,
    MatDialogModule,
    MatAutocompleteModule,
    MatFormFieldModule,
    MatSelectModule,
    MatIconModule,
    MatInputModule,
    LucideDynamicIcon,
    MatButtonModule,
  ],
  templateUrl: './leave-prayer-for-others-modal.html',
  styles: ``,
})
export class LeavePrayerForOthersModal {
  readonly dialogRef = inject(MatDialogRef<LeavePrayerForOthersModal>);
  private readonly leavePrayerStore = inject(LeavePrayerStore);
  private readonly leavePrayerService = inject(LeavePrayerService);
  private readonly employeeService = inject(EmployeeService);
  private readonly alertService = inject(AlertService);
  readonly documentModal = inject(DocumentModalService);
  private readonly destroyRef = inject(DestroyRef);

  readonly employeeOptions = signal<EmployeeSearchByText[]>([]);
  readonly employeeSearchText = signal('');
  private readonly employeeSearch$ = new Subject<{ searchText: string }>();

  readonly leaveTypeBalances = this.leavePrayerStore.employeeLeaveTypeBalances;
  readonly leaveTypeBalancesLoading = this.leavePrayerStore.employeeLeaveTypeBalancesLoading;

  protected readonly selectedFile = signal<File | null>(null);
  protected readonly isNoOfDaysDisabled = signal(false);
  public readonly documentUrl = signal<string>('');
  public readonly documentName = signal<string>('');

  protected readonly leavePrayerModel = signal<ILeavePrayerForOthersForm>({
    id: EMPTY_UUID,
    employeeId: '',
    leaveTypeId: '',
    prayerDays: 0,
    remarks: '',
  });

  protected readonly leavePrayerSchema: Schema<ILeavePrayerForOthersForm> = schema((path) => {
    required(path.employeeId, { message: 'Employee is required' });
    required(path.leaveTypeId, { message: 'Leave Type is required' });
    required(path.prayerDays, { message: 'Prayer Days is required' });

    readonly(path.prayerDays, {
      when: () => this.isNoOfDaysDisabled() || !this.leavePrayerForm().value().leaveTypeId,
    });
  });

  protected readonly leavePrayerForm = form(this.leavePrayerModel, this.leavePrayerSchema);

  constructor() {
    this.leavePrayerStore.setBalanceEmployeeId(undefined);

    this.employeeSearch$
      .pipe(
        debounceTime(250),
        distinctUntilChanged((prev, curr) => prev.searchText === curr.searchText),
        switchMap((payload) =>
          this.employeeService.getOtherDesignationEmployeesBySearchText(payload),
        ),
      )
      .subscribe((resp: any) => {
        this.employeeOptions.set(resp ?? []);
      });

    this.destroyRef.onDestroy(() => {
      this.leavePrayerStore.setBalanceEmployeeId(undefined);
      if (this.documentUrl().startsWith('blob:')) {
        URL.revokeObjectURL(this.documentUrl());
      }
    });
  }

  protected searchEmployees(searchText: string) {
    this.employeeSearchText.set(searchText);
    this.leavePrayerModel.update((current) => ({
      ...current,
      employeeId: '',
      leaveTypeId: '',
      prayerDays: 0,
    }));
    this.isNoOfDaysDisabled.set(false);
    this.leavePrayerStore.setBalanceEmployeeId(undefined);

    if (!searchText.trim()) {
      this.employeeOptions.set([]);
      return;
    }

    this.employeeSearch$.next({ searchText });
  }

  protected selectEmployee(event: MatAutocompleteSelectedEvent) {
    const employee = event.option.value as EmployeeSearchByText;
    this.employeeSearchText.set(employee.employeeName);
    this.leavePrayerModel.update((current) => ({
      ...current,
      employeeId: employee.id,
      leaveTypeId: '',
      prayerDays: 0,
    }));
    this.isNoOfDaysDisabled.set(false);
    this.leavePrayerStore.setBalanceEmployeeId(employee.id);
  }

  protected displayEmployeeName(employee: EmployeeSearchByText | string | null): string {
    if (!employee) return '';
    return typeof employee === 'string' ? employee : employee.employeeName;
  }

  updateType(leaveTypeId: string) {
    this.leavePrayerModel.update((current) => ({
      ...current,
      prayerDays: 0,
    }));

    const selectedLeaveBalance = this.leaveTypeBalances().find(
      (m) => m.leaveTypeId === leaveTypeId,
    );

    if (selectedLeaveBalance?.alias === 'PL' || selectedLeaveBalance?.alias === 'MML') {
      this.leavePrayerModel.update((current) => ({
        ...current,
        prayerDays: selectedLeaveBalance.leaveBalance,
      }));
      this.isNoOfDaysDisabled.set(true);
    } else {
      this.isNoOfDaysDisabled.set(false);
    }
  }

  onFileSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];

    if (!file) return;

    const allowedTypes = [
      'application/pdf',
      'image/jpeg',
      'image/png',
      'image/jpg',
      'image/gif',
      'image/webp',
    ];

    if (!allowedTypes.includes(file.type)) {
      input.value = '';
      this.alertService.warning(null, 'Only image/PDF file can be selected.');
      return;
    }

    if (this.documentUrl().startsWith('blob:')) {
      URL.revokeObjectURL(this.documentUrl());
    }

    this.selectedFile.set(file);
    this.documentUrl.set(URL.createObjectURL(file));
    this.documentName.set(file.name);
  }

  removeFile(fileInput?: HTMLInputElement) {
    this.selectedFile.set(null);
    if (this.documentUrl().startsWith('blob:')) {
      URL.revokeObjectURL(this.documentUrl());
    }
    this.documentUrl.set('');
    this.documentName.set('');
    if (fileInput) {
      fileInput.value = '';
    }
  }

  openDocument() {
    if (!this.documentUrl() || !this.documentName()) return;

    this.documentModal.open({
      url: this.documentUrl(),
      documentName: this.documentName(),
      extension: this.documentName().split('.').pop()?.toLowerCase() || '',
      downloadAccess: true,
    });
  }

  onCancel() {
    this.dialogRef.close(false);
  }

  protected onSubmit() {
    this.leavePrayerForm().markAsTouched();
    if (!this.leavePrayerForm().valid()) {
      return;
    }

    const dataToSave = this.leavePrayerForm().value();

    const formData = new FormData();
    formData.append('employeeId', dataToSave.employeeId);
    formData.append('leaveTypeId', dataToSave.leaveTypeId);
    formData.append('prayerDays', dataToSave.prayerDays?.toString() ?? '');
    formData.append('remarks', dataToSave.remarks || '');
    if (this.selectedFile()) {
      formData.append('attachment', this.selectedFile() as Blob);
    }

    this.alertService
      .confirm(
        'Confirmation',
        'Are you sure you want to submit? Once submitted, you will not be able to make any changes.',
      )
      .then((result: any) => {
        if (result.isConfirmed) {
          this.leavePrayerService.saveForOthers(formData).subscribe({
            next: (resp: any) => {
              if (resp) {
                this.alertService.success('Success', resp).then(() => {
                  this.dialogRef.close(true);
                });
              } else {
                this.alertService.error('Failed', resp?.message || 'Something went wrong');
              }
            },
            error: () => {},
          });
        }
      });
  }
}
