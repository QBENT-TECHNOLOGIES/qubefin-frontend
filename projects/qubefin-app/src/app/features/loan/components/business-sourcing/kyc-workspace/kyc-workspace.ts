import { NgClass } from '@angular/common';
import { Component, computed, inject, output } from '@angular/core';
import { MatTooltipModule } from '@angular/material/tooltip';
import { LucideDynamicIcon } from '@lucide/angular';
import { KycWorkspaceStep } from '../../../models/business-sourcing';
import { BusinessSourcingStore } from '../../../stores/business-sourcing-store';
import { initials, isKycVerified, toneOf } from '../../../utils/business-sourcing-utils';
import { KycAadhaar } from '../kyc-aadhaar/kyc-aadhaar';
import { ApplicationDetails } from '../application-details/application-details';
import { CreditCheck } from '../credit-check/credit-check';
import { KycDocuments } from '../kyc-documents/kyc-documents';
import { KycReview } from '../kyc-review/kyc-review';
import { IncomeExpense } from '../income-expense/income-expense';
import { LoanRequirement } from '../loan-requirement/loan-requirement';

type StepState = 'done' | 'current' | 'open' | 'locked';

// The KYC / loan lead workspace of one member: member header bar, the step navigation on the left
// (state from kyc-status) and the step content on the right.
@Component({
  selector: 'qfin-kyc-workspace',
  imports: [NgClass, MatTooltipModule, LucideDynamicIcon, KycAadhaar, KycDocuments, KycReview, LoanRequirement, IncomeExpense, CreditCheck, ApplicationDetails],
  templateUrl: './kyc-workspace.html',
})
export class KycWorkspace {
  readonly store = inject(BusinessSourcingStore);
  readonly back = output<void>();

  readonly member = computed(() => this.store.kycStatus());
  readonly memberId = computed(() => this.store.selectedMemberId());
  readonly initials = computed(() => initials(this.member()?.fullName));
  readonly avatarTone = computed(() => toneOf(this.member()?.fullName).avatar);
  readonly verified = computed(() => isKycVerified(this.member()));

  readonly pill = computed(() => {
    const m = this.member();
    if (m?.bankAccount?.isVerified) return { text: 'KYC & Bank verified', css: 'bg-green-500/10 text-green-700 border-green-500/30 dark:text-green-400', icon: 'badge-check' };
    if (this.verified()) return { text: 'KYC Verified', css: 'bg-green-500/10 text-green-700 border-green-500/30 dark:text-green-400', icon: 'shield-check' };
    if (m?.aadhaar?.verified) return { text: 'Aadhaar Verified', css: 'bg-violet-500/10 text-violet-700 border-violet-500/30 dark:text-violet-300', icon: 'circle-check' };
    return { text: 'KYC Pending', css: 'bg-orange-500/10 text-orange-600 border-orange-500/30 border-dashed dark:text-orange-400', icon: 'clock' };
  });

  readonly steps = computed(() => {
    const m = this.member();
    const current = this.store.kycStep();
    const aadhaarDone = !!m?.aadhaar?.verified;
    const docDone = !!m?.voterId?.verified;
    const reviewDone = !!this.store.reviewConfirmed()[this.memberId()] || !!m?.bankAccount?.isVerified;
    const reviewOpen = reviewDone || m?.stage === 'BankAccount' || m?.stage === 'Completed';
    const loanDone = !!this.store.loanRequirements()[this.memberId()];
    const incomeDone = !!this.store.incomeExpenses()[this.memberId()];
    const creditDone = !!this.store.cicResults()[this.memberId()];
    const submitted = !!this.store.submittedApplications()[this.memberId()];
    const state = (key: KycWorkspaceStep, done: boolean, unlocked: boolean): StepState =>
      key === current ? 'current' : done ? 'done' : unlocked ? 'open' : 'locked';
    return [
      { key: 'aadhaar' as const, no: 1, label: 'Aadhaar eKYC', hint: 'Consent · OTP · eKYC', icon: 'id-card', state: state('aadhaar', aadhaarDone, true) },
      { key: 'documents' as const, no: 2, label: 'Additional document', hint: 'Voter ID / PAN / DL / Passport', icon: 'file-text', state: state('documents', docDone, aadhaarDone) },
      { key: 'profile' as const, no: 3, label: 'Review & confirm', hint: 'Cross-check and contact', icon: 'clipboard-check', state: state('profile', reviewDone, aadhaarDone) },
      { key: 'loan' as const, no: 4, label: 'Loan requirement', hint: 'Product · amount · tenure', icon: 'hand-coins', state: state('loan', loanDone, reviewOpen) },
      { key: 'income' as const, no: 5, label: 'Income & expense', hint: 'Household cash flow · FOIR', icon: 'wallet', state: state('income', incomeDone, loanDone) },
      { key: 'credit' as const, no: 6, label: 'Credit check', hint: 'Bureau · business rules', icon: 'gauge', state: state('credit', creditDone, incomeDone) },
      { key: 'application' as const, no: 7, label: 'Application details', hint: 'Bank · visit · submit', icon: 'file-check', state: state('application', submitted, creditDone) },
    ];
  });

  readonly subSteps = ['Consent', 'OTP', 'eKYC'];

  protected go(step: { key: KycWorkspaceStep; state: StepState }) {
    if (step.state === 'locked') return;
    this.store.goToStep(step.key);
  }
}
