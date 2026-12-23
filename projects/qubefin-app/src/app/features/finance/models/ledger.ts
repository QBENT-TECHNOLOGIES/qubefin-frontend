/** Ledger option from `account-ledgers`. */
export interface ILedgerOption {
  id: string;
  code: string;
  description: string;
  alias: string;
}

/** A ledger picked in a searchable dropdown. */
export interface ILedgerSelection {
  ledgerId: string | null;
  /** "Code - Description", shown in the dropdown before its list is loaded. */
  ledgerName: string | null;
}
export type LedgerTypeFilter = 'all' | 'system' | 'custom';
export interface IAccountGroupOption {
  id: string;
  name: string;
  code: string;
  parentId?: string | null;
  parentName?: string | null;
  isSystemDefined?: boolean;
}

export interface IAccountLedger {
  id: string;
  codeSequence: number;
  code: string;
  description: string;
  alias: string;
  accGroupId: string;
  accGroupName?: string;
  accGroupCode?: string;
  openingBalance: number | null;
  openingDate: string | null;
  isSystemDefined: boolean;
  createdBy: string;
  createdByName?: string;
  createdOn: string;
  lastModifiedBy: string | null;
  lastModifiedByName?: string | null;
  lastModifiedOn: string | null;
}

export interface IAccountLedgerRequest {
  code: string | null;
  description: string;
  alias: string;
  accGroupId: string;
  openingBalance: number | null;
  openingDate: string | null;
  isSystemDefined: boolean;
}

export interface IAccountLedgerFormModel {
  id: string;
  code: string;
  description: string;
  alias: string;
  accGroupId: string;
  openingBalance: number | null;
  openingDate: Date | string | null;
  isSystemDefined: boolean;
}

function parseDateValue(value: Date | string | null | undefined): Date | null {
  if (!value) return null;
  if (value instanceof Date) return value;
  const parts = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (parts) {
    return new Date(Number(parts[1]), Number(parts[2]) - 1, Number(parts[3]));
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export class AccountLedgerFormModel implements IAccountLedgerFormModel {
  id: string = '';
  code: string = '';
  description: string = '';
  alias: string = '';
  accGroupId: string = '';
  openingBalance: number | null = null;
  openingDate: Date | string | null = null;
  isSystemDefined: boolean = false;

  constructor(init?: Partial<IAccountLedger>) {
    if (init) {
      Object.assign(this, {
        id: init.id ?? '',
        code: init.code ?? '',
        description: init.description ?? '',
        alias: init.alias ?? '',
        accGroupId: init.accGroupId ?? '',
        openingBalance: init.openingBalance ?? null,
        openingDate: parseDateValue(init.openingDate),
        isSystemDefined: init.isSystemDefined ?? false,
      });
    }
  }
}
