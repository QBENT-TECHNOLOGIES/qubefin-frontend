import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { ApiPaths } from 'qubefin-core';
import { delay, map, Observable, of } from 'rxjs';
import {
  MOCK_APPLICATION_EXTRAS,
  MOCK_APPLICATIONS,
  MOCK_LENDER_TYPES,
  MOCK_OCCUPATIONS,
} from '../mocks/loan-lead-mock';
import { IMemberBankAccount } from '../models/business-sourcing';
import { calcEmi } from '../utils/loan-lead-utils';
import {
  IApplicationDetail,
  IApplicationExtras,
  ICicResult,
  ICreditRule,
  IIncomeExpense,
  ILoanApplicationRow,
  ILoanCategory,
  ILoanProduct,
  ILoanPurpose,
  ILoanTerm,
  ILoanRequirement,
  IOption,
  ISubPurpose,
  MAX_FOIR_PERCENT,
} from '../models/loan-lead';

const LATENCY = 300;

// Loan Requirement and Income & Expense. MOCK ONLY: every call answers from mocks/loan-lead-mock.ts
// and saved records live in memory until the page is reloaded. Swap the bodies for HTTP calls once the API exists.
@Injectable({
  providedIn: 'root',
})
export class LoanLeadService {
  private readonly http = inject(HttpClient);
  private readonly loanApi = ApiPaths.LOAN;
  private readonly requirements = new Map<string, ILoanRequirement>();
  private readonly incomeExpenses = new Map<string, IIncomeExpense>();
  private applicationSeq = 1251;
  private readonly submitted: ILoanApplicationRow[] = [];

  // The Loan service: loan types (the categories), products, the parameters of a product, purposes and sub-purposes.
  getCategories(): Observable<ILoanCategory[]> {
    return this.http
      .get<{ id: string; name: string }[]>(`${this.loanApi}/loan-types`)
      .pipe(map((rows) => rows.map((r) => ({ id: r.id, name: r.name }))));
  }

  getProducts(): Observable<ILoanProduct[]> {
    return this.http
      .get<{ id: string; name: string; productCode: string; loanTypeId: string; isActive: boolean }[]>(`${this.loanApi}/loan-products`)
      .pipe(map((rows) => rows.filter((r) => r.isActive).map((r) => ({ id: r.id, categoryId: r.loanTypeId, code: r.productCode, name: r.name }))));
  }

  // The parameters in force today (one row per tenure). Tenures in days are left out: the estimate is monthly.
  getProductTerms(productId: string): Observable<ILoanTerm[]> {
    return this.http.get<ILoanParameter[]>(`${this.loanApi}/loan-products/parameters/${productId}`).pipe(
      map((rows) => {
        const today = new Date().toISOString().slice(0, 10);
        return rows
          .filter((r) => r.effectedFrom <= today && (!r.effectedTo || r.effectedTo >= today))
          .flatMap((r) => {
            const unit = r.tenureUnit.trim().toUpperCase().charAt(0);
            const months = unit === 'M' ? r.tenure : unit === 'Y' ? r.tenure * 12 : 0;
            return months > 0
              ? [{
                  tenureMonths: months,
                  minAmount: r.minLoanAmount,
                  maxAmount: r.maxLoanAmount,
                  interestRate: r.defaultInterestRate,
                  processingFeePercent: r.processingFeePercent ?? 0,
                  insuranceCharge: r.insurancePremiumCharge ?? 0,
                }]
              : [];
          })
          .sort((a, b) => a.tenureMonths - b.tenureMonths);
      }),
    );
  }

  getPurposes(): Observable<ILoanPurpose[]> {
    return this.http
      .get<{ id: string; description: string; isActive: boolean }[]>(`${this.loanApi}/loan-purposes/dropdown`)
      .pipe(map((rows) => rows.filter((r) => r.isActive).map((r) => ({ id: r.id, name: r.description }))));
  }

  getSubPurposes(purposeId: string): Observable<ISubPurpose[]> {
    return this.http
      .post<{ results: { id: string; description: string }[] }>(`${this.loanApi}/loan-sub-purposes/search`, { purposeId, isActive: true, skip: 0, take: 100 })
      .pipe(map((resp) => resp.results.map((r) => ({ id: r.id, name: r.description }))));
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
      applicationNo: existing?.applicationNo ?? `WGLA/${String(new Date().getFullYear()).slice(2)}/${String(++this.applicationSeq).padStart(6, '0')}`,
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

  // Equifax / CRIF / CIBIL + the business rules, answered from the saved loan requirement and income & expense.
  runCreditCheck(bureau: string, req: ILoanRequirement, inc: IIncomeExpense): Observable<ICicResult> {
    const eligible = req.loanAmount > 65000 ? 65000 : req.loanAmount;
    const capped = eligible < req.loanAmount;
    const yearlyIncome = inc.totalIncome * 12;
    const rules: ICreditRule[] = [
      { label: 'Loan amount', value: `₹${req.loanAmount.toLocaleString('en-IN')} (limit ₹75,000)`, status: req.loanAmount <= 75000 ? 'pass' : 'fail' },
      { label: 'Applicant age', value: '38 years', status: 'pass' },
      { label: 'Bureau score', value: '742', status: 'pass' },
      { label: 'Active MFI lenders', value: '2 (max 3)', status: 'pass' },
      { label: 'Max DPD (24 months)', value: '0 days', status: 'pass' },
      { label: 'Write-off / settled', value: 'None', status: 'pass' },
      { label: 'Bureau enquiries (90 days)', value: '3', status: 'warn' },
      { label: 'Household income', value: `₹${inc.totalIncome.toLocaleString('en-IN')} a month`, status: yearlyIncome <= 300000 ? 'pass' : 'fail' },
      { label: 'FOIR', value: `${inc.foirPercent}% (limit ${MAX_FOIR_PERCENT}%)`, status: inc.foirPercent <= MAX_FOIR_PERCENT ? 'pass' : 'fail' },
      { label: 'Net surplus', value: `₹${inc.surplus.toLocaleString('en-IN')}`, status: inc.surplus > 0 ? 'pass' : 'fail' },
      { label: 'Address match', value: '88%', status: 'warn' },
    ];
    const fails = rules.filter((r) => r.status === 'fail').length;
    const warns = rules.filter((r) => r.status === 'warn').length;
    const result: ICicResult = {
      memberId: req.memberId,
      bureau,
      score: Math.max(0, 100 - fails * 25 - warns * 9),
      grade: fails ? 'D' : warns > 1 ? 'B+' : 'A',
      requestedAmount: req.loanAmount,
      eligibleAmount: fails ? 0 : eligible,
      rules,
      conditions: [
        ...(capped ? ['Loan amount capped at ₹65,000.'] : []),
        'Branch Manager approval needed for the address mismatch (88%).',
      ],
      checkedOn: new Date().toISOString(),
    };
    return of(result).pipe(delay(LATENCY * 4));
  }

  getApplicationExtras(): Observable<IApplicationExtras> {
    return of(MOCK_APPLICATION_EXTRAS).pipe(delay(LATENCY));
  }

  submitApplication(row: ILoanApplicationRow): Observable<ILoanApplicationRow> {
    this.submitted.unshift(row);
    return of(row).pipe(delay(LATENCY * 2));
  }

  // The full record behind one row of the list (mock: built from the row's name, amount and group).
  getApplicationDetail(row: ILoanApplicationRow): Observable<IApplicationDetail> {
    const memberId = row.applicationNo;
    const requirement: ILoanRequirement = {
      memberId, applicationNo: row.applicationNo, categoryId: '', productId: '', purposeId: '', subPurposeId: '',
      productName: 'JLG Income Generation', purposeName: 'Dairy / Animal husbandry', subPurposeName: '—',
      loanAmount: row.amount, interestRate: 24, processingFeePercent: 1, insuranceCharge: 350, tenureMonths: 24, emi: calcEmi(row.amount, 24, 24), savedOn: row.appliedOn,
    };
    const income: IIncomeExpense = {
      memberId, familyMembers: 5, earningMembers: 2, occupationId: 'occ-dairy',
      income: { business: 8000, spouse: 7500, otherFamily: 3000, other: null }, extraIncome: [],
      expense: { food: 5200, rent: null, education: 1500, health: 800, utilities: 1200, other: 1500 },
      activeLoans: 1, existingEmi: 2400, lenderTypes: ['MFI'],
      totalIncome: 18500, totalExpense: 10200, proposedEmi: requirement.emi, surplus: 5900, foirPercent: 32.8, savedOn: row.appliedOn,
    };
    const bank: IMemberBankAccount = {
      id: memberId, memberId, maskedAccountNumber: 'XXXX XXXX 2847', ifsc: 'UBKG0000417', bankName: 'Uttar Banga Kshetriya Gramin Bank',
      branchName: 'Dinhata', city: 'Cooch Behar', accountType: 'Savings', accountHolderName: row.memberName, nameAtBank: row.memberName,
      nameMatchScore: 100, nameMatchResult: 'Match', isVerified: true, verifiedOn: row.appliedOn, verificationId: null,
    };
    const detail: IApplicationDetail = {
      member: {
        fullName: row.memberName, memberCode: 'WGM-97510-0447', guardianName: row.coApplicant, mobileNo: '+91 98320 41157',
        groupName: row.groupName, groupCode: row.groupCode,
        aadhaar: { verified: true, number: 'XXXX XXXX 4417', verifiedOn: row.appliedOn, remarks: null },
        voterId: { verified: true, number: 'WBX1284471', verifiedOn: row.appliedOn, remarks: null },
      },
      requirement, income, bank,
      cic: {
        memberId, bureau: 'Equifax', score: 82, grade: 'B+', requestedAmount: row.amount, eligibleAmount: Math.min(row.amount, 65000),
        rules: [], conditions: [], checkedOn: row.appliedOn,
      },
      extras: { ...MOCK_APPLICATION_EXTRAS, coApplicant: { ...MOCK_APPLICATION_EXTRAS.coApplicant, name: row.coApplicant } },
    };
    return of(detail).pipe(delay(LATENCY));
  }

  getApplications(): Observable<ILoanApplicationRow[]> {
    return of([...this.submitted, ...MOCK_APPLICATIONS]).pipe(delay(LATENCY));
  }
}

// One row of GET loan-products/parameters/{id}
interface ILoanParameter {
  tenureUnit: string;
  tenure: number;
  minLoanAmount: number;
  maxLoanAmount: number;
  defaultInterestRate: number;
  processingFeePercent: number | null;
  insurancePremiumCharge: number | null;
  effectedFrom: string;
  effectedTo: string | null;
}
