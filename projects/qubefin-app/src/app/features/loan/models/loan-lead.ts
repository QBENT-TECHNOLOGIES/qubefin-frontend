// Loan lead: the Loan Requirement and Income & Expense steps of Business Sourcing.
// Mock data only for now (see mocks/loan-lead-mock.ts); the shapes follow what the API is expected to send.

export interface ILoanCategory {
  id: string;
  name: string;
}

export interface ILoanProduct {
  id: string;
  categoryId: string;
  code: string;
  name: string;
  interestRate: number; // % a year, reducing balance
  minAmount: number;
  maxAmount: number;
  minTenure: number; // months
  maxTenure: number;
  processingFeePercent: number;
  insurancePercent: number;
}

export interface ILoanPurpose {
  id: string;
  name: string;
  categoryIds: string[];
}

export interface IOption {
  id: string;
  name: string;
}

export interface ILoanRequirement {
  memberId: string;
  applicationNo: string;
  categoryId: string;
  productId: string;
  purposeId: string;
  loanAmount: number;
  interestRate: number;
  tenureMonths: number;
  emi: number;
  savedOn: string;
}

export interface ILoanEstimate {
  emi: number;
  instalments: number;
  processingFee: number;
  insurance: number;
  totalInterest: number;
  netDisbursal: number;
  firstEmiDate: Date;
  maturityDate: Date;
}

export type MonthlyIncomeKey = 'business' | 'spouse' | 'otherFamily' | 'other';
export type MonthlyExpenseKey = 'food' | 'rent' | 'education' | 'health' | 'utilities' | 'other';

export interface IExtraIncome {
  label: string;
  amount: number | null;
}

export interface IIncomeExpense {
  memberId: string;
  familyMembers: number;
  earningMembers: number;
  occupationId: string;
  income: Record<MonthlyIncomeKey, number | null>;
  extraIncome: IExtraIncome[];
  expense: Record<MonthlyExpenseKey, number | null>;
  activeLoans: number;
  existingEmi: number;
  lenderTypes: string[];
  // Calculated (monthly)
  totalIncome: number;
  totalExpense: number;
  proposedEmi: number;
  surplus: number;
  foirPercent: number;
  savedOn: string;
}

// Microfinance limits: household income up to ₹3,00,000 a year, FOIR up to 50%.
export const MAX_YEARLY_HOUSEHOLD_INCOME = 300000;
export const MAX_FOIR_PERCENT = 50;
