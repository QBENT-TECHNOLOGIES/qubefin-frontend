import { CommonModule } from '@angular/common';
import { Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { form, FormField, required, schema, Schema } from '@angular/forms/signals';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatTooltipModule } from '@angular/material/tooltip';
import { LucideDynamicIcon } from '@lucide/angular';
import { EMPTY, Observable } from 'rxjs';
import { AlertService, EMPTY_UUID } from 'qubefin-core';

import { APP_ICONS_MAP } from '../../../../../lucide-icons';
import { EmployeeRecordTab, IEmployeeRecordTabConfig } from '../../../models/employee-record';
import { AttendanceService } from '../../../services/attendance-service';
import { LeavePrayerService } from '../../../services/leave-prayer-service';
import { LeaveRequestService } from '../../../services/leave-request-service';
import { EmployeeRecordsStore } from '../../../stores/employee-records-store';

@Component({
  selector: 'qfin-employee-records-detail',
  imports: [
    CommonModule,
    MatTooltipModule,
    MatFormFieldModule,
    MatInputModule,
    FormField,
    LucideDynamicIcon,
  ],
  templateUrl: './employee-records-detail.html',
  styles: ``,
})
export class EmployeeRecordsDetail {
  public readonly EMPTY_UUID = EMPTY_UUID;
  readonly iconMap = APP_ICONS_MAP;

  private readonly recordsStore = inject(EmployeeRecordsStore);
  private readonly alertService = inject(AlertService);
  private readonly attendanceService = inject(AttendanceService);
  private readonly leavePrayerService = inject(LeavePrayerService);
  private readonly leaveRequestService = inject(LeaveRequestService);

  readonly tabConfig = input.required<IEmployeeRecordTabConfig>();

  readonly closePanel = output<void>();

  readonly detail = this.recordsStore.detail;
  readonly loading = this.recordsStore.detailLoading;
  readonly error = this.recordsStore.detailError;

  private readonly actionAllowedTabs: EmployeeRecordTab[] = ['leave', 'prayer', 'regularization'];

  readonly canTakeDecision = computed(() => {
    const data = this.detail();
    const tabKey = this.tabConfig().key;
    return (
      !!data && this.actionAllowedTabs.includes(tabKey) && data.status?.toLowerCase() === 'pending'
    );
  });

  readonly decisionModel = signal({ remarks: '' });

  protected readonly decisionSchema: Schema<{ remarks: string }> = schema((path) => {
    required(path.remarks, { message: 'Remarks are required' });
  });

  protected readonly decisionForm = form(this.decisionModel, this.decisionSchema);

  constructor() {
    effect(() => {
      this.recordsStore.selectedRecordId();
      this.decisionModel.set({ remarks: '' });
    });
  }

  readonly initials = computed(() => {
    const name = (this.detail()?.employeeName ?? '').trim();
    if (!name) return '—';

    const parts = name.split(/\s+/);
    const first = parts[0]?.[0] ?? '';
    const last = parts.length > 1 ? (parts[parts.length - 1][0] ?? '') : '';

    return `${first}${last}`.toUpperCase();
  });

  protected onClose() {
    this.closePanel.emit();
  }

  protected onSubmitDecision(decision: 'Approved' | 'Rejected') {
    this.decisionForm().markAsTouched();
    const currentRemarks = this.decisionModel().remarks.trim();

    if (!this.decisionForm().valid() || !currentRemarks) {
      this.alertService.warning('Warning', 'Remarks are mandatory.');
      return;
    }

    const recordId = this.recordsStore.selectedRecordId();
    const tabKey = this.tabConfig().key;

    if (!recordId || recordId === EMPTY_UUID) {
      return;
    }

    const payload = {
      id: recordId,
      decision,
      remarks: currentRemarks,
    };

    this.alertService
      .confirm('Confirmation', `You are about to submit the decision as: ${decision}`, 'Yes', 'No')
      .then((result: any) => {
        if (result.isConfirmed) {
          this.submitDecisionRequest(tabKey, payload).subscribe({
            next: (resp: any) => {
              this.alertService.success('Success', resp).then(() => {
                this.decisionModel.set({ remarks: '' });
                this.recordsStore.refreshDetail();
                this.recordsStore.refreshActive();
              });
            },
            error: () => {},
          });
        }
      });
  }

  private submitDecisionRequest(
    tabKey: EmployeeRecordTab,
    payload: { id: string; decision: 'Approved' | 'Rejected'; remarks: string },
  ): Observable<any> {
    switch (tabKey) {
      case 'leave':
        return this.leaveRequestService.leaveActionForOthers({
          leaveRequestId: payload.id,
          isApproved: payload.decision === 'Approved',
          isRejected: payload.decision === 'Rejected',
          remarks: payload.remarks,
        });

      case 'prayer':
        return this.leavePrayerService.leavePrayerActionForOthers({
          leavePrayerId: payload.id,
          isApproved: payload.decision === 'Approved',
          isRejected: payload.decision === 'Rejected',
          remarks: payload.remarks,
        });

      case 'regularization':
        return this.attendanceService.actionRegularizationForOthers(payload);

      default:
        return EMPTY;
    }
  }

  protected getStatusClass(status: string | null | undefined): string {
    switch (status) {
      case 'Approved':
      case 'On Time':
        return 'text-emerald-600 dark:text-emerald-400';

      case 'Rejected':
      case 'MSP':
      case 'Absent':
        return 'text-rose-600 dark:text-rose-400';

      case 'Cancelled':
      case 'Lapsed':
      case 'Not Punched':
        return 'text-slate-600 dark:text-slate-400';

      case 'Pending':
        return 'text-yellow-600 dark:text-yellow-400';

      case 'On Leave':
        return 'text-violet-600 dark:text-violet-400';

      default:
        return 'text-blue-600 dark:text-blue-400';
    }
  }

  protected getStatusPingClass(status: string | null | undefined): string {
    switch (status) {
      case 'Approved':
      case 'On Time':
        return 'bg-emerald-400';

      case 'Rejected':
      case 'MSP':
      case 'Absent':
        return 'bg-rose-400';

      case 'Cancelled':
      case 'Lapsed':
      case 'Not Punched':
        return 'bg-slate-400';

      case 'Pending':
        return 'bg-yellow-400';

      case 'On Leave':
        return 'bg-violet-400';

      default:
        return 'bg-blue-400';
    }
  }

  protected getStatusDotClass(status: string | null | undefined): string {
    switch (status) {
      case 'Approved':
      case 'On Time':
        return 'bg-emerald-500';

      case 'Rejected':
      case 'MSP':
      case 'Absent':
        return 'bg-rose-500';

      case 'Cancelled':
      case 'Lapsed':
      case 'Not Punched':
        return 'bg-slate-500';

      case 'Pending':
        return 'bg-yellow-500';

      case 'On Leave':
        return 'bg-violet-500';

      default:
        return 'bg-blue-500';
    }
  }

  protected isPendingEvent(eventStatus: string | null | undefined): boolean {
    return eventStatus === 'Pending';
  }

  protected getEventIconClass(eventStatus: string | null | undefined): string {
    switch (eventStatus) {
      case 'Rejected':
        return 'bg-rose-500 text-white';

      case 'Pending':
        return 'bg-yellow-500 text-white';

      default:
        return 'bg-primary-500 text-white';
    }
  }

  protected getEventBadgeClass(eventStatus: string | null | undefined): string {
    switch (eventStatus) {
      case 'Rejected':
        return 'bg-rose-100 text-rose-700 dark:bg-rose-300 dark:text-black';

      case 'Pending':
        return 'bg-yellow-100 text-yellow-700 dark:bg-yellow-300 dark:text-black';

      default:
        return 'bg-primary-100 text-primary-700 dark:bg-slate-300 dark:text-black';
    }
  }
}
