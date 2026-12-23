export interface AccountHead {
  id: string;
  name: string;
  isSystemDefined: boolean;
  groupCount: number;
}

export interface AccountGroup {
  id: string;
  name: string;
  codeSequence: number;
  code: string;
  accHeadId: string;
  accHeadName: string | null;
  parentId: string | null;
  isSystemDefined: boolean;
}

export interface PagedResponse<T> {
  results: T[];
  totalRecords: number;
}

export interface AccountGroupSearchRequest {
  accHeadId: string;
  searchText: string | null;
  pageIndex: number;
  pageSize: number; // 0 = sob data
}

export interface SaveAccountHeadRequest {
  id: string | null;
  name: string;
  isSystemDefined: boolean;
}

export interface CreateAccountGroupRequest {
  name: string;
  code: string;
  accHeadId: string;
  isSystemDefined: boolean;
}

export interface UpdateAccountGroupRequest extends CreateAccountGroupRequest {
  id: string;
  parentId: string | null;
}
export interface SaveAccountHeadModalData {
  head?: AccountHead | null;
}

export interface AccountHeadFormModel {
  name: string;
  isSystemDefined: boolean;
}
export interface SaveAccountGroupModalData {
  group?: AccountGroup | null;
  head: AccountHead;
}

export interface AccountGroupFormModel {
  accHeadId: string;
  code: string;
  name: string;
  isSystemDefined: boolean;
}

export type AccountTypeFilter = 'all' | 'system' | 'custom';
