import { Injectable } from '@angular/core';
import { delay, Observable, of } from 'rxjs';
import {
  MOCK_LENDER_TYPES,
  MOCK_LOAN_CATEGORIES,
  MOCK_LOAN_PRODUCTS,
  MOCK_LOAN_PURPOSES,
  MOCK_OCCUPATIONS,
} from '../mocks/loan-lead-mock';
import { IIncomeExpense, ILoanCategory, ILoanProduct, ILoanPurpose, ILoanRequirement, IOption } from '../models/loan-lead';

const LATENCY = 300;

// Loan Requirement and Income & Expense. MOCK ONLY: every call answers from mocks/loan-lead-mock.ts
// and saved records live in memory until the page is reloaded. Swap the bodies for HTTP calls once the API exists.
@Injectable({
  providedIn: 'root',
})
export class LoanLeadService {
  private readonly requirements = new Map<string, ILoanRequirement>();
  private readonly incomeExpenses = new Map<string, IIncomeExpense>();
  private applicationSeq = 1040;

  getCategories(): Observable<ILoanCategory[]> {
    return of(MOCK_LOAN_CATEGORIES).pipe(delay(LATENCY));
  }

  getProducts(): Observable<ILoanProduct[]> {
    return of(MOCK_LOAN_PRODUCTS).pipe(delay(LATENCY));
  }

  getPurposes(): Observable<ILoanPurpose[]> {
    return of(MOCK_LOAN_PURPOSES).pipe(delay(LATENCY));
  }

  getOccupations(): Observable<IOption[]> {
    return of(MOCK_OCCUPATIONS).pipe(delay(LATENCY));
  }

  getLenderTypes(): Observable<string[]> {
    return of(MOCK_LENDER_TYPES).pipe(delay(LATENCY));
  }

  getLoanRequirement(memberId: string): Observable<ILoanRequirement | null> {
    return of(this.requirements.get(memberId) ?? null).pipe(delay(LATENCY));
  }

  saveLoanRequirement(value: Omit<ILoanRequirement, 'applicationNo' | 'savedOn'>): Observable<ILoanRequirement> {
    const existing = this.requirements.get(value.memberId);
    const saved: ILoanRequirement = {
      ...value,
      applicationNo: existing?.applicationNo ?? `LA-${new Date().getFullYear()}-${++this.applicationSeq}`,
      savedOn: new Date().toISOString(),
    };
    this.requirements.set(value.memberId, saved);
    return of(saved).pipe(delay(LATENCY * 2));
  }

  getIncomeExpense(memberId: string): Observable<IIncomeExpense | null> {
    return of(this.incomeExpenses.get(memberId) ?? null).pipe(delay(LATENCY));
  }

  saveIncomeExpense(value: Omit<IIncomeExpense, 'savedOn'>): Observable<IIncomeExpense> {
    const saved: IIncomeExpense = { ...value, savedOn: new Date().toISOString() };
    this.incomeExpenses.set(value.memberId, saved);
    return of(saved).pipe(delay(LATENCY * 2));
  }
}
