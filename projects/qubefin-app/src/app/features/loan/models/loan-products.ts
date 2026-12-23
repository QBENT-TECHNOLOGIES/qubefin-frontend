import { ILedgerSelection } from '../../finance/models/ledger';
export interface ILoanType {
  id: string;
  name: string;
}

export interface ILoanProduct {
  id: string;
  name: string;
  alias: string;
  productCode: string;
  loanTypeId: string;
  loanTypeName: string | null;
  methodology: string;
  isActive: boolean;
  defaultInterestRate: number | null;
  minInterestRate: number | null;
  maxInterestRate: number | null;
  calculationMethod: string | null;
  minLoanAmount: number | null;
  maxLoanAmount: number | null;
  minTenure: number | null;
  maxTenure: number | null;
  tenureUnit: string | null;
}
export interface ILoanTypeDetails {
  id: string;
  name: string;
  alias: string;
  isActive: boolean;
}
export interface IAuditInfo {
  createdBy: string;
  createdOn: string;
  lastModifiedBy: string;
  lastModifiedOn: string | null;
}

export interface ILoanProductBranch {
  organizationUnitId: string;
  name: string;
}
export interface ILoanProductView {
  id: string;
  name: string;
  alias: string;
  productCode: string;
  loanTypeId: string;
  loanTypeName: string | null;
  methodology: string;
  repaymentFrequency: string;
  isActive: boolean;
  defaultInterestRate: number | null;
  minInterestRate: number | null;
  maxInterestRate: number | null;
  calculationMethod: string | null;
  minLoanAmount: number | null;
  maxLoanAmount: number | null;
  minTenure: number | null;
  maxTenure: number | null;
  tenureUnit: string | null;
  isAllBranches: boolean;
  branches: ILoanProductBranch[];
  auditInfo: IAuditInfo;
}
export interface ISelectOption<T = string> {
  value: T;
  label: string;
}

export enum RepaymentFrequency {
  Weekly = 'W',
  Fortnightly = 'B',
  Monthly = 'M',
}

export enum HolidayAdjustmentType {
  PreviousWorkingDay = 'PWD',
  NextWorkingDay = 'NWD',
}

export enum CalculationMethod {
  ReducingBalance = 'R',
  Flat = 'F',
}

export enum InterestAccrualFrequency {
  Daily = 'D',
  Monthly = 'M',
}
export enum TenureUnit {
  Days = 'D',
  Months = 'M',
  Years = 'Y',
}

export const TENURE_UNIT_OPTIONS: ISelectOption<TenureUnit>[] = [
  { value: TenureUnit.Days, label: 'Days' },
  { value: TenureUnit.Months, label: 'Months' },
  { value: TenureUnit.Years, label: 'Years' },
];

export const REPAYMENT_FREQUENCY_OPTIONS: ISelectOption<RepaymentFrequency>[] = [
  { value: RepaymentFrequency.Weekly, label: 'Weekly' },
  { value: RepaymentFrequency.Fortnightly, label: 'Fortnightly' },
  { value: RepaymentFrequency.Monthly, label: 'Monthly' },
];

export const HOLIDAY_ADJUSTMENT_OPTIONS: ISelectOption<HolidayAdjustmentType>[] = [
  { value: HolidayAdjustmentType.NextWorkingDay, label: 'Next Working Day' },
  { value: HolidayAdjustmentType.PreviousWorkingDay, label: 'Previous Working Day' },
];

export const CALCULATION_METHOD_OPTIONS: ISelectOption<CalculationMethod>[] = [
  { value: CalculationMethod.ReducingBalance, label: 'Reducing Balance' },
  { value: CalculationMethod.Flat, label: 'Flat' },
];

export const INTEREST_ACCRUAL_FREQUENCY_OPTIONS: ISelectOption<InterestAccrualFrequency>[] = [
  { value: InterestAccrualFrequency.Daily, label: 'Daily' },
  { value: InterestAccrualFrequency.Monthly, label: 'Monthly' },
];

export const CALCULATION_METHOD_LABELS: Record<string, string> = {
  [CalculationMethod.ReducingBalance]: 'Reducing Balance',
  [CalculationMethod.Flat]: 'Flat',
};

export const INTEREST_ACCRUAL_FREQUENCY_LABELS: Record<string, string> = {
  [InterestAccrualFrequency.Daily]: 'Daily',
  [InterestAccrualFrequency.Monthly]: 'Monthly',
};

export interface ILoanProductBasicInfo {
  id: string;
  name: string;
  alias: string;
  productCode: string;
  loanTypeId: string;
  repaymentFrequency: string;
  holidayAdjustmentType: string;
  isActive: boolean;
  orgUnitIds: string[];
}

export class LoanProductBasicInfo implements ILoanProductBasicInfo {
  id: string = '';
  name: string = '';
  alias: string = '';
  productCode: string = '';
  loanTypeId: string = '';
  repaymentFrequency: string = RepaymentFrequency.Monthly;
  holidayAdjustmentType: string = HolidayAdjustmentType.NextWorkingDay;
  isActive: boolean = true;
  orgUnitIds: string[] = [];

  constructor(init?: Partial<ILoanProductBasicInfo>) {
    if (init) {
      Object.assign(this, {
        ...init,
        id: init.id ?? '',
        name: init.name ?? '',
        alias: init.alias ?? '',
        productCode: init.productCode ?? '',
        loanTypeId: init.loanTypeId ?? '',
        repaymentFrequency: init.repaymentFrequency ?? RepaymentFrequency.Monthly,
        holidayAdjustmentType: init.holidayAdjustmentType ?? HolidayAdjustmentType.NextWorkingDay,
        isActive: init.isActive ?? true,
        orgUnitIds: init.orgUnitIds ?? [],
      });
    }
  }
}
export interface ILoanSettingParameter {
  id: string;
  loanProductId: string;
  tenureUnit: string;
  tenure: number | null;
  minLoanAmount: number | null;
  maxLoanAmount: number | null;
  minInterestRate: number | null;
  maxInterestRate: number | null;
  defaultInterestRate: number | null;
  calculationMethod: string;
  interestAccrualFrequency: string;
  processingFeePercent: number | null;
  processingFeeSGSTPercent: number | null;
  processingFeeCGSTPercent: number | null;
  processingFeeIGSTPercent: number | null;
  insurancePremiumCharge: number | null;
  documentationCharge: number | null;
  creditBureauCharges: number | null;
  valuationCharges: number | null;
  legalVerificationCharges: number | null;
  penaltyCharge: number | null;
  foreclosureCharge: number | null;
  effectedFrom: Date | string | null;
  effectedTo: Date | string | null;
}

export class LoanSettingParameter implements ILoanSettingParameter {
  id: string = '';
  loanProductId: string = '';
  tenureUnit: string = TenureUnit.Months;
  tenure: number | null = null;
  minLoanAmount: number | null = null;
  maxLoanAmount: number | null = null;
  minInterestRate: number | null = null;
  maxInterestRate: number | null = null;
  defaultInterestRate: number | null = null;
  calculationMethod: string = CalculationMethod.ReducingBalance;
  interestAccrualFrequency: string = InterestAccrualFrequency.Monthly;
  processingFeePercent: number | null = null;
  processingFeeSGSTPercent: number | null = null;
  processingFeeCGSTPercent: number | null = null;
  processingFeeIGSTPercent: number | null = null;
  insurancePremiumCharge: number | null = null;
  documentationCharge: number | null = null;
  creditBureauCharges: number | null = null;
  valuationCharges: number | null = null;
  legalVerificationCharges: number | null = null;
  penaltyCharge: number | null = null;
  foreclosureCharge: number | null = null;
  effectedFrom: Date | string | null = new Date();
  effectedTo: Date | string | null = null;

  constructor(init?: Partial<ILoanSettingParameter>) {
    if (init) {
      Object.assign(this, {
        ...init,
        id: init.id ?? '',
        loanProductId: init.loanProductId ?? '',
        tenureUnit: init.tenureUnit ?? TenureUnit.Months,
        tenure: init.tenure ?? null,
        minLoanAmount: init.minLoanAmount ?? null,
        maxLoanAmount: init.maxLoanAmount ?? null,
        minInterestRate: init.minInterestRate ?? null,
        maxInterestRate: init.maxInterestRate ?? null,
        defaultInterestRate: init.defaultInterestRate ?? null,
        calculationMethod: init.calculationMethod ?? CalculationMethod.ReducingBalance,
        interestAccrualFrequency: init.interestAccrualFrequency ?? InterestAccrualFrequency.Monthly,
        processingFeePercent: init.processingFeePercent ?? null,
        processingFeeSGSTPercent: init.processingFeeSGSTPercent ?? null,
        processingFeeCGSTPercent: init.processingFeeCGSTPercent ?? null,
        processingFeeIGSTPercent: init.processingFeeIGSTPercent ?? null,
        insurancePremiumCharge: init.insurancePremiumCharge ?? null,
        documentationCharge: init.documentationCharge ?? null,
        creditBureauCharges: init.creditBureauCharges ?? null,
        valuationCharges: init.valuationCharges ?? null,
        legalVerificationCharges: init.legalVerificationCharges ?? null,
        penaltyCharge: init.penaltyCharge ?? null,
        foreclosureCharge: init.foreclosureCharge ?? null,
        effectedFrom: init.effectedFrom ? new Date(init.effectedFrom) : null,
        effectedTo: init.effectedTo ? new Date(init.effectedTo) : null,
      });
    }
  }
}
/** Application step master row flagged with its selection (product steps and workflow stage screens). */
export interface IApplicationStep {
  id: string;
  stepName: string;
  category: string;
  isSelect: boolean;
  isEditable: boolean;
  loanWorkflowStepId: string;
}

export interface ILoanProductSteps {
  loanProductId: string;
  loanProductName: string;
  applicationSteps: IApplicationStep[];
}

export interface ILoanWorkflowDocument {
  documentId: string;
  documentName: string;
  isSelect: boolean;
  isUploadPermission: boolean;
  isMandatory: boolean;
  loanWorkflowDocumentId: string;
}

/** One approval-workflow stage (a forward or a reverse row). Stages sharing a sequence form one level. */
export interface ILoanWorkflowStage {
  loanWorkflowId: string;
  postId: string;
  postName: string;
  isSelect: boolean;
  sequence: number;
  isReverse: boolean;
  isApprovalAccess: boolean;
  isAutofill: boolean;
  workflowStatus: string | null;
  stepCount: number;
  documentCount: number;
}

export interface ILoanWorkflowSave extends Omit<ILoanWorkflowStage, 'stepCount' | 'documentCount'> {
  isDisabled: boolean;
  postSteps: IApplicationStep[];
  postReverseSteps: IApplicationStep[];
  postDocuments: ILoanWorkflowDocument[];
}

export interface ILoanWorkflowLevel {
  sequence: number;
  forward: ILoanWorkflowStage[];
  reverse: ILoanWorkflowStage[];
}

export interface IPost {
  id: string;
  name: string;
  isActive: boolean;
}

/** The general ledgers a loan product posts to (one pair of group + ledger per account). */
export interface ILoanLedgerMapping {
  loanProductId: string;
  loanProductName: string;
  principalGlAccount: ILedgerSelection;
  interestGlAccount: ILedgerSelection;
  processingFeesGlAccount: ILedgerSelection;
  documentationGlAccount: ILedgerSelection;
  insuranceGlAccount: ILedgerSelection;
  sgstGlAccount: ILedgerSelection;
  cgstGlAccount: ILedgerSelection;
  igstGlAccount: ILedgerSelection;
  loanWriteOffGlAccount: ILedgerSelection;
  loanRecoveryGlAccount: ILedgerSelection;
  roundoffGlAccount: ILedgerSelection;
}

export type LoanLedgerKey = Exclude<keyof ILoanLedgerMapping, 'loanProductId' | 'loanProductName'>;

/** Repayment, collection and eligibility rules of a loan product. */
export interface ILoanProductRules {
  loanProductId: string;
  loanProductName: string;
  methodology: string;
  topupAllowed: boolean;
  moratoriumPeriodInMonth: number;
  partialCollectionAllowed: boolean;
  advanceCollectionAllowed: boolean;
  prepaymentCollectionAllowed: boolean;
  minApplicantAge: number;
  maxApplicantAge: number;
  minCoApplicantAge: number;
  maxCoApplicantAge: number;
  residenceType: string | null;
  minResidencePeriodInMonth: number | null;
  minBusinessExperienceInMonth: number | null;
  maxDistanceFromBranch: number | null;
  maxHouseholdIncome: number | null;
  maxFoirPercent: number | null;
  maxHouseholdIndebtedness: number | null;
  maxNumberOfLenders: number | null;
  nomineeRequired: boolean;
  groupMembershipRequired: boolean;
  creditBureauCheck: boolean;
  maxBureauReportValidityInDays: number;
  maxExistingOverdueAmount: number | null;
  writtenOffCheck: boolean;
  kycVerificationRequired: boolean;
  duplicateCustomerCheck: boolean;
  residenceVerificationRequired: boolean;
  groupRecognitionTestRequired: boolean;
  negativeLocationCheck: boolean;
  bankAccountVerificationRequired: boolean;
}

export type AssessmentRequirement = 'R' | 'O' | 'N';

export interface IAssessmentParameter {
  code: string;
  name: string;
  requirement: AssessmentRequirement;
}

export interface IScoreBand {
  label: string;
  minValue: number | null;
  maxValue: number | null;
  points: number;
}

export interface IScoreParameter {
  code: string;
  name: string;
  inputType: 'Number' | 'Option';
  bands: IScoreBand[];
}

export interface IScoreGroup {
  groupNo: number;
  title: string;
  parameters: IScoreParameter[];
}

export interface ICeilingBand {
  riskGrade: string;
  description: string;
  minScore: number | null;
  maxScore: number;
  minEquifaxScore: number | null;
  maxEquifaxScore: number | null;
  recommendation: string;
  incomePercent: number | null;
  maxLoanCeiling: number | null;
}

export interface ILoanCreditAssessmentResponse {
  loanProductId: string;
  loanProductName: string;
  isDefault: boolean;
  assessmentParameters: IAssessmentParameter[];
  scoreGroups: IScoreGroup[];
  maxOutstandingLimit: number | null;
  ceilingBands: ICeilingBand[];
}

export interface ILoanCreditAssessmentRequest {
  assessmentParameters: IAssessmentParameter[];
  scoreParameters: (IScoreParameter & { groupNo: number })[];
  maxOutstandingLimit: number | null;
  ceilingBands: ICeilingBand[];
}

/** Full names of the one-letter tenure unit codes (D, M, Y). */
const TENURE_UNIT_NAMES: Record<string, [string, string]> = {
  [TenureUnit.Days]: ['Day', 'Days'],
  [TenureUnit.Months]: ['Month', 'Months'],
  [TenureUnit.Years]: ['Year', 'Years'],
};

/** "13, 16 Days", "1 Month", "4 Months": the unit code written out in full. */
export function formatTenureRange(
  min?: number | null,
  max?: number | null,
  unit?: string | null,
): string {
  if (min == null && max == null) return '-';
  const names = TENURE_UNIT_NAMES[unit || TenureUnit.Months];
  const lastValue = max ?? min;
  const label = names ? (lastValue === 1 && min === max ? names[0] : names[1]) : (unit ?? '');
  if (min === max) return `${min} ${label}`;
  return `${min ?? '-'}, ${max ?? '-'} ${label}`;
}

/** "16% Flat", "12% Reducing Balance": the calculation method code written out in full. */
export function formatInterestRate(rate?: number | null, method?: string | null): string {
  if (rate == null) return '-';
  const name = method ? (CALCULATION_METHOD_LABELS[method] ?? method) : '';
  return name ? `${rate}% ${name}` : `${rate}%`;
}

export interface BranchTreeNode {
  key: string;
  name: string;
  level: 'state' | 'district' | 'unit';
  typeName?: string;
  children: BranchTreeNode[];
  unitIds: string[];
}

export interface ILedgerField {
  key: LoanLedgerKey;
  label: string;
  required?: boolean;
}

export interface ILedgerSection {
  no: number;
  title: string;
  description: string;
  fields: ILedgerField[];
}

export type NumberKey =
  | 'moratoriumPeriodInMonth'
  | 'minApplicantAge'
  | 'maxApplicantAge'
  | 'minCoApplicantAge'
  | 'maxCoApplicantAge'
  | 'minResidencePeriodInMonth'
  | 'minBusinessExperienceInMonth'
  | 'maxDistanceFromBranch'
  | 'maxHouseholdIncome'
  | 'maxFoirPercent'
  | 'maxHouseholdIndebtedness'
  | 'maxNumberOfLenders'
  | 'maxBureauReportValidityInDays'
  | 'maxExistingOverdueAmount';

export type ToggleKey =
  | 'topupAllowed'
  | 'partialCollectionAllowed'
  | 'advanceCollectionAllowed'
  | 'prepaymentCollectionAllowed'
  | 'nomineeRequired'
  | 'groupMembershipRequired'
  | 'creditBureauCheck'
  | 'writtenOffCheck'
  | 'kycVerificationRequired'
  | 'duplicateCustomerCheck'
  | 'residenceVerificationRequired'
  | 'groupRecognitionTestRequired'
  | 'negativeLocationCheck'
  | 'bankAccountVerificationRequired';

export type SelectKey = 'methodology' | 'residenceType';

export interface IRuleField {
  kind: 'number' | 'select';
  key: NumberKey | SelectKey;
  label: string;
  icon: string;
  required?: boolean;
  /** Optional fields keep an empty value as "no limit". */
  optional?: boolean;
  options?: string[];
  step?: string;
}

export interface IToggleField {
  key: ToggleKey;
  label: string;
  hint: string;
}

export interface IRuleSection {
  no: number;
  title: string;
  description: string;
  fields: IRuleField[];
  toggles: IToggleField[];
}

export interface IStepGroup {
  category: string;
  steps: IApplicationStep[];
}

export interface ILoanWorkflowStageModalData {
  productId: string;
  /** The stage being edited, or null for a new stage. */
  stage: ILoanWorkflowStage | null;
  /** Level suggested for a new stage. */
  nextLevel: number;
  /** Levels that already have a forward stage (a reverse stage must pick one of them). */
  forwardLevels: number[];
}

export interface ParameterFormModel {
  parameters: ILoanSettingParameter[];
}

export interface ITenureVersion {
  p: ILoanSettingParameter;
  index: number;
}

export interface ITenureGroup {
  key: string;
  versions: ITenureVersion[];
}

export interface ILoanProductSearchModel {
  searchText: string;
  loanTypeId: string;
}
