import { DatePipe, NgClass } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatSelectModule } from '@angular/material/select';
import { MatTableModule } from '@angular/material/table';
import { LucideDynamicIcon } from '@lucide/angular';
import { ApiPaths } from 'qubefin-core';
import { TrkSelectSearch, matchesWords } from '../../../tracking/components/shared/select-search/trk-select-search';
import { BranchOption } from '../../../tracking/stores/geo-tag-store';
import { ApplicationDetails } from '../../components/business-sourcing/application-details/application-details';
import { ApplicationStatus, ApplicationTab, ILoanApplicationRow } from '../../models/loan-lead';
import { LoanApplicationService } from '../../services/loanApplication.service';
import { initials, toneOf } from '../../utils/business-sourcing-utils';
import { inr } from '../../utils/loan-lead-utils';

const STATUS_CSS: Record<ApplicationStatus, { css: string; dot: string }> = {
  Draft: { css: 'bg-slate-500/10 text-slate-600 dark:text-slate-300', dot: 'bg-slate-400' },
  Submitted: { css: 'bg-violet-500/10 text-violet-700 dark:text-violet-300', dot: 'bg-violet-500' },
  Approved: { css: 'bg-green-500/10 text-green-700 dark:text-green-400', dot: 'bg-green-600' },
  Disbursed: { css: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400', dot: 'bg-emerald-600' },
  Rejected: { css: 'bg-red-500/10 text-red-600 dark:text-red-400', dot: 'bg-red-500' },
  Cancelled: { css: 'bg-slate-500/10 text-slate-500', dot: 'bg-slate-400' },
};

const shortAmount = (value: number) =>
  value >= 1e7 ? `${+(value / 1e7).toFixed(2)} Cr` : value >= 1e5 ? `${+(value / 1e5).toFixed(2)} L` : inr(value);

@Component({
  selector: 'qfin-loan-applications',
  imports: [
    NgClass,
    DatePipe,
    MatTableModule,
    MatPaginatorModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    LucideDynamicIcon,
    TrkSelectSearch,
    ApplicationDetails,
  ],
  templateUrl: './loan-applications.html',
})
export class LoanApplicationsPage {
  private readonly service = inject(LoanApplicationService);

  readonly inr = inr;
  readonly initials = initials;
  readonly toneOf = toneOf;
  readonly statusCss = STATUS_CSS;
  readonly columns = ['sl', 'applicant', 'coApplicant', 'group', 'product', 'amount', 'appliedOn', 'stage', 'status', 'action'];
  readonly tabs: { key: ApplicationTab; label: string; icon: string }[] = [
    { key: 'Pending', label: 'Pending', icon: 'clock' },
    { key: 'Submitted', label: 'Submitted', icon: 'send' },
    { key: 'Disbursed', label: 'Disbursed', icon: 'hand-coins' },
    { key: 'Rejected', label: 'Rejected', icon: 'circle-x' },
  ];

  readonly tab = signal<ApplicationTab>('Pending');
  readonly search = signal('');
  readonly branchId = signal<string | null>(null);
  readonly branchQuery = signal('');
  readonly pageIndex = signal(0);
  readonly pageSize = signal(10);
  // The application open in the details view.
  readonly selected = signal<ILoanApplicationRow | null>(null);
  private searchTimer?: ReturnType<typeof setTimeout>;

  private readonly listResource = rxResource({
    params: () => ({
      status: this.tab(),
      organizationUnitId: this.branchId(),
      searchText: this.search().trim(),
      sortOn: 'applicationDate',
      sortDirection: 'desc',
      pageIndex: this.pageIndex(),
      pageSize: this.pageSize(),
    }),
    stream: ({ params }) => this.service.search(params),
  });
  private readonly list = computed(() => (this.listResource.hasValue() ? this.listResource.value() : undefined));
  readonly rows = computed(() => this.list()?.rows ?? []);
  readonly totalRecords = computed(() => this.list()?.totalRecords ?? 0);
  readonly loading = computed(() => this.listResource.isLoading());
  readonly failed = computed(() => !!this.listResource.error());

  private readonly summaryResource = rxResource({
    params: () => ({ organizationUnitId: this.branchId() }),
    stream: ({ params }) => this.service.getSummary(params.organizationUnitId),
  });
  readonly summary = computed(() => (this.summaryResource.hasValue() ? this.summaryResource.value() : undefined));
  readonly amount = computed(() => shortAmount(this.summary()?.totalAmount ?? 0));

  private readonly branchesResource = httpResource<BranchOption[]>(() => `${ApiPaths.TRACKING}/user-wise-branches`);
  readonly branches = computed(() => (this.branchesResource.hasValue() ? (this.branchesResource.value() ?? []) : []));
  readonly branchesLoading = computed(() => this.branchesResource.isLoading());
  readonly branchOptions = computed(() => this.branches().filter((b) => matchesWords(this.branchQuery(), b.name, b.code)));

  protected count(tab: ApplicationTab) {
    const s = this.summary();
    const counts = { Pending: s?.pendingCount, Submitted: s?.submittedCount, Disbursed: s?.disbursedCount, Rejected: s?.rejectedCount };
    return counts[tab] ?? 0;
  }

  protected stages(count: number | undefined) {
    return Array.from({ length: count ?? 0 }, (_, i) => i + 1);
  }

  protected setTab(tab: ApplicationTab) {
    this.tab.set(tab);
    this.pageIndex.set(0);
  }

  protected setSearch(text: string) {
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => {
      this.search.set(text);
      this.pageIndex.set(0);
    }, 400);
  }

  protected setBranch(id: string | null) {
    this.branchId.set(id);
    this.pageIndex.set(0);
  }

  protected onPage(e: PageEvent) {
    this.pageIndex.set(e.pageIndex);
    this.pageSize.set(e.pageSize);
  }

  protected statusOf(a: ILoanApplicationRow) {
    return STATUS_CSS[a.status];
  }
}
