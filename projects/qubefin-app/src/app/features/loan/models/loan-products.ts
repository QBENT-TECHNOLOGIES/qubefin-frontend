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
export interface ILoanWorkFlow {
  postId: string;
  postName: string;
  workflowStatus: string | null;
  sequence: number;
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
  loanWorkFlows: ILoanWorkFlow[];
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
