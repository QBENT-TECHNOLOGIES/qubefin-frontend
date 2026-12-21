import { DatePipe, NgClass } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { LucideDynamicIcon } from '@lucide/angular';
import { AlertService } from 'qubefin-core';
import { CREDIT_BUREAUS, RuleStatus } from '../../../models/loan-lead';
import { LoanLeadService } from '../../../services/loan-lead-service';
import { BusinessSourcingStore } from '../../../stores/business-sourcing-store';
import { inr } from '../../../utils/loan-lead-utils';

// Credit check step: the bureau is picked, the member's details go to it and the business rules engine
// answers with a score, the eligible amount and the approval conditions. MOCK: LoanLeadService answers.
@Component({
  selector: 'qfin-credit-check',
  imports: [NgClass, DatePipe, LucideDynamicIcon, MatFormFieldModule, MatInputModule, MatSelectModule],
  templateUrl: './credit-check.html',
})
export class CreditCheck {
  readonly store = inject(BusinessSourcingStore);
  private readonly service = inject(LoanLeadService);
  private readonly alertService = inject(AlertService);

  readonly inr = inr;
  readonly bureaus = CREDIT_BUREAUS;
  readonly memberId = computed(() => this.store.selectedMemberId());
  readonly member = computed(() => this.store.kycStatus());
  readonly requirement = computed(() => this.store.loanRequirements()[this.memberId()]);
  readonly income = computed(() => this.store.incomeExpenses()[this.memberId()]);
  readonly result = computed(() => this.store.cicResults()[this.memberId()]);

  readonly bureau = signal(CREDIT_BUREAUS[0]);
  readonly consent = signal(false);
  readonly running = signal(false);
  // The result of a saved check is shown at once; Recheck brings the form back.
  readonly rechecking = signal(false);

  readonly count = (status: RuleStatus) => this.result()?.rules.filter((r) => r.status === status).length ?? 0;
  readonly eligible = computed(() => (this.result()?.eligibleAmount ?? 0) > 0);

  protected run() {
    const req = this.requirement();
    const inc = this.income();
    if (!req || !inc) return;
    if (!this.consent()) {
      this.alertService.warning('Warning', 'Confirm the bureau consent first.');
      return;
    }
    this.running.set(true);
    this.service.runCreditCheck(this.bureau(), req, inc).subscribe({
      next: (r) => {
        this.running.set(false);
        this.rechecking.set(false);
        this.store.saveCicResult(r);
      },
      error: () => this.running.set(false),
    });
  }

  protected previous() {
    this.store.goToStep('income');
  }

  protected continue() {
    if (!this.eligible()) return;
    this.store.goToStep('application');
  }
}
