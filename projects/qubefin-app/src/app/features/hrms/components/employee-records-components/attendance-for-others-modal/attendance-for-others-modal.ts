import { CommonModule, DatePipe } from '@angular/common';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { form, FormField, readonly, required, schema, Schema } from '@angular/forms/signals';
import {
  MatAutocompleteModule,
  MatAutocompleteSelectedEvent,
} from '@angular/material/autocomplete';
import { MatButtonModule } from '@angular/material/button';
import { DateAdapter, provideNativeDateAdapter } from '@angular/material/core';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatDialog, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { LucideDynamicIcon } from '@lucide/angular';
import { debounceTime, distinctUntilChanged, Subject, switchMap } from 'rxjs';
import { AlertService, DocumentModalService, TimePickerDialogComponent } from 'qubefin-core';

import { IAttendanceForOthersForm } from '../../../models/attendance-history';
import { EmployeeSearchByText } from '../../../models/employee-search-by-text';
import { AttendanceService } from '../../../services/attendance-service';
import { EmployeeService } from '../../../services/employee-service';

@Component({
  selector: 'qfin-attendance-for-others-modal',
  imports: [
    CommonModule,
    FormField,
    MatDialogModule,
    MatAutocompleteModule,
    MatFormFieldModule,
    MatInputModule,
    MatDatepickerModule,
    MatButtonModule,
    MatIconModule,
    LucideDynamicIcon,
  ],
  providers: [provideNativeDateAdapter(), DatePipe],
  templateUrl: './attendance-for-others-modal.html',
  styles: ``,
})
export class AttendanceForOthersModal {
  readonly dialogRef = inject(MatDialogRef<AttendanceForOthersModal>);
  private readonly alertService = inject(AlertService);
  private readonly attendanceService = inject(AttendanceService);
  private readonly employeeService = inject(EmployeeService);
  readonly documentModal = inject(DocumentModalService);
  private readonly dialog = inject(MatDialog);
  private readonly dateAdapter = inject(DateAdapter<Date>);
  private readonly datePipe = inject(DatePipe);
  private readonly destroyRef = inject(DestroyRef);

  readonly employeeOptions = signal<EmployeeSearchByText[]>([]);
  readonly employeeSearchText = signal('');
  private readonly employeeSearch$ = new Subject<{ searchText: string }>();

  readonly maxDate = new Date();

  protected readonly selectedInTimeFile = signal<File | null>(null);
  readonly inTimeDocUrl = signal<string>('');
  readonly inTimeDocName = signal<string>('');

  protected readonly selectedOutTimeFile = signal<File | null>(null);
  readonly outTimeDocUrl = signal<string>('');
  readonly outTimeDocName = signal<string>('');

  readonly formModel = signal<IAttendanceForOthersForm>({
    employeeId: '',
    attendanceDate: null,
    inTime: '',
    outTime: '',
  });

  protected readonly formSchema: Schema<IAttendanceForOthersForm> = schema((path) => {
    required(path.employeeId, { message: 'Employee is required' });
    required(path.attendanceDate, { message: 'Attendance Date is required' });
    required(path.inTime, { message: 'In Time is required' });
    required(path.outTime, { message: 'Out Time is required' });
    readonly(path.attendanceDate, { when: () => true });
    readonly(path.inTime, { when: () => true });
    readonly(path.outTime, { when: () => true });
  });

  protected readonly attendanceForm = form(this.formModel, this.formSchema);

  constructor() {
    this.dateAdapter.setLocale('en-GB');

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
      this.revokeBlobUrl(this.inTimeDocUrl());
      this.revokeBlobUrl(this.outTimeDocUrl());
    });
  }

  // Employee Search Actions
  protected searchEmployees(searchText: string) {
    this.employeeSearchText.set(searchText);
    this.formModel.update((m) => ({ ...m, employeeId: '' }));

    if (!searchText.trim()) {
      this.employeeOptions.set([]);
      return;
    }

    this.employeeSearch$.next({ searchText });
  }

  protected selectEmployee(event: MatAutocompleteSelectedEvent) {
    const employee = event.option.value as EmployeeSearchByText;
    this.employeeSearchText.set(employee.employeeName);
    this.formModel.update((m) => ({ ...m, employeeId: employee.id }));
  }

  protected displayEmployeeName(employee: EmployeeSearchByText | string | null): string {
    if (!employee) return '';
    return typeof employee === 'string' ? employee : employee.employeeName;
  }

  // Time Picker Actions
  openInTimePicker() {
    this.openTimePicker('In Time', this.formModel().inTime, (time: string) => {
      this.formModel.update((m) => ({ ...m, inTime: time }));
    });
  }

  openOutTimePicker() {
    this.openTimePicker('Out Time', this.formModel().outTime, (time: string) => {
      this.formModel.update((m) => ({ ...m, outTime: time }));
    });
  }

  private openTimePicker(title: string, currentTime: string, callback: (time: string) => void) {
    let currentHour = 12;
    let currentMinute = 0;
    let currentPeriod: 'AM' | 'PM' = 'AM';

    if (currentTime) {
      const parts = currentTime.split(' ');
      const timeParts = parts[0].split(':');
      currentHour = parseInt(timeParts[0], 10) || 12;
      currentMinute = parseInt(timeParts[1], 10) || 0;
      if (parts[1]) {
        currentPeriod = parts[1] as 'AM' | 'PM';
      } else {
        currentPeriod = currentHour >= 12 ? 'PM' : 'AM';
        currentHour = currentHour % 12 || 12;
      }
    }

    const dialogRef = this.dialog.open(TimePickerDialogComponent, {
      width: '340px',
      maxWidth: '95vw',
      panelClass: 'custom-time-picker-dialog',
      data: { title, currentHour, currentMinute, currentPeriod },
    });

    dialogRef.afterClosed().subscribe((result) => {
      if (result && result.formatted) {
        callback(result.formatted);
      }
    });
  }

  private normalizeTimeValue(value: string | null): string | null {
    if (!value) return null;

    if (value.includes('AM') || value.includes('PM')) {
      const parts = value.trim().split(/\s+/);
      const timeParts = parts[0].split(':');

      let hour = parseInt(timeParts[0], 10);
      const minute = parseInt(timeParts[1] ?? '0', 10);
      const period = parts[1]?.toUpperCase();

      if (period === 'PM' && hour !== 12) hour += 12;
      if (period === 'AM' && hour === 12) hour = 0;

      return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00`;
    }

    const timeParts = value.split(':');
    const hour = String(timeParts[0]).padStart(2, '0');
    const minute = String(timeParts[1] ?? '0').padStart(2, '0');
    const second = String(timeParts[2] ?? '0').padStart(2, '0');

    return `${hour}:${minute}:${second}`;
  }

  // Document Upload Helpers (In Time & Out Time)
  onFileSelected(event: Event, type: 'in' | 'out') {
    const inputElement = event.target as HTMLInputElement;
    const file = inputElement.files?.[0];
    if (!file) return;

    const isImage = file.type.startsWith('image/');
    const isPdf = file.type === 'application/pdf';
    if (!isImage && !isPdf) {
      this.alertService.error('Invalid File', 'Please upload only Image or PDF files.');
      inputElement.value = '';
      return;
    }

    const blobUrl = URL.createObjectURL(file);

    if (type === 'in') {
      this.revokeBlobUrl(this.inTimeDocUrl());
      this.selectedInTimeFile.set(file);
      this.inTimeDocUrl.set(blobUrl);
      this.inTimeDocName.set(file.name);
    } else {
      this.revokeBlobUrl(this.outTimeDocUrl());
      this.selectedOutTimeFile.set(file);
      this.outTimeDocUrl.set(blobUrl);
      this.outTimeDocName.set(file.name);
    }
  }

  removeFile(type: 'in' | 'out', fileInput?: HTMLInputElement) {
    if (type === 'in') {
      this.selectedInTimeFile.set(null);
      this.revokeBlobUrl(this.inTimeDocUrl());
      this.inTimeDocUrl.set('');
      this.inTimeDocName.set('');
    } else {
      this.selectedOutTimeFile.set(null);
      this.revokeBlobUrl(this.outTimeDocUrl());
      this.outTimeDocUrl.set('');
      this.outTimeDocName.set('');
    }
    if (fileInput) {
      fileInput.value = '';
    }
  }

  openDocument(type: 'in' | 'out') {
    const url = type === 'in' ? this.inTimeDocUrl() : this.outTimeDocUrl();
    const name = type === 'in' ? this.inTimeDocName() : this.outTimeDocName();
    if (!url || !name) return;

    this.documentModal.open({
      url,
      documentName: name,
      extension: name.split('.').pop()?.toLowerCase() || '',
      downloadAccess: true,
    });
  }

  private revokeBlobUrl(url: string) {
    if (url.startsWith('blob:')) {
      URL.revokeObjectURL(url);
    }
  }

  onCancel() {
    this.dialogRef.close(false);
  }

  onSubmit() {
    this.attendanceForm().markAsTouched();
    if (!this.attendanceForm().valid()) {
      return;
    }

    const data = this.formModel();
    const formData = new FormData();
    formData.append('employeeId', data.employeeId);

    const formattedDate = this.datePipe.transform(data.attendanceDate, 'yyyy-MM-dd');
    if (formattedDate) {
      formData.append('attendanceDate', formattedDate);
    }

    const actualInTime = this.normalizeTimeValue(data.inTime);
    const actualOutTime = this.normalizeTimeValue(data.outTime);
    if (actualInTime) formData.append('actualInTime', actualInTime);
    if (actualOutTime) formData.append('actualOutTime', actualOutTime);

    if (this.selectedInTimeFile()) {
      formData.append('startMileagePhoto', this.selectedInTimeFile() as Blob);
    }
    if (this.selectedOutTimeFile()) {
      formData.append('endMileagePhoto', this.selectedOutTimeFile() as Blob);
    }

    this.alertService
      .confirm(
        'Confirmation',
        'Are you sure you want to submit? Once submitted, you will not be able to make any changes.',
      )
      .then((result: any) => {
        if (result.isConfirmed) {
          this.attendanceService.applyAttendanceForOthers(formData).subscribe({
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
