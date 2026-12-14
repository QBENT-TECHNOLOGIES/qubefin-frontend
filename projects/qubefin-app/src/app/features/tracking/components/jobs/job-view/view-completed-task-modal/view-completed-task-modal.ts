import { CommonModule, DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatTooltipModule } from '@angular/material/tooltip';
import { LucideDynamicIcon } from '@lucide/angular';
import { DocumentModalService } from 'qubefin-core';
import { forkJoin } from 'rxjs';
import { GeoPoint } from '../../../../models/geo';
import { EwsLookups, JobTask, TaskEwsResponse } from '../../../../models/job';
import { JobService } from '../../../../services/job-service';
import { googleMapsLink } from '../../../../utils/geo-utils';

export interface ViewCompletedTaskModalData {
  jobId: string;
  task: JobTask;
}

type PaymentMode = 'Paid' | 'Partial' | 'NotPaid' | null;

const sameText = (a?: string | null, b?: string | null) =>
  !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase();

@Component({
  selector: 'qfin-view-completed-task-modal',
  imports: [CommonModule, DatePipe, MatDialogModule, MatTooltipModule, LucideDynamicIcon],
  templateUrl: './view-completed-task-modal.html',
  styles: ``,
})
export class ViewCompletedTaskModal {
  readonly dialogRef = inject(MatDialogRef<ViewCompletedTaskModal>);
  readonly data = inject<ViewCompletedTaskModalData>(MAT_DIALOG_DATA);
  private readonly jobService = inject(JobService);
  private readonly documentModal = inject(DocumentModalService);

  readonly loading = signal(true);
  readonly error = signal(false);
  readonly lookups = signal<EwsLookups | null>(null);
  readonly ews = signal<TaskEwsResponse | null>(null);

  readonly hasSaved = computed(() => !!this.ews()?.saved);

  readonly riskCategoryName = computed(() => {
    const raw = this.ews()?.saved?.riskCategory;
    if (!raw) return '—';
    const match = (this.lookups()?.riskCategories ?? []).find((c) => sameText(c.name, raw));
    return match?.name ?? raw;
  });

  readonly keyIndicatorName = computed(() => {
    const s = this.ews()?.saved;
    if (!s) return '—';
    const all = (this.lookups()?.riskCategories ?? []).flatMap((c) => c.keyIndicators);
    return all.find((i) => sameText(i.id, s.keyIndicatorId))?.name || s.keyIndicator || '—';
  });

  readonly recommendationName = computed(() => {
    const s = this.ews()?.saved;
    if (!s) return '—';
    const list = this.lookups()?.recommendations ?? [];
    return list.find((r) => sameText(r.id, s.recommendationId))?.name || s.recommendation || '—';
  });

  readonly followUpFrequencyName = computed(() => {
    const raw = this.ews()?.saved?.followUpFrequency;
    if (!raw) return '—';
    return (this.lookups()?.followUpFrequencies ?? []).find((f) => sameText(f, raw)) ?? raw;
  });

  readonly borrowerConditionName = computed(() => {
    const raw = this.ews()?.saved?.borrowerCondition;
    if (!raw) return '—';
    return (this.lookups()?.borrowerConditions ?? []).find((c) => sameText(c, raw)) ?? raw;
  });

  readonly ewsScore = computed(() => this.ews()?.saved?.score ?? 0);

  readonly scoreBadgeClass = computed(() => {
    const score = this.ewsScore();
    if (score >= 4) return 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300';
    if (score >= 2) return 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300';
    return 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300';
  });

  readonly responsibleOfficerDisplay = computed(() => {
    const officer = this.ews()?.saved?.responsibleOfficer ?? this.ews()?.employee;
    if (!officer) return '—';
    const codePart = officer.code ? ` (${officer.code})` : '';
    const desigPart = officer.designation ? ` · ${officer.designation}` : '';
    return `${officer.name}${codePart}${desigPart}`;
  });

  readonly visitDate = computed<string | null>(
    () => this.ews()?.saved?.visitDate ?? this.data.task?.taskCompletedOn ?? null,
  );

  readonly memberAvailable = computed<boolean | null>(() => {
    const od = this.data.task?.odOutcome as any;
    if (!od) return null;
    if (typeof od.isOdMemberAvailable === 'boolean') return od.isOdMemberAvailable;
    if (typeof od.memberAvailable === 'boolean') return od.memberAvailable;
    return null;
  });

  readonly paymentMode = computed<PaymentMode>(() => {
    const od = this.data.task?.odOutcome as any;
    if (od?.paymentStatus) {
      const normalized = String(od.paymentStatus).toLowerCase().replace(/\s+/g, '');
      if (normalized === 'paid') return 'Paid';
      if (normalized === 'partial' || normalized === 'partialpaid') return 'Partial';
      if (normalized === 'notpaid') return 'NotPaid';
    }
    const recovered = this.amountRecovered();
    if (recovered != null && recovered > 0) return 'Paid';
    if (typeof od?.isEmireceived === 'boolean') return od.isEmireceived ? 'Paid' : 'NotPaid';
    if (typeof od?.paid === 'boolean') return od.paid ? 'Paid' : 'NotPaid';
    return null;
  });

  readonly amountRecovered = computed<number | null>(() => {
    const savedAmt = this.ews()?.saved?.amountRecovered;
    if (savedAmt != null) return savedAmt;
    const od = this.data.task?.odOutcome as any;
    return od?.receivedAmount ?? od?.amountCollected ?? null;
  });

  readonly nextFollowUpDate = computed<string | null>(() => {
    const od = this.data.task?.odOutcome as any;
    return this.ews()?.saved?.nextFollowUpDate ?? od?.odptpdate ?? od?.ptpDate ?? null;
  });

  readonly visitComments = computed<string>(() => {
    return this.ews()?.saved?.comments || this.data.task?.remarks || '—';
  });

  readonly photoUrl = computed<string>(() => {
    const savedUrl = this.ews()?.saved?.photoUrl ?? '';
    const verificationUrl = this.data.task?.verification?.photoUrl ?? '';
    if (savedUrl.startsWith('http')) return savedUrl;
    if (verificationUrl.startsWith('http')) return verificationUrl;
    return '';
  });

  viewPhoto() {
    const url = this.photoUrl();
    if (!url) return;

    const name = url.split('?')[0].split('/').pop() || 'Visit Photo.jpg';

    this.documentModal.open({
      url,
      documentName: name,
      extension: name.split('.').pop()?.toLowerCase() || 'jpg',
      downloadAccess: true,
    });
  }

  readonly visitLocation = computed<GeoPoint | null>(() => {
    const v = this.data.task?.verification as any;
    return (
      v?.completedLocation ??
      v?.completionLocation ??
      this.ews()?.targetLocation ??
      this.data.task?.target?.targetLocation ??
      null
    );
  });

  constructor() {
    this.loadData();
  }

  private loadData() {
    this.loading.set(true);
    this.error.set(false);

    forkJoin({
      lookups: this.jobService.getEwsLookups(),
      ews: this.jobService.getTaskEws(this.data.jobId, this.data.task.id),
    }).subscribe({
      next: ({ lookups, ews }) => {
        this.lookups.set(lookups);
        this.ews.set(ews);
        this.loading.set(false);
      },
      error: () => {
        this.error.set(true);
        this.loading.set(false);
      },
    });
  }

  formatInr(amount: number | null | undefined): string {
    if (amount == null) return '—';
    return `₹${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(amount)}`;
  }

  viewLocation() {
    const loc = this.visitLocation();
    if (!loc) return;
    window.open(googleMapsLink(loc), '_blank', 'noopener,noreferrer');
  }

  onClose() {
    this.dialogRef.close();
  }
}
