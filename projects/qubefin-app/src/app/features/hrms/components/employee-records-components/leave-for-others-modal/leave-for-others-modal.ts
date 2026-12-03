import { CommonModule, DatePipe } from '@angular/common';
import { Component, DestroyRef, effect, inject, signal } from '@angular/core';
import { form, FormField, readonly, required, schema, Schema } from '@angular/forms/signals';
import {
  MatAutocompleteModule,
  MatAutocompleteSelectedEvent,
} from '@angular/material/autocomplete';
import { MatButtonModule } from '@angular/material/button';
import { DateAdapter, provideNativeDateAdapter } from '@angular/material/core';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { LucideDynamicIcon } from '@lucide/angular';
import { debounceTime, distinctUntilChanged, Subject, switchMap } from 'rxjs';
import { AlertService, DocumentModalService, EMPTY_UUID } from 'qubefin-core';

import { EmployeeSearchByText } from '../../../models/employee-search-by-text';
import { ILeaveRequestDetailItem } from '../../../models/leave-request';
import { EmployeeService } from '../../../services/employee-service';
import { LeaveRequestService } from '../../../services/leave-request-service';
import { LeaveRequestStore } from '../../../stores/leave-request-store';

interface ILeaveForOthersForm extends ILeaveRequestDetailItem {
  employeeId: string;
}

@Component({
  selector: 'qfin-leave-for-others-modal',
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
    MatDatepickerModule,
    MatButtonModule,
  ],
  providers: [provideNativeDateAdapter(), DatePipe],
  templateUrl: './leave-for-others-modal.html',
  styles: ``,
})
export class LeaveForOthersModal {
  readonly dialogRef = inject(MatDialogRef<LeaveForOthersModal>);
  private readonly leaveRequestStore = inject(LeaveRequestStore);
  private readonly leaveRequestService = inject(LeaveRequestService);
  private readonly employeeService = inject(EmployeeService);
  private readonly alertService = inject(AlertService);
  private readonly dateAdapter = inject(DateAdapter<Date>);
  readonly documentModal = inject(DocumentModalService);
  private readonly datePipe = inject(DatePipe);

  readonly employeeOptions = signal<EmployeeSearchByText[]>([]);
  readonly employeeSearchText = signal('');
  private readonly employeeSearch$ = new Subject<{ searchText: string }>();

  private readonly destroyRef = inject(DestroyRef);

  readonly leaveTypeBalances = this.leaveRequestStore.employeeLeaveTypeBalances;
  readonly leaveTypeBalancesLoading = this.leaveRequestStore.employeeLeaveTypeBalancesLoading;

  protected readonly selectedFile = signal<File | null>(null);
  private previousFromDate: Date | null = null;
  public readonly documentUrl = signal<string>('');
  public readonly documentName = signal<string>('');
  public readonly minDate = signal<Date>(
    new Date(new Date().getFullYear(), new Date().getMonth() - 2, 1),
  );

  protected readonly leaveRequestModel = signal<ILeaveForOthersForm>({
    id: EMPTY_UUID,
    employeeId: '',
    leaveTypeId: '',
    fromDate: '',
    toDate: '',
    reason: '',
    address: '',
  });

  protected readonly leaveRequestSchema: Schema<ILeaveForOthersForm> = schema((path) => {
    required(path.employeeId, { message: 'Employee is required' });
    required(path.leaveTypeId, { message: 'Leave Type is required' });
    required(path.fromDate, { message: 'From Date is required' });
    required(path.toDate, { message: 'To Date is required' });
    required(path.reason, { message: 'Reason is required' });
    readonly(path.fromDate, { when: () => true });
    readonly(path.toDate, { when: () => true });
  });

  protected readonly leaveRequestForm = form(this.leaveRequestModel, this.leaveRequestSchema);

  constructor() {
    this.dateAdapter.setLocale('en-GB');
    this.leaveRequestStore.setBalanceEmployeeId(undefined);
    this.destroyRef.onDestroy(() => {
      this.leaveRequestStore.setBalanceEmployeeId(undefined);
    });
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

    effect(() => {
      const value = this.leaveRequestForm.fromDate().value();

      if (!value) {
        this.previousFromDate = null;
        return;
      }

      const fromDate = value instanceof Date ? value : new Date(value);

      if (this.previousFromDate === null) {
        this.previousFromDate = fromDate;
        return;
      }

      if (this.previousFromDate.getTime() !== fromDate.getTime()) {
        this.updateField('toDate', null);
      }

      this.previousFromDate = fromDate;
    });
  }

  protected updateField<K extends keyof ILeaveForOthersForm>(
    field: K,
    value: ILeaveForOthersForm[K],
  ) {
    this.leaveRequestModel.update((current) => ({
      ...current,
      [field]: value,
    }));
  }

  protected searchEmployees(searchText: string) {
    this.employeeSearchText.set(searchText);
    this.updateField('employeeId', '');
    this.updateField('leaveTypeId', '');
    this.leaveRequestStore.setBalanceEmployeeId(undefined);

    if (!searchText.trim()) {
      this.employeeOptions.set([]);
      return;
    }

    this.employeeSearch$.next({ searchText });
  }

  protected selectEmployee(event: MatAutocompleteSelectedEvent) {
    const employee = event.option.value as EmployeeSearchByText;
    this.employeeSearchText.set(employee.employeeName);
    this.updateField('employeeId', employee.id);
    this.updateField('leaveTypeId', '');
    this.leaveRequestStore.setBalanceEmployeeId(employee.id);
  }

  protected displayEmployeeName(employee: EmployeeSearchByText | string | null): string {
    if (!employee) return '';
    return typeof employee === 'string' ? employee : employee.employeeName;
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

    this.selectedFile.set(file);
    this.documentUrl.set(URL.createObjectURL(file));
    this.documentName.set(file.name);
  }

  removeFile() {
    this.selectedFile.set(null);
    if (this.documentUrl().startsWith('blob:')) {
      URL.revokeObjectURL(this.documentUrl());
    }
    this.documentUrl.set('');
    this.documentName.set('');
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

  private buildFormData(): FormData {
    const dataToSave = this.leaveRequestForm().value();
    const formData = new FormData();
    formData.append('employeeId', dataToSave.employeeId);
    formData.append('leaveTypeId', dataToSave.leaveTypeId);

    const fromDateStr = this.datePipe.transform(dataToSave.fromDate, 'yyyy-MM-dd');
    const toDateStr = this.datePipe.transform(dataToSave.toDate, 'yyyy-MM-dd');
    if (fromDateStr) formData.append('fromDate', fromDateStr);
    if (toDateStr) formData.append('toDate', toDateStr);

    formData.append('reason', dataToSave.reason || '');
    formData.append('address', dataToSave.address || '');

    if (this.selectedFile()) {
      formData.append('enclosedFileName', this.selectedFile()?.name || '');
      formData.append('enclosedFile', this.selectedFile() as Blob);
    }
    return formData;
  }

  protected onSubmit() {
    this.leaveRequestForm().markAsTouched();
    if (!this.leaveRequestForm().valid()) {
      return;
    }

    const leaveAlias = this.leaveTypeBalances().find(
      (m) => m.leaveTypeId === this.leaveRequestForm().value().leaveTypeId,
    )?.alias;

    if (leaveAlias === 'ML' && !this.selectedFile()?.size) {
      this.alertService.warning(
        null,
        'Please upload the required medical document before proceeding.',
      );
      return;
    }

    this.alertService
      .confirm(
        'Confirmation',
        'Are you sure you want to submit? Once submitted, you will not be able to make any changes.',
      )
      .then((result: any) => {
        if (result.isConfirmed) {
          const formData = this.buildFormData();

          this.leaveRequestService.applyLeaveForOthers(formData).subscribe({
            next: (resp: any) => {
              this.alertService.success('Success', resp).then(() => {
                this.dialogRef.close(true);
              });
            },
            error: () => {},
          });
        }
      });
  }
}
