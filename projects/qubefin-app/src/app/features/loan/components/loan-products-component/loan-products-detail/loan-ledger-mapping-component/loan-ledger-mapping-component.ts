import { CommonModule } from '@angular/common';
import { Component, computed, inject, input, output, signal, viewChildren } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { LucideDynamicIcon } from '@lucide/angular';
import { AlertService, EMPTY_UUID } from 'qubefin-core';
import { catchError, of, tap } from 'rxjs';
import { LedgerPicker } from '../../../../../finance/components/ledger-picker/ledger-picker';
import { ILedgerSelection } from '../../../../../finance/models/ledger';
import { ILoanLedgerMapping, LoanLedgerKey } from '../../../../models/loan-products';
import { LoanProductService } from '../../../../services/loan-product-service';

interface ILedgerField {
  key: LoanLedgerKey;
  label: string;
  required?: boolean;
}

interface ILedgerSection {
  no: number;
  title: string;
  description: string;
  fields: ILedgerField[];
}

const EMPTY_SELECTION: ILedgerSelection = { ledgerId: null, ledgerName: null };

const emptyMapping = (productId: string): ILoanLedgerMapping => ({
  loanProductId: productId,
  loanProductName: '',
  principalGlAccount: { ...EMPTY_SELECTION },
  interestGlAccount: { ...EMPTY_SELECTION },
  processingFeesGlAccount: { ...EMPTY_SELECTION },
  documentationGlAccount: { ...EMPTY_SELECTION },
  insuranceGlAccount: { ...EMPTY_SELECTION },
  sgstGlAccount: { ...EMPTY_SELECTION },
  cgstGlAccount: { ...EMPTY_SELECTION },
  igstGlAccount: { ...EMPTY_SELECTION },
  loanWriteOffGlAccount: { ...EMPTY_SELECTION },
  loanRecoveryGlAccount: { ...EMPTY_SELECTION },
  roundoffGlAccount: { ...EMPTY_SELECTION },
});

@Component({
  selector: 'qfin-loan-ledger-mapping-component',
  imports: [CommonModule, LucideDynamicIcon, LedgerPicker],
  templateUrl: './loan-ledger-mapping-component.html',
})
export class LoanLedgerMappingComponent {
  productId = input<string>(EMPTY_UUID);

  onLedgerUpdate = output<void>();
  onBack = output<void>();

  private readonly loanProductService = inject(LoanProductService);
  private readonly alertService = inject(AlertService);

  /** The three parts of the form, in the order a user fills them. */
  protected readonly sections: ILedgerSection[] = [
    {
      no: 1,
      title: 'Loan Accounts',
      description: 'Where the loan principal and its interest are posted.',
      fields: [
        { key: 'principalGlAccount', label: 'Principal Ledger', required: true },
        { key: 'interestGlAccount', label: 'Interest Ledger', required: true },
      ],
    },
    {
      no: 2,
      title: 'Fees & Taxes',
      description: 'Charges collected from the member and the taxes on them.',
      fields: [
        { key: 'processingFeesGlAccount', label: 'Processing Fees Ledger' },
        { key: 'documentationGlAccount', label: 'Documentation Ledger' },
        { key: 'insuranceGlAccount', label: 'Insurance Ledger' },
        { key: 'sgstGlAccount', label: 'SGST Ledger' },
        { key: 'cgstGlAccount', label: 'CGST Ledger' },
        { key: 'igstGlAccount', label: 'IGST Ledger' },
      ],
    },
    {
      no: 3,
      title: 'Write-off, Recovery & Round-off',
      description: 'Bad debt, recovered amounts and rounding differences.',
      fields: [
        { key: 'loanWriteOffGlAccount', label: 'Loan Write-off Ledger' },
        { key: 'loanRecoveryGlAccount', label: 'Loan Recovery Ledger' },
        { key: 'roundoffGlAccount', label: 'Round-off Ledger' },
      ],
    },
  ];

  private readonly pickers = viewChildren(LedgerPicker);

  protected readonly mapping = signal<ILoanLedgerMapping>(emptyMapping(EMPTY_UUID));
  protected readonly showErrors = signal(false);
  protected readonly saving = signal(false);

  protected readonly mappedCount = computed(() => {
    const m = this.mapping();
    return this.sections.flatMap((s) => s.fields).filter((f) => !!m[f.key].ledgerId).length;
  });
  protected readonly totalCount = this.sections.reduce((n, s) => n + s.fields.length, 0);

  protected readonly mappingResource = rxResource({
    params: () => this.productId(),
    stream: ({ params: id }) => {
      if (!id || id === EMPTY_UUID) {
        this.mapping.set(emptyMapping(EMPTY_UUID));
        return of(null);
      }
      return this.loanProductService.getLedgerMapping(id).pipe(
        tap((m) => this.mapping.set({ ...emptyMapping(id), ...m })),
        catchError(() => {
          this.mapping.set(emptyMapping(id));
          return of(null);
        }),
      );
    },
  });

  protected setLedger(key: LoanLedgerKey, value: ILedgerSelection) {
    this.mapping.update((m) => ({ ...m, [key]: value }));
  }

  protected isMissing(field: ILedgerField): boolean {
    return !!field.required && this.showErrors() && !this.mapping()[field.key].ledgerId;
  }

  protected onSubmit() {
    this.showErrors.set(true);
    const fields = this.sections.flatMap((s) => s.fields);
    const missing = fields.filter((f) => f.required && !this.mapping()[f.key].ledgerId);
    if (missing.length > 0) {
      this.alertService
        .warning(null, `Please select ${missing.map((f) => f.label).join(' and ')}.`)
        // The pop-up gives focus back to the page as it closes, so point at the field just after that.
        .then(() => setTimeout(() => this.pickers()[fields.indexOf(missing[0])]?.focus(), 600));
      return;
    }

    this.saving.set(true);
    this.loanProductService.saveLedgerMapping(this.productId(), this.mapping()).subscribe({
      next: (resp: any) => {
        this.saving.set(false);
        this.alertService
          .success('Success', typeof resp === 'string' ? resp : 'Ledger mapping saved successfully.')
          .then(() => this.onLedgerUpdate.emit());
      },
      error: () => this.saving.set(false),
    });
  }
}
