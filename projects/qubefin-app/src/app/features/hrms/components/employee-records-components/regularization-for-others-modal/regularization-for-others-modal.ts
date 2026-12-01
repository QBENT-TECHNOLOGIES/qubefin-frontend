import { CommonModule, DatePipe } from '@angular/common';
import { Component, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { form, FormField, readonly, required, schema, Schema } from '@angular/forms/signals';
import {
  MatAutocompleteModule,
  MatAutocompleteSelectedEvent,
} from '@angular/material/autocomplete';
import { MatButtonModule } from '@angular/material/button';
import { MatChipsModule } from '@angular/material/chips';
import { DateAdapter, provideNativeDateAdapter } from '@angular/material/core';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatDialog, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatListModule } from '@angular/material/list';
import { MatRadioModule } from '@angular/material/radio';
import { MatSelectModule } from '@angular/material/select';
import { LucideDynamicIcon } from '@lucide/angular';
import { debounceTime, distinctUntilChanged, Subject, switchMap } from 'rxjs';
import { AlertService, DocumentModalService, TimePickerDialogComponent } from 'qubefin-core';

import { IRegularizationForm } from '../../../models/attendance-regularization';
import { EmployeeSearchByText } from '../../../models/employee-search-by-text';
import { AttendanceService } from '../../../services/attendance-service';
import { EmployeeService } from '../../../services/employee-service';
import { AttendanceRegularizationsStore } from '../../../stores/attendance-regularizations-store';

interface IRegularizationForOthersForm extends IRegularizationForm {
  employeeId: string;
}

@Component({
  selector: 'qfin-regularization-for-others-modal',
  imports: [
    CommonModule,
    FormsModule,
    MatDialogModule,
    MatAutocompleteModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatDatepickerModule,
    MatButtonModule,
    LucideDynamicIcon,
    MatIconModule,
    FormField,
    MatChipsModule,
    MatListModule,
    MatRadioModule,
  ],
  providers: [provideNativeDateAdapter(), DatePipe],
  templateUrl: './regularization-for-others-modal.html',
  styles: ``,
})
export class RegularizationForOthersModal {
  readonly dialogRef = inject(MatDialogRef<RegularizationForOthersModal>);
  private readonly alertService = inject(AlertService);
  private readonly attendanceService = inject(AttendanceService);
  private readonly employeeService = inject(EmployeeService);
  readonly documentModal = inject(DocumentModalService);
  private readonly dialog = inject(MatDialog);
  private readonly dateAdapter = inject(DateAdapter<Date>);
  private readonly datePipe = inject(DatePipe);
  private readonly store = inject(AttendanceRegularizationsStore);

  // Employee Searchable Dropdown
  readonly employeeOptions = signal<EmployeeSearchByText[]>([]);
  readonly employeeSearchText = signal('');
  private readonly employeeSearch$ = new Subject<{ searchText: string }>();

  readonly regularizationTypes = signal<string[]>(['ATTENDANCE', 'ONDUTY']);
  readonly timeSelectionMode = signal<'inTime' | 'outTime' | 'both'>('both');

  readonly formModel = signal<IRegularizationForOthersForm>({
    employeeId: '',
    regularizationType: '',
    reason: '',
    regularizationDates: [],
    actualInTime: null,
    actualOutTime: null,
    remarks: '',
  });

  protected readonly formSchema: Schema<IRegularizationForOthersForm> = schema((path) => {
    required(path.employeeId, { message: 'Employee is required' });
    required(path.regularizationType, { message: 'Regularization Type is required' });
    required(path.regularizationDates, { message: 'At least one date is required' });
    readonly(path.regularizationDates, { when: () => true });

    required(path.reason, {
      message: 'Reason is required',
      when: () => this.formModel().regularizationType === 'ATTENDANCE',
    });

    required(path.actualInTime, {
      message: 'In Time is required',
      when: () =>
        this.formModel().regularizationType === 'ATTENDANCE' &&
        (this.timeSelectionMode() === 'inTime' || this.timeSelectionMode() === 'both'),
    });
    required(path.actualOutTime, {
      message: 'Out Time is required',
      when: () =>
        this.formModel().regularizationType === 'ATTENDANCE' &&
        (this.timeSelectionMode() === 'outTime' || this.timeSelectionMode() === 'both'),
    });
  });

  public maxDate = new Date();
  public minDate = new Date();
  protected readonly applyForm = form(this.formModel, this.formSchema);

  protected readonly selectedFile = signal<File | null>(null);
  public readonly documentUrl = signal<string>('');
  public readonly documentName = signal<string>('');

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

    effect(() => {
      const today = new Date();
      const lastWorkingDay = this.store.lastWorkingDay();

      this.maxDate =
        lastWorkingDay && new Date(lastWorkingDay).toDateString() === today.toDateString()
          ? today
          : new Date(today.setDate(today.getDate() - 1));
    });

    effect(() => {
      const today = new Date();
      const firstDateOfCurrentMonth = new Date(
        new Date().getFullYear(),
        new Date().getMonth() - 2,
        1,
      );

      this.minDate =
        this.applyForm.regularizationType().value() === 'ATTENDANCE'
          ? firstDateOfCurrentMonth
          : today;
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

  updateType(regularizationType: string) {
    this.formModel.update((m) => ({
      ...m,
      regularizationType,
      regularizationDates: [],
      reason: '',
      actualInTime: null,
      actualOutTime: null,
    }));
  }

  onDateSelected(event: any, inputElement: HTMLInputElement) {
    const selectedDate = event.value;
    if (!selectedDate) return;

    this.formModel.update((m) => {
      if (m.regularizationType === 'ATTENDANCE') {
        return { ...m, regularizationDates: [selectedDate] };
      } else {
        const exists = m.regularizationDates.some((d) => d.getTime() === selectedDate.getTime());
        if (!exists) {
          return { ...m, regularizationDates: [...m.regularizationDates, selectedDate] };
        }
        return m;
      }
    });

    inputElement.value = '';
  }

  removeDate(index: number) {
    this.formModel.update((m) => {
      const newDates = [...m.regularizationDates];
      newDates.splice(index, 1);
      return { ...m, regularizationDates: newDates };
    });
  }

  onFileSelected(event: Event) {
    const inputElement = event.target as HTMLInputElement;
    const file = inputElement.files?.[0];

    if (file) {
      const isImage = file.type.startsWith('image/');
      const isPdf = file.type === 'application/pdf';
      if (!isImage && !isPdf) {
        this.alertService.error('Invalid File', 'Please upload only Image or PDF files.');
        inputElement.value = '';
        return;
      }
      this.selectedFile.set(file);
      this.documentUrl.set(URL.createObjectURL(file));
      this.documentName.set(file.name);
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

  removeFile() {
    this.selectedFile.set(null);
    if (this.documentUrl().startsWith('blob:')) {
      URL.revokeObjectURL(this.documentUrl());
    }
    this.documentUrl.set('');
    this.documentName.set('');
  }

  onCancel() {
    this.dialogRef.close(false);
  }

  onTimeSelectionModeChange(mode: 'inTime' | 'outTime' | 'both') {
    this.timeSelectionMode.set(mode);
    if (mode === 'inTime') {
      this.formModel.update((m) => ({ ...m, actualOutTime: null }));
    } else if (mode === 'outTime') {
      this.formModel.update((m) => ({ ...m, actualInTime: null }));
    }
  }

  readonly isInTimeDisabled = computed(() => this.timeSelectionMode() === 'outTime');
  readonly isOutTimeDisabled = computed(() => this.timeSelectionMode() === 'inTime');

  readonly reasons = computed(() => {
    const list = this.store.utilities();
    return list.length > 0 ? list.filter((m: any) => m.sysKey === 'REGULARIZATION') : [];
  });

  private normalizeTimeValue(value: string | Date | null): string | null {
    if (!value) return null;

    if (typeof value === 'string') {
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

    return this.datePipe.transform(value, 'HH:mm:ss') ?? null;
  }

  openInTimePicker() {
    if (this.isInTimeDisabled()) return;
    this.openTimePicker('In Time', this.formModel().actualInTime as string, (time: string) => {
      this.formModel.update((m) => ({ ...m, actualInTime: time }));
    });
  }

  openOutTimePicker() {
    if (this.isOutTimeDisabled()) return;
    this.openTimePicker('Out Time', this.formModel().actualOutTime as string, (time: string) => {
      this.formModel.update((m) => ({ ...m, actualOutTime: time }));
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

  onSubmit() {
    this.applyForm().markAsTouched();
    if (!this.applyForm().valid()) {
      return;
    }

    const data = this.formModel();
    if (!data.regularizationDates || data.regularizationDates.length === 0) {
      this.alertService.warning('Warning', 'Please select at least one date from the calendar.');
      return;
    }

    const formData = new FormData();
    formData.append('employeeId', data.employeeId);
    formData.append('regularizationType', data.regularizationType);
    if (data.reason) {
      formData.append('reason', data.reason);
    }
    data.regularizationDates.forEach((d) => {
      const formatted = this.datePipe.transform(d, 'yyyy-MM-dd');
      if (formatted) {
        formData.append('regularizationDates', formatted);
      }
    });

    const actualInTime = this.normalizeTimeValue(data.actualInTime);
    const actualOutTime = this.normalizeTimeValue(data.actualOutTime);

    if (actualInTime) formData.append('actualInTime', actualInTime);
    if (actualOutTime) formData.append('actualOutTime', actualOutTime);
    if (this.selectedFile()) formData.append('attachment', this.selectedFile() as Blob);
    if (data.remarks) formData.append('remarks', data.remarks);

    this.alertService
      .confirm(
        'Confirmation',
        'Do you want to apply regularization for this employee?',
        'Yes',
        'No',
      )
      .then((result: any) => {
        if (result.isConfirmed) {
          this.attendanceService.applyRegularizationForOthers(formData).subscribe({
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
