import { IMemberBankAccount, IMemberKycStatus } from './business-sourcing';
// Loan lead: the Loan Requirement and Income & Expense steps of Business Sourcing.
// Mock data only for now (see mocks/loan-lead-mock.ts); the shapes follow what the API is expected to send.

export interface ILoanCategory {
  id: string;
  name: string;
}

// A loan product of the Loan service (GET loan-products). Its rate, limits and fees come from its parameters (ILoanTerm).
export interface ILoanProduct {
  id: string;
  categoryId: string; // the loan type
  code: string;
  name: string;
}

// One tenure of a product's parameters (GET loan-products/parameters/{id}), the tenure in months.
export interface ILoanTerm {
  tenureMonths: number;
  minAmount: number;
  maxAmount: number;
  interestRate: number; // % a year, reducing balance
  processingFeePercent: number;
  insuranceCharge: number; // an amount
}

export interface ILoanPurpose {
  id: string;
  name: string;
}

export interface ISubPurpose {
  id: string;
  name: string;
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
  subPurposeId: string;
  productName: string;
  purposeName: string;
  subPurposeName: string;
  loanAmount: number;
  interestRate: number;
  processingFeePercent: number;
  insuranceCharge: number;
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

// ===========================
// Credit check (bureau + business rules) — mock
// ===========================
export const CREDIT_BUREAUS = ['Equifax', 'CRIF High Mark', 'CIBIL'];

export type RuleStatus = 'pass' | 'warn' | 'fail';

export interface ICreditRule {
  label: string;
  value: string;
  status: RuleStatus;
}

export interface ICicResult {
  memberId: string;
  bureau: string;
  score: number; // business rules engine score out of 100
  grade: string;
  requestedAmount: number;
  eligibleAmount: number;
  rules: ICreditRule[];
  conditions: string[];
  checkedOn: string;
}

// ===========================
// Application details (the 7-step review) — mock
// ===========================
export interface ICoApplicant {
  name: string;
  relation: string;
  dateOfBirth: string;
  occupation: string;
  mobile: string;
}

export interface INominee {
  name: string;
  relation: string;
  age: number;
  sharePercent: number;
  mobile: string;
}

export interface IHouseVisit {
  officer: string;
  officerCode: string;
  visitedOn: string;
  houseType: string;
  residingSince: string;
  familyMembers: number;
  earningMembers: number;
  gpsMatch: string;
  neighbourCheck: string;
  remarks: string;
}

export interface IApplicationExtras {
  coApplicant: ICoApplicant;
  nominee: INominee;
  houseVisit: IHouseVisit;
}

export type ApplicationStatus = 'Draft' | 'Submitted' | 'Approved' | 'Disbursed' | 'Rejected' | 'Cancelled';

// One row of the Loan Applications list.
export interface ILoanApplicationRow {
  applicationNo: string;
  memberName: string;
  coApplicant: string;
  groupName: string;
  groupCode: string;
  branchName?: string;
  productName?: string;
  awaitingMe: boolean;
  amount: number;
  appliedOn: string;
  status: ApplicationStatus;
  stage: number; // 0 = not submitted
  stageCount?: number;
  stageLabel: string;
  note: string;
}

export type ApplicationTab = 'Pending' | 'Submitted' | 'Disbursed' | 'Rejected';

export interface ILoanApplicationSearch {
  status: ApplicationTab;
  organizationUnitId: string | null;
  searchText: string;
  sortOn: string;
  sortDirection: string;
  pageIndex: number;
  pageSize: number;
}

export interface ILoanApplicationItem {
  applicationNo: string;
  applicationDate: string;
  memberName: string;
  coApplicantName: string | null;
  branchName: string | null;
  groupName: string | null;
  groupCode: string | null;
  productName: string;
  amount: number;
  status: ApplicationStatus;
  stageNo: number;
  stageCount: number;
  stageName: string | null;
  canAct: boolean;
}

export interface ILoanApplicationSummary {
  totalApplications: number;
  totalAmount: number;
  inProcessCount: number;
  sanctionedCount: number;
  closedCount: number;
  pendingCount: number;
  submittedCount: number;
  disbursedCount: number;
  rejectedCount: number;
}

// Everything the Application details wizard shows for an application opened from the Loan Applications list (mock).
export interface IApplicationDetail {
  member: Pick<IMemberKycStatus, 'fullName' | 'memberCode' | 'guardianName' | 'mobileNo' | 'groupName' | 'groupCode' | 'aadhaar' | 'voterId'>;
  requirement: ILoanRequirement;
  income: IIncomeExpense;
  cic: ICicResult;
  bank: IMemberBankAccount;
  extras: IApplicationExtras;
}
