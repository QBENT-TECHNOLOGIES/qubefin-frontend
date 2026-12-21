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
