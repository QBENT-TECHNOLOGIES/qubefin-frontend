import { NgClass } from '@angular/common';
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { LucideDynamicIcon } from '@lucide/angular';
import { AlertService } from 'qubefin-core';
import { LOAN_LEAD_STEPS } from '../../../models/business-sourcing';
import {
  IExtraIncome,
  MAX_FOIR_PERCENT,
  MAX_YEARLY_HOUSEHOLD_INCOME,
  MonthlyExpenseKey,
  MonthlyIncomeKey,
} from '../../../models/loan-lead';
import { LoanLeadService } from '../../../services/loan-lead-service';
import { BusinessSourcingStore } from '../../../stores/business-sourcing-store';
import { digitsFrom, inr } from '../../../utils/loan-lead-utils';
import { SourcingStepper } from '../sourcing-stepper/sourcing-stepper';

interface IAmountField<K> {
  key: K;
  label: string;
  icon: string;
  required: boolean;
  wide?: boolean;
}

const EMPTY_INCOME: Record<MonthlyIncomeKey, number | null> = { business: null, spouse: null, otherFamily: null, other: null };
const EMPTY_EXPENSE: Record<MonthlyExpenseKey, number | null> = {
  food: null, rent: null, education: null, health: null, utilities: null, other: null,
};

const sum = (values: (number | null)[]) => values.reduce<number>((t, v) => t + (v ?? 0), 0);

// Step 6 of the KYC workspace (loan lead step "Income"): household, monthly income and expense, existing loans
// and the cash flow summary. FOIR = (existing EMI + new EMI) ÷ monthly income; the new EMI comes from the
// Loan Requirement step. Hard stops: household income over ₹3,00,000 a year, FOIR over 50%.
// MOCK DATA: occupations, lender types and the saved record come from LoanLeadService (in memory).
@Component({
  selector: 'qfin-income-expense',
  imports: [NgClass, LucideDynamicIcon, SourcingStepper],
  templateUrl: './income-expense.html',
})
export class IncomeExpense {
  readonly store = inject(BusinessSourcingStore);
  private readonly service = inject(LoanLeadService);
  private readonly alertService = inject(AlertService);

  readonly steps = LOAN_LEAD_STEPS;
  readonly incomeStep = LOAN_LEAD_STEPS.indexOf('Income');
  readonly inr = inr;
  readonly maxFoir = MAX_FOIR_PERCENT;
  readonly maxYearlyIncome = MAX_YEARLY_HOUSEHOLD_INCOME;

  readonly incomeFields: IAmountField<MonthlyIncomeKey>[] = [
    { key: 'business', label: 'Business / Self-employment', icon: 'store', required: true, wide: true },
    { key: 'spouse', label: 'Spouse / Co-applicant Income', icon: 'user', required: false, wide: true },
    { key: 'otherFamily', label: 'Other Family', icon: 'users', required: false },
    { key: 'other', label: 'Other Income', icon: 'coins', required: false },
  ];

  readonly expenseFields: IAmountField<MonthlyExpenseKey>[] = [
    { key: 'food', label: 'Food & Grocery', icon: 'shopping-bag', required: true },
    { key: 'rent', label: 'Rent / Housing', icon: 'house', required: true },
    { key: 'education', label: 'Education', icon: 'graduation-cap', required: false },
    { key: 'health', label: 'Health / Medical', icon: 'heart', required: false },
    { key: 'utilities', label: 'Utilities & Fuel', icon: 'zap', required: false },
    { key: 'other', label: 'Other Expenses', icon: 'receipt-text', required: false },
  ];

  readonly memberId = computed(() => this.store.selectedMemberId());
  readonly saved = computed(() => this.store.incomeExpenses()[this.memberId()]);
  readonly loan = computed(() => this.store.loanRequirements()[this.memberId()]);

  private readonly occupationsResource = rxResource({ stream: () => this.service.getOccupations() });
  private readonly lendersResource = rxResource({ stream: () => this.service.getLenderTypes() });
  readonly occupations = computed(() => this.occupationsResource.value() ?? []);
  readonly lenderTypes = computed(() => this.lendersResource.value() ?? []);

  readonly familyMembers = signal<number | null>(null);
  readonly earningMembers = signal<number | null>(null);
  readonly occupationId = signal('');
  readonly income = signal({ ...EMPTY_INCOME });
  readonly extraIncome = signal<IExtraIncome[]>([]);
  readonly expense = signal({ ...EMPTY_EXPENSE });
  readonly activeLoans = signal<number | null>(null);
  readonly existingEmi = signal<number | null>(null);
  readonly lenders = signal<string[]>([]);
  readonly submitted = signal(false);
  readonly saving = signal(false);

  // ---------- Totals (monthly) ----------
  readonly totalIncome = computed(() => sum(Object.values(this.income())) + sum(this.extraIncome().map((x) => x.amount)));
  readonly totalExpense = computed(() => sum(Object.values(this.expense())));
  readonly proposedEmi = computed(() => this.loan()?.emi ?? 0);
  readonly totalEmi = computed(() => (this.existingEmi() ?? 0) + this.proposedEmi());
  readonly surplus = computed(() => this.totalIncome() - this.totalExpense() - this.totalEmi());
  readonly yearlyIncome = computed(() => this.totalIncome() * 12);
  readonly foir = computed(() => (this.totalIncome() > 0 ? Math.round((this.totalEmi() / this.totalIncome()) * 1000) / 10 : null));
  readonly hasFigures = computed(() => this.totalIncome() > 0);

  readonly hardStops = computed(() => {
    const stops: string[] = [];
    if (this.yearlyIncome() > MAX_YEARLY_HOUSEHOLD_INCOME)
      stops.push(`Household income ₹${inr(this.yearlyIncome())} a year is above the ₹${inr(MAX_YEARLY_HOUSEHOLD_INCOME)} limit.`);
    const foir = this.foir();
    if (foir !== null && foir > MAX_FOIR_PERCENT) stops.push(`FOIR ${foir}% is above the ${MAX_FOIR_PERCENT}% limit.`);
    return stops;
  });

  // ---------- Validation ----------
  readonly errors = computed(() => {
    const e: Record<string, string> = {};
    const family = this.familyMembers();
    const earning = this.earningMembers();
    if (!family) e['family'] = 'Enter at least 1.';
    if (!earning) e['earning'] = 'Enter at least 1.';
    else if (family && earning > family) e['earning'] = 'Cannot be more than family members.';
    if (!this.occupationId()) e['occupation'] = 'Select the occupation.';
    for (const f of this.incomeFields) if (f.required && !this.income()[f.key]) e['income.' + f.key] = 'Required.';
    for (const f of this.expenseFields) if (f.required && this.expense()[f.key] === null) e['expense.' + f.key] = 'Required.';
    this.extraIncome().forEach((x, i) => {
      if (!x.label.trim() || !x.amount) e['extra.' + i] = 'Enter the source and amount, or remove it.';
    });
    const loans = this.activeLoans();
    if (loans === null) e['activeLoans'] = 'Required (0 if none).';
    if (this.existingEmi() === null) e['existingEmi'] = 'Required (0 if none).';
    else if (loans && !this.existingEmi()) e['existingEmi'] = 'Enter the EMI of the active loans.';
    if (loans && !this.lenders().length) e['lenders'] = 'Select the lender type.';
    return e;
  });

  readonly valid = computed(() => Object.keys(this.errors()).length === 0);

  constructor() {
    // Fill the form from the saved record (once per member).
    effect(() => {
      const s = this.saved();
      if (!s) return;
      untracked(() => {
        this.familyMembers.set(s.familyMembers);
        this.earningMembers.set(s.earningMembers);
        this.occupationId.set(s.occupationId);
        this.income.set({ ...s.income });
        this.extraIncome.set(s.extraIncome.map((x) => ({ ...x })));
        this.expense.set({ ...s.expense });
        this.activeLoans.set(s.activeLoans);
        this.existingEmi.set(s.existingEmi);
        this.lenders.set([...s.lenderTypes]);
      });
    });
  }

  protected error(key: string) {
    return this.submitted() ? this.errors()[key] : undefined;
  }

  protected onCount(event: Event, target: 'family' | 'earning' | 'activeLoans') {
    const value = digitsFrom(event, 2);
    if (target === 'family') this.familyMembers.set(value);
    else if (target === 'earning') this.earningMembers.set(value);
    else {
      this.activeLoans.set(value);
      if (value === 0) this.lenders.set([]);
    }
  }

  protected onIncome(event: Event, key: MonthlyIncomeKey) {
    const value = digitsFrom(event, 7);
    this.income.update((s) => ({ ...s, [key]: value }));
  }

  protected onExpense(event: Event, key: MonthlyExpenseKey) {
    const value = digitsFrom(event, 7);
    this.expense.update((s) => ({ ...s, [key]: value }));
  }

  protected onExistingEmi(event: Event) {
    this.existingEmi.set(digitsFrom(event, 7));
  }

  protected addIncomeSource() {
    this.extraIncome.update((rows) => [...rows, { label: '', amount: null }]);
  }

  protected removeIncomeSource(index: number) {
    this.extraIncome.update((rows) => rows.filter((_, i) => i !== index));
  }

  protected onExtraLabel(index: number, event: Event) {
    const label = (event.target as HTMLInputElement).value.slice(0, 60);
    this.extraIncome.update((rows) => rows.map((r, i) => (i === index ? { ...r, label } : r)));
  }

  protected onExtraAmount(index: number, event: Event) {
    const amount = digitsFrom(event, 7);
    this.extraIncome.update((rows) => rows.map((r, i) => (i === index ? { ...r, amount } : r)));
  }

  protected toggleLender(type: string) {
    this.lenders.update((list) => (list.includes(type) ? list.filter((x) => x !== type) : [...list, type]));
  }

  protected previous() {
    this.store.goToStep('loan');
  }

  protected next() {
    this.submitted.set(true);
    if (!this.valid()) {
      this.alertService.toast('warning', 'Fill in the highlighted fields.');
      return;
    }
    if (this.hardStops().length) {
      this.alertService.toast('error', 'Not eligible: ' + this.hardStops()[0]);
      return;
    }
    this.saving.set(true);
    this.service
      .saveIncomeExpense({
        memberId: this.memberId(),
        familyMembers: this.familyMembers()!,
        earningMembers: this.earningMembers()!,
        occupationId: this.occupationId(),
        income: { ...this.income() },
        extraIncome: this.extraIncome().map((x) => ({ label: x.label.trim(), amount: x.amount })),
        expense: { ...this.expense() },
        activeLoans: this.activeLoans()!,
        existingEmi: this.existingEmi()!,
        lenderTypes: [...this.lenders()],
        totalIncome: this.totalIncome(),
        totalExpense: this.totalExpense(),
        proposedEmi: this.proposedEmi(),
        surplus: this.surplus(),
        foirPercent: this.foir() ?? 0,
      })
      .subscribe({
        next: (saved) => {
          this.saving.set(false);
          this.store.saveIncomeExpense(saved);
          // Credit Check, Visit and Submit are not built yet: back to the group's members.
          this.alertService.toast('success', 'Income & expense saved. Credit check is coming soon.');
          this.store.closeMember();
        },
        error: () => this.saving.set(false),
      });
  }
}
