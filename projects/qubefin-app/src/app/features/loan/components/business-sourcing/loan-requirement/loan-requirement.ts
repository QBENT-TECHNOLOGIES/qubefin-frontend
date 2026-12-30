import { DatePipe, NgClass } from '@angular/common';
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { LucideDynamicIcon } from '@lucide/angular';
import { AlertService } from 'qubefin-core';
import { LoanLeadService } from '../../../services/loan-lead-service';
import { BusinessSourcingStore } from '../../../stores/business-sourcing-store';
import { digitsFrom, estimateLoan, inr } from '../../../utils/loan-lead-utils';

// Step 5 of the KYC workspace (loan lead step "Loan"): loan type, product, purpose and sub purpose, then amount and
// tenure. The tenures, amount limits, interest rate and fees come from the parameters of the chosen product.
// Loan types, products, parameters, purposes and sub purposes are the Loan service APIs; the saved requirement is still mock (in memory).
@Component({
  selector: 'qfin-loan-requirement',
  imports: [NgClass, DatePipe, LucideDynamicIcon, MatFormFieldModule, MatInputModule, MatSelectModule],
  templateUrl: './loan-requirement.html',
})
export class LoanRequirement {
  readonly store = inject(BusinessSourcingStore);
  private readonly service = inject(LoanLeadService);
  private readonly alertService = inject(AlertService);

  readonly inr = inr;

  readonly memberId = computed(() => this.store.selectedMemberId());
  readonly saved = computed(() => this.store.loanRequirements()[this.memberId()]);

  private readonly categoriesResource = rxResource({ stream: () => this.service.getCategories() });
  private readonly productsResource = rxResource({ stream: () => this.service.getProducts() });
  private readonly purposesResource = rxResource({ stream: () => this.service.getPurposes() });
  // The parameters of the chosen product, and the sub purposes of the chosen purpose.
  private readonly termsResource = rxResource({
    params: () => this.productId() || undefined,
    stream: ({ params }) => this.service.getProductTerms(params),
  });
  private readonly subPurposesResource = rxResource({
    params: () => this.purposeId() || undefined,
    stream: ({ params }) => this.service.getSubPurposes(params),
  });
  readonly loadingMasters = computed(
    () => this.categoriesResource.isLoading() || this.productsResource.isLoading() || this.purposesResource.isLoading(),
  );

  readonly categoryId = signal('');
  readonly productId = signal('');
  readonly purposeId = signal('');
  readonly subPurposeId = signal('');
  readonly amount = signal<number | null>(null);
  readonly tenure = signal<number | null>(null);
  readonly submitted = signal(false);
  readonly saving = signal(false);
  // Shows the "Application created" card after a save, until Continue.
  readonly created = signal(false);
  readonly processing = [
    { label: 'Aadhaar consent', done: true },
    { label: 'OTP verify', done: true },
    { label: 'e-KYC via Aadhaar', done: true },
    { label: 'Other documents verify', done: true },
    { label: 'Income & expense', done: false },
    { label: 'Credit check', done: false },
  ];

  readonly categories = computed(() => this.categoriesResource.value() ?? []);
  readonly products = computed(() => (this.productsResource.value() ?? []).filter((p) => p.categoryId === this.categoryId()));
  readonly purposes = computed(() => this.purposesResource.value() ?? []);
  readonly subPurposes = computed(() => (this.purposeId() && this.subPurposesResource.hasValue() ? this.subPurposesResource.value() : []));
  readonly product = computed(() => this.products().find((p) => p.id === this.productId()));
  readonly terms = computed(() => (this.productId() && this.termsResource.hasValue() ? this.termsResource.value() : []));
  readonly term = computed(() => this.terms().find((t) => t.tenureMonths === this.tenure()));
  readonly loadingTerms = computed(() => this.termsResource.isLoading());

  // The amount limit of the chosen tenure, else of the whole product.
  readonly amountRange = computed(() => {
    const t = this.term();
    if (t) return { min: t.minAmount, max: t.maxAmount };
    const all = this.terms();
    return all.length ? { min: Math.min(...all.map((x) => x.minAmount)), max: Math.max(...all.map((x) => x.maxAmount)) } : null;
  });

  readonly amountError = computed(() => {
    const r = this.amountRange();
    const a = this.amount();
    if (a === null) return this.submitted() ? 'Enter the loan amount.' : null;
    if (r && (a < r.min || a > r.max)) return `Between ₹${inr(r.min)} and ₹${inr(r.max)}.`;
    return null;
  });

  readonly tenureError = computed(() => (this.tenure() === null && this.submitted() ? 'Select the tenure.' : null));

  // A sub purpose is needed only when the purpose has some.
  readonly subPurposeMissing = computed(() => this.subPurposes().length > 0 && !this.subPurposeId());

  readonly valid = computed(
    () =>
      !!this.categoryId() && !!this.productId() && !!this.purposeId() && !this.subPurposeMissing() &&
      this.amount() !== null && !!this.term() && !this.amountError(),
  );

  // Only once the amount and tenure are within the product's limits.
  readonly estimate = computed(() =>
    this.amountError() || !this.term() ? null : estimateLoan(this.term(), this.amount(), this.tenure()),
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
        this.subPurposeId.set(s.subPurposeId);
        this.amount.set(s.loanAmount);
        this.tenure.set(s.tenureMonths);
      });
    });
  }

  protected setCategory(id: string) {
    if (id === this.categoryId()) return;
    this.categoryId.set(id);
    this.productId.set('');
    this.tenure.set(null);
  }

  protected setProduct(id: string) {
    this.productId.set(id);
    this.tenure.set(null);
  }

  protected setPurpose(id: string) {
    this.purposeId.set(id);
    this.subPurposeId.set('');
  }

  protected onAmount(event: Event) {
    this.amount.set(digitsFrom(event, 7));
  }

  protected previous() {
    this.store.goToStep('profile');
  }

  protected next() {
    this.submitted.set(true);
    const p = this.product();
    const term = this.term();
    const e = this.estimate();
    if (!this.valid() || !p || !term || !e) {
      this.alertService.warning('Warning', 'Fill in the highlighted fields.');
      return;
    }
    this.saving.set(true);
    this.service
      .saveLoanRequirement({
        memberId: this.memberId(),
        categoryId: this.categoryId(),
        productId: p.id,
        purposeId: this.purposeId(),
        subPurposeId: this.subPurposeId(),
        productName: p.name,
        purposeName: this.purposes().find((x) => x.id === this.purposeId())?.name ?? '',
        subPurposeName: this.subPurposes().find((x) => x.id === this.subPurposeId())?.name ?? '',
        loanAmount: this.amount()!,
        interestRate: term.interestRate,
        processingFeePercent: term.processingFeePercent,
        insuranceCharge: term.insuranceCharge,
        tenureMonths: this.tenure()!,
        emi: e.emi,
      })
      .subscribe({
        next: (saved) => {
          this.saving.set(false);
          this.store.saveLoanRequirement(saved);
          this.created.set(true);
        },
        error: () => this.saving.set(false),
      });
  }

  protected continue() {
    this.store.goToStep('income');
  }

  protected edit() {
    this.created.set(false);
  }
}
