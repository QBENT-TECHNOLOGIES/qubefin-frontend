import { DatePipe, NgClass } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatTableModule } from '@angular/material/table';
import { Router } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { ApplicationDetails } from '../../components/business-sourcing/application-details/application-details';
import { ApplicationStatus, ILoanApplicationRow } from '../../models/loan-lead';
import { LoanLeadService } from '../../services/loan-lead-service';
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

type Tab = 'All' | ApplicationStatus;

// Loan Applications: every application with its stage, in the same layout as the Business Sourcing member list.
// A row opens the 7-step Application details (read-only). MOCK: LoanLeadService (applications submitted from the
// Application details step in this session come first).
@Component({
  selector: 'qfin-loan-applications',
  imports: [NgClass, DatePipe, MatTableModule, MatPaginatorModule, LucideDynamicIcon, ApplicationDetails],
  templateUrl: './loan-applications.html',
})
export class LoanApplicationsPage {
  private readonly service = inject(LoanLeadService);
  private readonly router = inject(Router);

  readonly inr = inr;
  readonly initials = initials;
  readonly toneOf = toneOf;
  readonly statusCss = STATUS_CSS;
  readonly columns = ['sl', 'applicant', 'coApplicant', 'group', 'amount', 'appliedOn', 'stage', 'status', 'action'];
  readonly tabs: { key: Tab; label: string; icon: string }[] = [
    { key: 'All', label: 'All', icon: 'users' },
    { key: 'Draft', label: 'Draft', icon: 'pencil' },
    { key: 'Submitted', label: 'Submitted', icon: 'send' },
    { key: 'Approved', label: 'Approved', icon: 'shield-check' },
    { key: 'Disbursed', label: 'Disbursed', icon: 'hand-coins' },
    { key: 'Rejected', label: 'Rejected', icon: 'circle-x' },
    { key: 'Cancelled', label: 'Cancelled', icon: 'x' },
  ];

  private readonly resource = rxResource({ stream: () => this.service.getApplications() });
  readonly loading = computed(() => this.resource.isLoading());
  readonly tab = signal<Tab>('All');
  readonly search = signal('');
  readonly pageIndex = signal(0);
  readonly pageSize = signal(10);
  // The application open in the details view.
  readonly selected = signal<ILoanApplicationRow | null>(null);

  readonly all = computed(() => this.resource.value() ?? []);
  readonly filtered = computed(() => {
    const s = this.search().trim().toLowerCase();
    return this.all().filter(
      (a) =>
        (this.tab() === 'All' || a.status === this.tab()) &&
        (!s || a.applicationNo.toLowerCase().includes(s) || a.memberName.toLowerCase().includes(s) || a.groupName.toLowerCase().includes(s)),
    );
  });
  readonly paged = computed(() => this.filtered().slice(this.pageIndex() * this.pageSize(), (this.pageIndex() + 1) * this.pageSize()));

  readonly approvedCount = computed(() => this.count('Approved') + this.count('Disbursed'));
  readonly pendingCount = computed(() => this.count('Draft') + this.count('Submitted'));
  readonly percent = computed(() => (this.all().length ? Math.round((this.approvedCount() / this.all().length) * 100) : 0));

  protected count(tab: Tab) {
    return tab === 'All' ? this.all().length : this.all().filter((a) => a.status === tab).length;
  }

  protected setTab(tab: Tab) {
    this.tab.set(tab);
    this.pageIndex.set(0);
  }

  protected setSearch(text: string) {
    this.search.set(text);
    this.pageIndex.set(0);
  }

  protected onPage(e: PageEvent) {
    this.pageIndex.set(e.pageIndex);
    this.pageSize.set(e.pageSize);
  }

  protected statusOf(a: ILoanApplicationRow) {
    return STATUS_CSS[a.status];
  }

  protected close() {
    this.router.navigate(['/secure/loan/business-sourcing']);
  }
}
