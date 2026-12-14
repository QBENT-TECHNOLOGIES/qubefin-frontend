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
export interface ILoanProductBasicInfo {
  id: string;
  name: string;
  alias: string;
  productCode: string;
  loanTypeId: string;
  isActive: boolean;
  orgUnitIds: string[];
}

export class LoanProductBasicInfo implements ILoanProductBasicInfo {
  id: string = '';
  name: string = '';
  alias: string = '';
  productCode: string = '';
  loanTypeId: string = '';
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
        isActive: init.isActive ?? true,
        orgUnitIds: init.orgUnitIds ?? [],
      });
    }
  }
}
