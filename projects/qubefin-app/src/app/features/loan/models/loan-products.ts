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
