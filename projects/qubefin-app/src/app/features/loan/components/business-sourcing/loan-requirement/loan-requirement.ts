import { DatePipe, NgClass } from '@angular/common';
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { LucideDynamicIcon } from '@lucide/angular';
import { AlertService } from 'qubefin-core';
import { LOAN_LEAD_STEPS } from '../../../models/business-sourcing';
import { LoanLeadService } from '../../../services/loan-lead-service';
import { BusinessSourcingStore } from '../../../stores/business-sourcing-store';
import { digitsFrom, estimateLoan, inr } from '../../../utils/loan-lead-utils';
import { SourcingStepper } from '../sourcing-stepper/sourcing-stepper';

// Step 5 of the KYC workspace (loan lead step "Loan"): loan category, product and purpose, then amount and
// tenure within the product's limits. The interest rate comes from the product and the EMI estimate is live.
// MOCK DATA: products and the saved requirement come from LoanLeadService (in memory).
@Component({
  selector: 'qfin-loan-requirement',
  imports: [NgClass, DatePipe, LucideDynamicIcon, SourcingStepper],
  templateUrl: './loan-requirement.html',
})
export class LoanRequirement {
  readonly store = inject(BusinessSourcingStore);
  private readonly service = inject(LoanLeadService);
  private readonly alertService = inject(AlertService);

  readonly steps = LOAN_LEAD_STEPS;
  readonly loanStep = LOAN_LEAD_STEPS.indexOf('Loan');
  readonly inr = inr;

  readonly memberId = computed(() => this.store.selectedMemberId());
  readonly saved = computed(() => this.store.loanRequirements()[this.memberId()]);

  private readonly categoriesResource = rxResource({ stream: () => this.service.getCategories() });
  private readonly productsResource = rxResource({ stream: () => this.service.getProducts() });
  private readonly purposesResource = rxResource({ stream: () => this.service.getPurposes() });
  readonly loadingMasters = computed(
    () => this.categoriesResource.isLoading() || this.productsResource.isLoading() || this.purposesResource.isLoading(),
  );

  readonly categoryId = signal('');
  readonly productId = signal('');
  readonly purposeId = signal('');
  readonly amount = signal<number | null>(null);
  readonly tenure = signal<number | null>(null);
  readonly submitted = signal(false);
  readonly saving = signal(false);

  readonly categories = computed(() => this.categoriesResource.value() ?? []);
  readonly products = computed(() => (this.productsResource.value() ?? []).filter((p) => p.categoryId === this.categoryId()));
  readonly purposes = computed(() => (this.purposesResource.value() ?? []).filter((p) => p.categoryIds.includes(this.categoryId())));
  readonly product = computed(() => this.products().find((p) => p.id === this.productId()));

  readonly amountError = computed(() => {
    const p = this.product();
    const a = this.amount();
    if (a === null) return this.submitted() ? 'Enter the loan amount.' : null;
    if (p && (a < p.minAmount || a > p.maxAmount)) return `Between ₹${inr(p.minAmount)} and ₹${inr(p.maxAmount)}.`;
    return null;
  });

  readonly tenureError = computed(() => {
    const p = this.product();
    const t = this.tenure();
    if (t === null) return this.submitted() ? 'Enter the tenure.' : null;
    if (p && (t < p.minTenure || t > p.maxTenure)) return `Between ${p.minTenure} and ${p.maxTenure} months.`;
    return null;
  });

  readonly valid = computed(
    () =>
      !!this.categoryId() && !!this.productId() && !!this.purposeId() &&
      this.amount() !== null && this.tenure() !== null && !this.amountError() && !this.tenureError(),
  );

  // Only once the amount and tenure are within the product's limits.
  readonly estimate = computed(() =>
    this.amountError() || this.tenureError() ? null : estimateLoan(this.product(), this.amount(), this.tenure()),
  );

  constructor() {
    // Fill the form from the saved requirement (once per member).
    effect(() => {
      const s = this.saved();
      if (!s) return;
      untracked(() => {
        this.categoryId.set(s.categoryId);
        this.productId.set(s.productId);
        this.purposeId.set(s.purposeId);
        this.amount.set(s.loanAmount);
        this.tenure.set(s.tenureMonths);
      });
    });
  }

  protected setCategory(id: string) {
    if (id === this.categoryId()) return;
    this.categoryId.set(id);
    this.productId.set('');
    this.purposeId.set('');
  }

  protected setProduct(id: string) {
    this.productId.set(id);
  }

  protected onAmount(event: Event) {
    this.amount.set(digitsFrom(event, 7));
  }

  protected onTenure(event: Event) {
    this.tenure.set(digitsFrom(event, 2));
  }

  protected previous() {
    this.store.goToStep('bank');
  }

  protected next() {
    this.submitted.set(true);
    const p = this.product();
    const e = this.estimate();
    if (!this.valid() || !p || !e) {
      this.alertService.toast('warning', 'Fill in the highlighted fields.');
      return;
    }
    this.saving.set(true);
    this.service
      .saveLoanRequirement({
        memberId: this.memberId(),
        categoryId: this.categoryId(),
        productId: p.id,
        purposeId: this.purposeId(),
        loanAmount: this.amount()!,
        interestRate: p.interestRate,
        tenureMonths: this.tenure()!,
        emi: e.emi,
      })
      .subscribe({
        next: (saved) => {
          this.saving.set(false);
          this.store.saveLoanRequirement(saved);
          this.alertService.toast('success', `Application ${saved.applicationNo} saved`);
          this.store.goToStep('income');
        },
        error: () => this.saving.set(false),
      });
  }
}
