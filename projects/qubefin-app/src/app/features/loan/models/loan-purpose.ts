export type PurposeStatusFilter = 'all' | 'active' | 'inactive';

export interface LoanPurpose {
  id: string;
  description: string;
  isActive: boolean;
  subPurposeCount?: number;
  createdOn: string;
  createdBy: string;
  lastModifiedBy: string | null;
  lastModifiedOn: string | null;
}

export interface LoanSubPurpose {
  id: string;
  purposeId: string;
  description: string;
  isActive: boolean;
  createdOn: string;
  createdBy: string;
  lastModifiedBy: string | null;
  lastModifiedOn: string | null;
}

export interface LoanPurposeSummary {
  totalPurposes: number;
  totalSubPurposes: number;
  inactiveCount: number;
}

export interface PagedResponse<T> {
  results: T[];
  totalRecords: number;
}

export interface LoanPurposeSearchRequest {
  searchText: string | null;
  isActive: boolean | null;
  skip: number;
  take: number;
}

export interface LoanSubPurposeSearchRequest {
  purposeId: string;
  searchText: string | null;
  isActive: boolean | null;
  skip: number;
  take: number;
}

export interface SaveLoanPurposeRequest {
  id: string | null;
  description: string;
  isActive: boolean;
}

export interface SaveLoanSubPurposeRequest {
  id: string | null;
  purposeId: string;
  description: string;
  isActive: boolean;
}
