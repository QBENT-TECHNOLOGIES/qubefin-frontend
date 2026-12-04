import { CommonModule, DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  MatAutocompleteModule,
  MatAutocompleteSelectedEvent,
} from '@angular/material/autocomplete';
import { DateAdapter, provideNativeDateAdapter } from '@angular/material/core';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { PageEvent } from '@angular/material/paginator';
import { MatSelectModule } from '@angular/material/select';
import { Sort } from '@angular/material/sort';
import { MatTooltipModule } from '@angular/material/tooltip';
import { LucideDynamicIcon } from '@lucide/angular';
import { debounceTime, distinctUntilChanged, Subject, switchMap } from 'rxjs';
import { AlertService, EMPTY_UUID } from 'qubefin-core';

import { APP_ICONS_MAP } from '../../../../lucide-icons';
import { CompanyStore } from '../../../global/stores/company-store';
import { EmployeeRecordsDetail } from '../../components/employee-records-components/employee-records-detail/employee-records-detail';
import { EmployeeRecordsList } from '../../components/employee-records-components/employee-records-list/employee-records-list';
import { EmployeeSearchByText } from '../../models/employee-search-by-text';
import {
  EmployeeRecordDateMode,
  EmployeeRecordStatusFilter,
  EmployeeRecordTab,
} from '../../models/employee-record';
import { EmployeeService } from '../../services/employee-service';
import { EmployeeRecordsStore } from '../../stores/employee-records-store';
import { ReportService } from '../../../Report/Service/report-service';
import { MatDialog } from '@angular/material/dialog';
import { LeaveForOthersModal } from '../../components/employee-records-components/leave-for-others-modal/leave-for-others-modal';
import { RegularizationForOthersModal } from '../../components/employee-records-components/regularization-for-others-modal/regularization-for-others-modal';
import { AttendanceForOthersModal } from '../../components/employee-records-components/attendance-for-others-modal/attendance-for-others-modal';
import { LeavePrayerForOthersModal } from '../../components/employee-records-components/leave-prayer-for-others-modal/leave-prayer-for-others-modal';
@Component({
  selector: 'qfin-employee-records-component',
  imports: [
    CommonModule,
    FormsModule,
    MatFormFieldModule,
    MatInputModule,
    MatTooltipModule,
    MatAutocompleteModule,
    MatDatepickerModule,
    MatSelectModule,
    LucideDynamicIcon,
    EmployeeRecordsList,
    EmployeeRecordsDetail,
  ],
  providers: [provideNativeDateAdapter(), DatePipe],
  templateUrl: './employee-records-component.html',
  styles: ``,
})
export class EmployeeRecordsComponent {
  public readonly EMPTY_UUID = EMPTY_UUID;
  readonly iconMap = APP_ICONS_MAP;
  private readonly dialog = inject(MatDialog);
  readonly recordsStore = inject(EmployeeRecordsStore);
  readonly companyStore = inject(CompanyStore);
  private readonly employeeService = inject(EmployeeService);
  private readonly dateAdapter = inject(DateAdapter<Date>);
  readonly reportService = inject(ReportService);
  readonly alertService = inject(AlertService);
  private readonly datePipe = inject(DatePipe);

  readonly showFilterArea = signal<boolean>(true);

  readonly fromDate = signal<Date | null>(null);
  readonly toDate = signal<Date | null>(null);

  /** The range in use before the attendance tab forced today, restored on leaving it. */
  private readonly savedRange = signal<{
    from: Date | null;
    to: Date | null;
    mode: EmployeeRecordDateMode;
  } | null>(null);

  readonly employeeOptions = signal<EmployeeSearchByText[]>([]);
  readonly employeeSearchText = signal('');
  readonly selectedEmployee = signal<EmployeeSearchByText | null>(null);
  private readonly employeeSearch$ = new Subject<{ searchText: string }>();

  readonly tabs = this.recordsStore.tabs;
  readonly companies = this.companyStore.companies;

  constructor() {
    this.dateAdapter.setLocale('en-GB');

    this.employeeSearch$
      .pipe(
        debounceTime(250),
        distinctUntilChanged(),
        switchMap((x) => this.employeeService.getEmployeesBySearchText(x)),
      )
      .subscribe((resp: any) => {
        this.employeeOptions.set(resp ?? []);
      });
  }

  readonly rows = this.recordsStore.rows;
  readonly activeTabConfig = this.recordsStore.activeTabConfig;
  readonly statusCounts = this.recordsStore.statusCounts;
  readonly tabCounts = this.recordsStore.tabCounts;

  readonly selectedRecordId = this.recordsStore.selectedRecordId;
  readonly hasSelectedRecord = this.recordsStore.hasSelectedRecord;

  readonly isAttendanceTab = computed(() => this.recordsStore.activeTab() === 'attendance');

  readonly statusChips = computed(() => {
    const counts = this.statusCounts();
    const allowed = this.activeTabConfig().statusFilters;
    const chips = [
      { key: 'all' as EmployeeRecordStatusFilter, label: 'All', count: counts.all },
      { key: 'pending' as EmployeeRecordStatusFilter, label: 'Pending', count: counts.pending },
      { key: 'approved' as EmployeeRecordStatusFilter, label: 'Approved', count: counts.approved },
      { key: 'rejected' as EmployeeRecordStatusFilter, label: 'Rejected', count: counts.rejected },
    ];
    return allowed ? chips.filter((chip) => allowed.includes(chip.key)) : chips;
  });

  readonly isAllTime = computed(() => this.recordsStore.dateMode() === 'all');

  protected onSelectTab(tab: EmployeeRecordTab) {
    const previous = this.recordsStore.activeTab();
    if (previous === tab) return;

    if (tab === 'attendance') {
      // Attendance is one row per employee per day, so it opens on today rather
      // than inheriting a wide range from another tab.
      this.savedRange.set({
        from: this.fromDate(),
        to: this.toDate(),
        mode: this.recordsStore.dateMode(),
      });
      this.applyToday();
    } else if (previous === 'attendance') {
      this.restoreSavedRange();
    }

    this.recordsStore.setActiveTab(tab);
    this.closePanel();
  }

  private applyToday() {
    const today = new Date();
    this.fromDate.set(today);
    this.toDate.set(today);
    this.recordsStore.setDateMode('range');
    this.recordsStore.setDateRange(today, today);
  }

  private restoreSavedRange() {
    const saved = this.savedRange();
    if (!saved) return;

    this.fromDate.set(saved.from);
    this.toDate.set(saved.to);
    this.recordsStore.setDateMode(saved.mode);
    this.recordsStore.setDateRange(saved.from, saved.to);
    this.savedRange.set(null);
  }

  protected onSelectStatus(status: EmployeeRecordStatusFilter) {
    this.recordsStore.setStatusFilter(status);
    this.closePanel();
  }

  protected onSelectDateMode(mode: EmployeeRecordDateMode) {
    this.recordsStore.setDateMode(mode);
  }

  protected onSelectCompany(companyId: string | null) {
    this.recordsStore.setCompanyId(companyId || null);
  }

  protected onView(id: string) {
    this.recordsStore.openDetail(id);
  }

  protected closePanel() {
    this.recordsStore.closeDetail();
  }

  protected toggleFilterArea() {
    this.showFilterArea.update((v) => !v);
  }

  protected searchEmployees(searchText: string) {
    this.employeeSearchText.set(searchText);

    if (!searchText.trim()) {
      this.employeeOptions.set([]);
      this.employeeSearchText.set('');
      this.selectedEmployee.set(null);
      return;
    }

    this.employeeSearch$.next({ searchText });
  }

  protected selectEmployee(event: MatAutocompleteSelectedEvent) {
    const employee = event.option.value as EmployeeSearchByText;
    this.selectedEmployee.set(employee);
    this.employeeSearchText.set(employee.employeeName);
  }

  displayEmployeeName(employee: EmployeeSearchByText | string | null): string {
    if (!employee) return '';
    return typeof employee === 'string' ? employee : employee.employeeName;
  }

  protected applyFilters() {
    this.recordsStore.setEmployeeId(this.selectedEmployee()?.id || null);
    this.recordsStore.setDateRange(this.fromDate(), this.toDate());
    this.closePanel();
  }

  protected resetFilters() {
    this.fromDate.set(null);
    this.toDate.set(null);
    this.selectedEmployee.set(null);
    this.employeeSearchText.set('');
    this.employeeOptions.set([]);
    this.savedRange.set(null);
    this.recordsStore.resetFilters();

    if (this.isAttendanceTab()) {
      this.applyToday();
    }

    this.closePanel();
  }

  protected pageChanged(event: PageEvent) {
    this.recordsStore.setPage(event.pageIndex);
    this.recordsStore.setPageSize(event.pageSize);
  }

  protected onSortChanged(sort: Sort) {
    if (!sort.direction) {
      return;
    }
    this.recordsStore.setSort(sort.active, sort.direction as 'asc' | 'desc');
  }
  protected exportAttendanceHistory() {
    const companyId = this.recordsStore.companyId();

    if (companyId == null) {
      this.alertService.warning('Validation Error', 'Please select a company before exporting.');
      return;
    }
    const payload = {
      companyId,
      fromDate: this.formatDate(this.fromDate()),
      toDate: this.formatDate(this.toDate()),
      searchEmployeeId: this.selectedEmployee()?.id ?? null,
      searchText: '',
      status: this.recordsStore.statusFilter(),
      sortOn: this.recordsStore.sortOn(),
      sortDirection: this.recordsStore.sortDirection(),
      pageIndex: 0,
      pageSize: 1,
    };
    this.alertService
      .confirm('Confirmation', `Do you want to export?`, 'Yes', 'No')
      .then((result) => {
        if (!result.isConfirmed) return;

        this.reportService.exportAttendanceHistory(payload).subscribe({
          next: (blob: Blob) => {
            const downloadUrl = window.URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = downloadUrl;
            link.download = `export_attendance.xlsx`;
            link.click();
            window.URL.revokeObjectURL(downloadUrl);
          },
          error: () => {},
        });
      });
  }

  protected exportLeaveRequest() {
    this.alertService
      .confirm('Confirmation', `Do you want to export?`, 'Yes', 'No')
      .then((result) => {
        if (!result.isConfirmed) return;

        this.reportService.getLeaveRequestReport().subscribe({
          next: (blob: Blob) => {
            const downloadUrl = window.URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = downloadUrl;
            link.download = `leave_request-report.xlsx`;
            link.click();
            window.URL.revokeObjectURL(downloadUrl);
          },
          error: () => {},
        });
      });
  }
  protected exportRegularizationReport() {
    this.alertService
      .confirm('Confirmation', `Do you want to export?`, 'Yes', 'No')
      .then((result) => {
        if (!result.isConfirmed) return;

        this.reportService.getRegularizationReport().subscribe({
          next: (blob: Blob) => {
            const downloadUrl = window.URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = downloadUrl;
            link.download = `regularization-report.xlsx`;
            link.click();
            window.URL.revokeObjectURL(downloadUrl);
          },
          error: () => {},
        });
      });
  }
  protected onExport() {
    switch (this.recordsStore.activeTab()) {
      case 'attendance':
        this.exportAttendanceHistory();
        break;
      case 'leave':
        this.exportLeaveRequest();
        break;
      case 'regularization':
        this.exportRegularizationReport();
        break;
    }
  }
  private formatDate(date: Date | null): string | null {
    return date ? this.datePipe.transform(date, 'yyyy-MM-dd') : null;
  }
  protected onAddForOthers() {
    const activeTab = this.recordsStore.activeTab();

    let modalComponent: any = null;
    if (activeTab === 'leave') {
      modalComponent = LeaveForOthersModal;
    } else if (activeTab === 'regularization') {
      modalComponent = RegularizationForOthersModal;
    } else if (activeTab === 'attendance') {
      modalComponent = AttendanceForOthersModal;
    } else if (activeTab === 'prayer') {
      modalComponent = LeavePrayerForOthersModal;
    }
    if (!modalComponent) return;

    const dialogRef = this.dialog.open(modalComponent, {
      width: '780px',
      maxWidth: '95vw',
      disableClose: true,
      panelClass: 'glass-modal',
    });

    dialogRef.afterClosed().subscribe((saved) => {
      if (saved) {
        this.recordsStore.refreshActive();
      }
    });
  }
}
