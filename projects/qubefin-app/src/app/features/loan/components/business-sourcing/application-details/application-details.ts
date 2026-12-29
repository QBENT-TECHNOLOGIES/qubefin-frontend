import { DatePipe, NgClass } from '@angular/common';
import { Component, computed, inject, input, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { LucideDynamicIcon } from '@lucide/angular';
import { AlertService } from 'qubefin-core';
import { LOAN_LEAD_STEPS } from '../../../models/business-sourcing';
import { ILoanApplicationRow } from '../../../models/loan-lead';
import { LoanLeadService } from '../../../services/loan-lead-service';
import { BusinessSourcingStore } from '../../../stores/business-sourcing-store';
import { estimateLoan, inr } from '../../../utils/loan-lead-utils';
import { KycBank } from '../kyc-bank/kyc-bank';
import { SourcingStepper } from '../sourcing-stepper/sourcing-stepper';

// Last step of the workspace: the 7-step application details (Basic, Loan, Co-applicant, Bank, Income, Visit, Submit).
// The bank account verification (penny drop) lives here, as step 4. Everything but the bank step reads what the
// earlier steps saved; co-applicant, nominee and the house visit are MOCK (LoanLeadService).
@Component({
  selector: 'qfin-application-details',
  imports: [NgClass, DatePipe, LucideDynamicIcon, SourcingStepper, KycBank],
  templateUrl: './application-details.html',
})
export class ApplicationDetails {
  readonly store = inject(BusinessSourcingStore);
  private readonly service = inject(LoanLeadService);
  private readonly alertService = inject(AlertService);

  readonly inr = inr;
  readonly steps = LOAN_LEAD_STEPS;
  readonly step = signal(0);
  readonly confirmed = signal(false);
  readonly submitting = signal(false);

  // Set when opened from the Loan Applications list: the wizard then shows that application, read-only.
  readonly application = input<ILoanApplicationRow | null>(null);
  readonly readOnly = computed(() => !!this.application());
  readonly canSubmit = computed(() => this.application()?.awaitingMe ?? true);

  private readonly detailResource = rxResource({
    params: () => this.application() ?? undefined,
    stream: ({ params }) => this.service.getApplicationDetail(params),
  });
  private readonly detail = computed(() => (this.readOnly() ? this.detailResource.value() : undefined));

  readonly memberId = computed(() => this.store.selectedMemberId());
  readonly member = computed(() => (this.readOnly() ? this.detail()?.member : this.store.kycStatus()));
  readonly requirement = computed(() => (this.readOnly() ? this.detail()?.requirement : this.store.loanRequirements()[this.memberId()]));
  readonly income = computed(() => (this.readOnly() ? this.detail()?.income : this.store.incomeExpenses()[this.memberId()]));
  readonly cic = computed(() => (this.readOnly() ? this.detail()?.cic : this.store.cicResults()[this.memberId()]));
  readonly bank = computed(() => (this.readOnly() ? this.detail()?.bank : this.store.kycStatus()?.bankAccount) ?? null);
  readonly submittedNo = computed(() => this.store.submittedApplications()[this.memberId()]);

  private readonly extrasResource = rxResource({ stream: () => this.service.getApplicationExtras() });
  readonly extras = computed(() => (this.readOnly() ? this.detail()?.extras : this.extrasResource.value()));

  readonly estimate = computed(() => estimateLoan(this.requirement(), this.requirement()?.loanAmount ?? null, this.requirement()?.tenureMonths ?? null));

  // What the Submit step lists, each with the step to open for a change.
  readonly checklist = computed(() => {
    const r = this.requirement();
    const i = this.income();
    const b = this.bank();
    const e = this.extras();
    return [
      { label: 'Basic', text: `${this.member()?.fullName ?? ''} · KYC verified`, icon: 'user', step: 0, done: true },
      { label: 'Loan', text: r ? `₹${inr(r.loanAmount)} · ${r.tenureMonths} months · ${r.interestRate}%` : 'Not filled', icon: 'hand-coins', step: 1, done: !!r },
      { label: 'Co-applicant', text: e ? `${e.coApplicant.name} · ${e.nominee.name}` : '…', icon: 'users', step: 2, done: !!e },
      { label: 'Bank', text: b?.isVerified ? `${b.maskedAccountNumber} · penny drop done` : 'Not verified', icon: 'landmark', step: 3, done: !!b?.isVerified },
      { label: 'Income & expense', text: i ? `Income ₹${inr(i.totalIncome)} · FOIR ${i.foirPercent}%` : 'Not filled', icon: 'wallet', step: 4, done: !!i },
      { label: 'House visit', text: e ? `${e.houseVisit.visitedOn.slice(0, 10)} · Recommended` : '…', icon: 'house', step: 5, done: !!e },
    ];
  });
  readonly allDone = computed(() => this.checklist().every((c) => c.done));

  protected go(index: number) {
    this.step.set(Math.max(0, Math.min(index, this.steps.length - 1)));
  }

  protected next() {
    this.go(this.step() + 1);
  }

  protected previous() {
    this.go(this.step() - 1);
  }

  protected submit() {
    if (this.application()) {
      this.alertService.warning('Warning', 'Submitting a pending application is not connected to the server yet.');
      return;
    }
    const m = this.member();
    const r = this.requirement();
    const e = this.extras();
    if (!m || !r || !e || !this.allDone() || !this.confirmed()) {
      this.alertService.warning('Warning', 'Complete every step and confirm the details first.');
      return;
    }
    this.submitting.set(true);
    this.service
      .submitApplication({
        applicationNo: r.applicationNo,
        memberName: m.fullName,
        coApplicant: e.coApplicant.name,
        groupName: m.groupName ?? '—',
        groupCode: m.groupCode ?? '',
        amount: r.loanAmount,
        appliedOn: new Date().toISOString(),
        status: 'Submitted',
        awaitingMe: false,
        stage: 1,
        stageLabel: 'Submit',
        note: 'Awaiting approval',
      })
      .subscribe({
        next: () => {
          this.submitting.set(false);
          this.store.markSubmitted(this.memberId(), r.applicationNo);
          this.alertService.success('Success', `Application ${r.applicationNo} submitted`);
        },
        error: () => this.submitting.set(false),
      });
  }
}
