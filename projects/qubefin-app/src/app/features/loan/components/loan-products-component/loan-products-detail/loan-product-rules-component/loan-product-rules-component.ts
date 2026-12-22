import { CommonModule } from '@angular/common';
import { Component, computed, inject, input, output, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ErrorStateMatcher } from '@angular/material/core';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { LucideDynamicIcon } from '@lucide/angular';
import { AlertService, EMPTY_UUID } from 'qubefin-core';
import { catchError, of, tap } from 'rxjs';
import { ILoanProductRules } from '../../../../models/loan-products';
import { LoanProductService } from '../../../../services/loan-product-service';

type NumberKey =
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

type ToggleKey =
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

type SelectKey = 'methodology' | 'residenceType';

interface IRuleField {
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

interface IToggleField {
  key: ToggleKey;
  label: string;
  hint: string;
}

interface IRuleSection {
  no: number;
  title: string;
  description: string;
  fields: IRuleField[];
  toggles: IToggleField[];
}

const METHODOLOGIES = ['JLG', 'SHG', 'Individual'];
const RESIDENCE_TYPES = ['Own', 'Rental', 'Vested'];

const emptyRules = (productId: string): ILoanProductRules => ({
  loanProductId: productId,
  loanProductName: '',
  methodology: '',
  topupAllowed: false,
  moratoriumPeriodInMonth: 0,
  partialCollectionAllowed: false,
  advanceCollectionAllowed: false,
  prepaymentCollectionAllowed: false,
  minApplicantAge: 0,
  maxApplicantAge: 0,
  minCoApplicantAge: 0,
  maxCoApplicantAge: 0,
  residenceType: null,
  minResidencePeriodInMonth: null,
  minBusinessExperienceInMonth: null,
  maxDistanceFromBranch: null,
  maxHouseholdIncome: null,
  maxFoirPercent: null,
  maxHouseholdIndebtedness: null,
  maxNumberOfLenders: null,
  nomineeRequired: false,
  groupMembershipRequired: false,
  creditBureauCheck: false,
  maxBureauReportValidityInDays: 0,
  maxExistingOverdueAmount: null,
  writtenOffCheck: false,
  kycVerificationRequired: false,
  duplicateCustomerCheck: false,
  residenceVerificationRequired: false,
  groupRecognitionTestRequired: false,
  negativeLocationCheck: false,
  bankAccountVerificationRequired: false,
});

@Component({
  selector: 'qfin-loan-product-rules-component',
  imports: [
    CommonModule,
    FormsModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatSlideToggleModule,
    LucideDynamicIcon,
  ],
  templateUrl: './loan-product-rules-component.html',
})
export class LoanProductRulesComponent {
  productId = input<string>(EMPTY_UUID);

  onRulesUpdate = output<void>();
  onBack = output<void>();

  private readonly loanProductService = inject(LoanProductService);
  private readonly alertService = inject(AlertService);

  protected readonly sections: IRuleSection[] = [
    {
      no: 1,
      title: 'Repayment & Collection Rules',
      description: 'How the loan is run and which kinds of collection are allowed.',
      fields: [
        { kind: 'select', key: 'methodology', label: 'Methodology', icon: 'layers', required: true, options: METHODOLOGIES },
        { kind: 'number', key: 'moratoriumPeriodInMonth', label: 'Moratorium Period (months)', icon: 'calendar-clock' },
      ],
      toggles: [
        { key: 'topupAllowed', label: 'Top-up allowed', hint: 'A running loan can be topped up' },
        { key: 'partialCollectionAllowed', label: 'Partial collection', hint: 'Less than the due amount can be collected' },
        { key: 'advanceCollectionAllowed', label: 'Advance collection', hint: 'Collect before the due date' },
        { key: 'prepaymentCollectionAllowed', label: 'Prepayment', hint: 'Close the loan before its tenure ends' },
      ],
    },
    {
      no: 2,
      title: 'Applicant Eligibility',
      description: 'Who can apply: age, residence, experience and distance from the branch.',
      fields: [
        { kind: 'number', key: 'minApplicantAge', label: 'Min Applicant Age', icon: 'user', required: true },
        { kind: 'number', key: 'maxApplicantAge', label: 'Max Applicant Age', icon: 'user', required: true },
        { kind: 'number', key: 'minCoApplicantAge', label: 'Min Co-applicant Age', icon: 'users' },
        { kind: 'number', key: 'maxCoApplicantAge', label: 'Max Co-applicant Age', icon: 'users' },
        { kind: 'select', key: 'residenceType', label: 'Residence Type', icon: 'building-2', optional: true, options: RESIDENCE_TYPES },
        { kind: 'number', key: 'minResidencePeriodInMonth', label: 'Min Residence Period (months)', icon: 'calendar-clock', optional: true },
        { kind: 'number', key: 'minBusinessExperienceInMonth', label: 'Min Business Experience (months)', icon: 'calendar-clock', optional: true },
        { kind: 'number', key: 'maxDistanceFromBranch', label: 'Max Distance From Branch (km)', icon: 'map-pin', optional: true },
      ],
      toggles: [],
    },
    {
      no: 3,
      title: 'Income & Credit Checks',
      description: 'Limits on income and debt, and the checks done before approval.',
      fields: [
        { kind: 'number', key: 'maxHouseholdIncome', label: 'Max Household Income', icon: 'indian-rupee', optional: true },
        { kind: 'number', key: 'maxFoirPercent', label: 'Max FOIR (%)', icon: 'percent', optional: true, step: '0.01' },
        { kind: 'number', key: 'maxHouseholdIndebtedness', label: 'Max Household Indebtedness', icon: 'indian-rupee', optional: true },
        { kind: 'number', key: 'maxNumberOfLenders', label: 'Max Number of Lenders', icon: 'landmark', optional: true },
        { kind: 'number', key: 'maxExistingOverdueAmount', label: 'Max Existing Overdue', icon: 'indian-rupee', optional: true },
        { kind: 'number', key: 'maxBureauReportValidityInDays', label: 'Bureau Report Validity (days)', icon: 'calendar-clock' },
      ],
      toggles: [
        { key: 'nomineeRequired', label: 'Nominee required', hint: 'A nominee must be added' },
        { key: 'groupMembershipRequired', label: 'Group membership required', hint: 'Applicant must belong to a group' },
        { key: 'creditBureauCheck', label: 'Credit bureau check', hint: 'Pull a bureau report before approval' },
      ],
    },
    {
      no: 4,
      title: 'Verification & Risk Checks',
      description: 'Checks run on every application. A failed check stops, holds or refers the case.',
      fields: [],
      toggles: [
        { key: 'kycVerificationRequired', label: 'KYC verification', hint: 'KYC must be completed, else Hold' },
        { key: 'residenceVerificationRequired', label: 'Residence verification', hint: 'Must be completed, else Hold' },
        { key: 'bankAccountVerificationRequired', label: 'Bank account verification', hint: 'Must be completed, else Hold' },
        { key: 'groupRecognitionTestRequired', label: 'Group recognition test', hint: 'Must pass for JLG / SHG, else Hold' },
        { key: 'writtenOffCheck', label: 'Block written-off loans', hint: 'A written-off loan is a Hard Stop' },
        { key: 'duplicateCustomerCheck', label: 'Block duplicate customer', hint: 'A duplicate customer is a Hard Stop' },
        { key: 'negativeLocationCheck', label: 'Block negative location', hint: 'A negative location is a Hard Stop' },
      ],
    },
  ];

  protected readonly rules = signal<ILoanProductRules>(emptyRules(EMPTY_UUID));
  protected readonly showErrors = signal(false);
  protected readonly saving = signal(false);

  /** Messages of the fields that are not valid yet, by field key. */
  protected readonly errors = computed<Record<string, string>>(() => {
    const r = this.rules();
    const e: Record<string, string> = {};

    if (!r.methodology) e['methodology'] = 'Methodology is required';
    if (r.moratoriumPeriodInMonth < 0) e['moratoriumPeriodInMonth'] = 'Cannot be negative';

    if (r.minApplicantAge < 1 || r.minApplicantAge > 120) e['minApplicantAge'] = 'Enter an age from 1 to 120';
    if (r.maxApplicantAge < 1 || r.maxApplicantAge > 120) e['maxApplicantAge'] = 'Enter an age from 1 to 120';
    else if (r.maxApplicantAge < r.minApplicantAge) e['maxApplicantAge'] = 'Cannot be less than the minimum age';

    if (r.minCoApplicantAge < 0 || r.minCoApplicantAge > 120) e['minCoApplicantAge'] = 'Enter an age from 0 to 120';
    if (r.maxCoApplicantAge < 0 || r.maxCoApplicantAge > 120) e['maxCoApplicantAge'] = 'Enter an age from 0 to 120';
    else if (r.maxCoApplicantAge < r.minCoApplicantAge) e['maxCoApplicantAge'] = 'Cannot be less than the minimum age';

    for (const key of [
      'minResidencePeriodInMonth',
      'minBusinessExperienceInMonth',
      'maxDistanceFromBranch',
      'maxHouseholdIncome',
      'maxHouseholdIndebtedness',
      'maxNumberOfLenders',
      'maxExistingOverdueAmount',
    ] as const) {
      const v = r[key];
      if (v !== null && v < 0) e[key] = 'Cannot be negative';
    }
    if (r.maxFoirPercent !== null && (r.maxFoirPercent < 0 || r.maxFoirPercent > 100)) {
      e['maxFoirPercent'] = 'Enter a value from 0 to 100';
    }
    if (r.maxBureauReportValidityInDays < 0) {
      e['maxBureauReportValidityInDays'] = 'Cannot be negative';
    } else if (r.creditBureauCheck && r.maxBureauReportValidityInDays < 1) {
      e['maxBureauReportValidityInDays'] = 'Required when the bureau check is on';
    }
    return e;
  });

  private readonly matchers = new Map<string, ErrorStateMatcher>();

  protected readonly rulesResource = rxResource({
    params: () => this.productId(),
    stream: ({ params: id }) => {
      if (!id || id === EMPTY_UUID) {
        this.rules.set(emptyRules(EMPTY_UUID));
        return of(null);
      }
      return this.loanProductService.getRules(id).pipe(
        tap((r) => this.rules.set({ ...emptyRules(id), ...r })),
        catchError(() => {
          this.rules.set(emptyRules(id));
          return of(null);
        }),
      );
    },
  });

  /** Red outline and message under a field once the user has tried to save. */
  protected matcher(key: string): ErrorStateMatcher {
    let m = this.matchers.get(key);
    if (!m) {
      m = { isErrorState: () => this.showErrors() && !!this.errors()[key] };
      this.matchers.set(key, m);
    }
    return m;
  }

  protected value(key: NumberKey | SelectKey): string | number | null {
    return this.rules()[key];
  }

  protected setNumber(field: IRuleField, raw: string | number | null) {
    const empty = raw === null || raw === '' || Number.isNaN(Number(raw));
    const value = empty ? (field.optional ? null : 0) : Number(raw);
    this.rules.update((r) => ({ ...r, [field.key]: value }));
  }

  protected setSelect(key: SelectKey, value: string | null) {
    this.rules.update((r) =>
      key === 'methodology' ? { ...r, methodology: value ?? '' } : { ...r, residenceType: value || null },
    );
  }

  protected setToggle(key: ToggleKey, value: boolean) {
    this.rules.update((r) => ({ ...r, [key]: value }));
  }

  protected toggleValue(key: ToggleKey): boolean {
    return this.rules()[key];
  }

  protected onSubmit() {
    this.showErrors.set(true);
    const messages = Object.values(this.errors());
    if (messages.length > 0) {
      this.alertService.warning(null, 'Please correct the highlighted fields.');
      return;
    }

    this.saving.set(true);
    this.loanProductService.saveRules(this.productId(), this.rules()).subscribe({
      next: (resp: any) => {
        this.saving.set(false);
        this.alertService
          .success('Success', typeof resp === 'string' ? resp : 'Loan product rules saved successfully.')
          .then(() => this.onRulesUpdate.emit());
      },
      error: () => this.saving.set(false),
    });
  }
}
