import { CommonModule, DatePipe } from '@angular/common';
import { Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import {
  applyEach,
  form,
  FormField,
  max,
  min,
  required,
  schema,
  validate,
} from '@angular/forms/signals';
import { DateAdapter, provideNativeDateAdapter } from '@angular/material/core';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatTooltipModule } from '@angular/material/tooltip';
import { LucideDynamicIcon } from '@lucide/angular';
import { AlertService, EMPTY_UUID } from 'qubefin-core';
import { of, tap } from 'rxjs';
import {
  CALCULATION_METHOD_OPTIONS,
  ILoanSettingParameter,
  INTEREST_ACCRUAL_FREQUENCY_OPTIONS,
  LoanSettingParameter,
  TENURE_UNIT_OPTIONS,
} from '../../../../models/loan-products';
import { LoanProductService } from '../../../../services/loan-product-service';
import { LoanProductStore } from '../../../../stores/loan-product-store';

interface ParameterFormModel {
  parameters: ILoanSettingParameter[];
}

const TEMP_ID_PREFIX = 'temp-';

function isDuplicateTenure(all: ILoanSettingParameter[], unit: unknown, tenure: unknown): boolean {
  if (!unit || tenure === null || tenure === undefined || String(tenure).trim() === '') {
    return false;
  }
  const count = all.filter(
    (p) =>
      p.tenureUnit === unit &&
      p.tenure !== null &&
      p.tenure !== undefined &&
      String(p.tenure).trim() !== '' &&
      Number(p.tenure) === Number(tenure),
  ).length;
  return count > 1;
}

@Component({
  selector: 'qfin-parameters-component',
  imports: [
    CommonModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatDatepickerModule,
    MatTooltipModule,
    FormField,
    LucideDynamicIcon,
  ],
  providers: [provideNativeDateAdapter(), DatePipe],
  templateUrl: './parameters-component.html',
  styles: `
    /* Denser form fields inside an open parameter row. */
    .compact-fields {
      --mat-form-field-container-height: 44px;
      --mat-form-field-container-vertical-padding: 10px;
      --mat-form-field-outlined-label-text-size: 13px;
    }
  `,
})
export class ParametersComponent {
  productId = input<string>(EMPTY_UUID);

  onParameterUpdate = output<void>();
  onBack = output<void>();

  isEditMode = computed(() => !!this.productId() && this.productId() !== EMPTY_UUID);

  private readonly loanProductStore = inject(LoanProductStore);
  private readonly loanProductService = inject(LoanProductService);
  private readonly alertService = inject(AlertService);
  private readonly dateAdapter = inject(DateAdapter<Date>);
  private readonly datePipe = inject(DatePipe);

  readonly tenureUnitOptions = TENURE_UNIT_OPTIONS;
  readonly calculationMethodOptions = CALCULATION_METHOD_OPTIONS;
  readonly accrualFrequencyOptions = INTEREST_ACCRUAL_FREQUENCY_OPTIONS;

  private tempIdCounter = 0;

  protected readonly parameterModel = signal<ParameterFormModel>({
    parameters: [],
  });

  protected readonly parameterSchema = schema<ParameterFormModel>((path) => {
    required(path.parameters);

    applyEach(path.parameters, (paramPath) => {
      required(paramPath.tenureUnit, { message: 'Select unit' });
      validate(paramPath.tenureUnit, ({ value, valueOf }) => {
        if (isDuplicateTenure(valueOf(path.parameters), value(), valueOf(paramPath.tenure))) {
          return { kind: 'duplicateTenureUnit', message: 'Duplicate unit & tenure' };
        }
        return null;
      });

      required(paramPath.tenure, { message: 'Required' });
      validate(paramPath.tenure, ({ value, valueOf }) => {
        const v = value();
        if (v !== null && v !== undefined && Number(v) <= 0) {
          return { kind: 'minTenure', message: 'Must be > 0' };
        }
        if (isDuplicateTenure(valueOf(path.parameters), valueOf(paramPath.tenureUnit), v)) {
          return { kind: 'duplicateTenure', message: 'Duplicate unit & tenure' };
        }
        return null;
      });

      required(paramPath.minLoanAmount, { message: 'Required' });
      validate(paramPath.minLoanAmount, ({ value }) => {
        const v = value();
        if (v !== null && v !== undefined && Number(v) <= 0) {
          return { kind: 'minLoanAmount', message: 'Must be > 0' };
        }
        return null;
      });

      required(paramPath.maxLoanAmount, { message: 'Required' });
      validate(paramPath.maxLoanAmount, ({ value, valueOf }) => {
        const maxVal = value();
        const minVal = valueOf(paramPath.minLoanAmount);
        if (maxVal !== null && maxVal !== undefined && Number(maxVal) <= 0) {
          return { kind: 'minMaxLoanAmount', message: 'Must be > 0' };
        }
        if (
          maxVal !== null &&
          maxVal !== undefined &&
          minVal !== null &&
          minVal !== undefined &&
          Number(maxVal) < Number(minVal)
        ) {
          return { kind: 'maxLoanAmount', message: 'Must be >= Min' };
        }
        return null;
      });

      required(paramPath.minInterestRate, { message: 'Required' });
      validate(paramPath.minInterestRate, ({ value }) => {
        const v = value();
        if (v !== null && v !== undefined && Number(v) < 0) {
          return { kind: 'minInterestRate', message: 'Min 0%' };
        }
        return null;
      });
      max(paramPath.minInterestRate, 100, { message: 'Max 100%' });

      required(paramPath.maxInterestRate, { message: 'Required' });
      validate(paramPath.maxInterestRate, ({ value, valueOf }) => {
        const maxVal = value();
        const minVal = valueOf(paramPath.minInterestRate);
        if (maxVal !== null && maxVal !== undefined && Number(maxVal) < 0) {
          return { kind: 'minMaxInterestRate', message: 'Min 0%' };
        }
        if (
          maxVal !== null &&
          maxVal !== undefined &&
          minVal !== null &&
          minVal !== undefined &&
          Number(maxVal) < Number(minVal)
        ) {
          return { kind: 'maxInterestRate', message: 'Must be >= Min' };
        }
        return null;
      });
      max(paramPath.maxInterestRate, 100, { message: 'Max 100%' });

      required(paramPath.defaultInterestRate, { message: 'Required' });
      validate(paramPath.defaultInterestRate, ({ value, valueOf }) => {
        const def = value();
        const minVal = valueOf(paramPath.minInterestRate);
        const maxVal = valueOf(paramPath.maxInterestRate);
        if (
          def !== null &&
          def !== undefined &&
          minVal !== null &&
          minVal !== undefined &&
          maxVal !== null &&
          maxVal !== undefined &&
          (Number(def) < Number(minVal) || Number(def) > Number(maxVal))
        ) {
          return {
            kind: 'defaultInterestRate',
            message: 'Between Min & Max',
          };
        }
        return null;
      });
      max(paramPath.defaultInterestRate, 100, { message: 'Max 100%' });

      required(paramPath.calculationMethod, { message: 'Select method' });
      required(paramPath.interestAccrualFrequency, { message: 'Select frequency' });

      required(paramPath.effectedFrom, { message: 'Select date' });
      validate(paramPath.effectedTo, ({ value, valueOf }) => {
        const to = value();
        const from = valueOf(paramPath.effectedFrom);
        if (to && from) {
          const toDate = new Date(to);
          const fromDate = new Date(from);
          toDate.setHours(0, 0, 0, 0);
          fromDate.setHours(0, 0, 0, 0);
          if (toDate < fromDate) {
            return {
              kind: 'effectedTo',
              message: 'Must be >= From',
            };
          }
        }
        return null;
      });

      min(paramPath.processingFeePercent, 0, { message: 'Min 0%' });
      max(paramPath.processingFeePercent, 100, { message: 'Max 100%' });

      min(paramPath.processingFeeSGSTPercent, 0, { message: 'Min 0%' });
      max(paramPath.processingFeeSGSTPercent, 100, { message: 'Max 100%' });

      min(paramPath.processingFeeCGSTPercent, 0, { message: 'Min 0%' });
      max(paramPath.processingFeeCGSTPercent, 100, { message: 'Max 100%' });

      min(paramPath.processingFeeIGSTPercent, 0, { message: 'Min 0%' });
      max(paramPath.processingFeeIGSTPercent, 100, { message: 'Max 100%' });
    });
  });

  protected readonly parameterForm = form(this.parameterModel, this.parameterSchema);

  constructor() {
    this.dateAdapter.setLocale('en-GB');

    effect(() => {
      if (this.parameterModel().parameters.length === 0) {
        const model = new LoanSettingParameter();
        model.id = this.createTempId();
        model.loanProductId = this.productId();

        this.parameterModel.set({ parameters: [model] });
        this.expandedIds.set(new Set([model.id]));
      }
    });
  }

  private createTempId(): string {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return `${TEMP_ID_PREFIX}${crypto.randomUUID()}`;
    }
    return `${TEMP_ID_PREFIX}${Date.now()}-${++this.tempIdCounter}`;
  }

  /** Parameters whose editor is open (by id). */
  protected readonly expandedIds = signal<ReadonlySet<string>>(new Set());
  /** Parameters whose fees and charges are open (by id). */
  protected readonly chargesOpenIds = signal<ReadonlySet<string>>(new Set());
  /** Turns on the "needs attention" markers after the first save attempt. */
  protected readonly showErrors = signal(false);

  protected readonly chargeFields: { key: string; label: string; icon: string }[] = [
    { key: 'processingFeePercent', label: 'Processing Fee (%)', icon: 'percent' },
    { key: 'processingFeeSGSTPercent', label: 'Processing Fee SGST (%)', icon: 'percent' },
    { key: 'processingFeeCGSTPercent', label: 'Processing Fee CGST (%)', icon: 'percent' },
    { key: 'processingFeeIGSTPercent', label: 'Processing Fee IGST (%)', icon: 'percent' },
    { key: 'insurancePremiumCharge', label: 'Insurance Premium Charge', icon: 'indian-rupee' },
    { key: 'documentationCharge', label: 'Documentation Charge', icon: 'file-text' },
    { key: 'creditBureauCharges', label: 'Credit Bureau Charges', icon: 'indian-rupee' },
    { key: 'valuationCharges', label: 'Valuation Charges', icon: 'indian-rupee' },
    { key: 'legalVerificationCharges', label: 'Legal Verification Charges', icon: 'indian-rupee' },
    { key: 'penaltyCharge', label: 'Penalty Charge', icon: 'indian-rupee' },
    { key: 'foreclosureCharge', label: 'Foreclosure Charge', icon: 'indian-rupee' },
  ];

  protected isExpanded(id: string): boolean {
    return this.expandedIds().has(id);
  }

  protected toggle(id: string) {
    this.expandedIds.update((s) => this.withToggled(s, id));
  }

  protected isChargesOpen(id: string): boolean {
    return this.chargesOpenIds().has(id);
  }

  protected toggleCharges(id: string) {
    this.chargesOpenIds.update((s) => this.withToggled(s, id));
  }

  protected expandAll() {
    this.expandedIds.set(new Set(this.parameterModel().parameters.map((p) => p.id)));
  }

  protected collapseAll() {
    this.expandedIds.set(new Set());
  }

  private withToggled(set: ReadonlySet<string>, id: string): ReadonlySet<string> {
    const next = new Set(set);
    if (!next.delete(id)) {
      next.add(id);
    }
    return next;
  }

  /** True when this parameter has at least one invalid field. */
  protected hasErrors(index: number): boolean {
    return !this.parameterForm.parameters[index]().valid();
  }

  protected chargeCount(param: ILoanSettingParameter): number {
    const values = param as unknown as Record<string, unknown>;
    return this.chargeFields.filter((f) => {
      const v = values[f.key];
      return v !== null && v !== undefined && String(v).trim() !== '';
    }).length;
  }

  // ---- Summary text of a closed row ----
  private has(v: unknown): boolean {
    return v !== null && v !== undefined && String(v).trim() !== '';
  }

  private compact(value: unknown): string {
    const n = Number(value);
    if (!this.has(value) || Number.isNaN(n)) return '-';
    if (n >= 10_000_000) return `${+(n / 10_000_000).toFixed(2)}Cr`;
    if (n >= 100_000) return `${+(n / 100_000).toFixed(2)}L`;
    if (n >= 1_000) return `${+(n / 1_000).toFixed(2)}K`;
    return `${n}`;
  }

  protected tenureText(p: ILoanSettingParameter): string {
    if (!this.has(p.tenure)) return 'New parameter';
    const unit = this.tenureUnitOptions.find((u) => u.value === p.tenureUnit)?.label ?? '';
    return `${p.tenure} ${unit}`;
  }

  protected amountText(p: ILoanSettingParameter): string {
    if (!this.has(p.minLoanAmount) && !this.has(p.maxLoanAmount)) return 'Amount not set';
    return `${this.compact(p.minLoanAmount)} – ${this.compact(p.maxLoanAmount)}`;
  }

  protected rateText(p: ILoanSettingParameter): string {
    if (!this.has(p.minInterestRate) && !this.has(p.maxInterestRate) && !this.has(p.defaultInterestRate)) {
      return 'Rate not set';
    }
    const range = `${p.minInterestRate ?? '-'}% – ${p.maxInterestRate ?? '-'}%`;
    return this.has(p.defaultInterestRate) ? `${range} (default ${p.defaultInterestRate}%)` : range;
  }

  protected periodText(p: ILoanSettingParameter): string {
    const from = p.effectedFrom ? this.datePipe.transform(new Date(p.effectedFrom), 'dd-MM-yyyy') : '-';
    const to = p.effectedTo ? this.datePipe.transform(new Date(p.effectedTo), 'dd-MM-yyyy') : 'Ongoing';
    return `${from} → ${to}`;
  }

  /** Active, upcoming or ended, from the effective dates. */
  protected status(p: ILoanSettingParameter): { label: string; cls: string } {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const from = p.effectedFrom ? new Date(p.effectedFrom) : null;
    const to = p.effectedTo ? new Date(p.effectedTo) : null;
    from?.setHours(0, 0, 0, 0);
    to?.setHours(0, 0, 0, 0);
    if (from && from > today) {
      return { label: 'Upcoming', cls: 'bg-amber-100 text-amber-800' };
    }
    if (to && to < today) {
      return { label: 'Ended', cls: 'bg-slate-200 text-slate-600' };
    }
    return { label: 'Active', cls: 'bg-emerald-100 text-emerald-800' };
  }

  preventDateKeyInput(event: Event) {
    if (event instanceof KeyboardEvent && event.key === 'Tab') {
      return;
    }
    event.preventDefault();
  }

  preventInvalidNumberKeys(event: KeyboardEvent, allowDecimal = true) {
    const blockedKeys = ['-', '+', 'e', 'E', ' '];
    if (!allowDecimal) {
      blockedKeys.push('.');
    }
    if (blockedKeys.includes(event.key)) {
      event.preventDefault();
    }
  }

  preventInvalidPaste(event: ClipboardEvent, allowDecimal = true) {
    const pasted = event.clipboardData?.getData('text') ?? '';
    const pattern = allowDecimal ? /^\d*\.?\d*$/ : /^\d*$/;
    if (!pattern.test(pasted.trim())) {
      event.preventDefault();
    }
  }

  onNumberWheel(event: WheelEvent) {
    const target = event.target as HTMLInputElement | null;
    if (target && document.activeElement === target) {
      event.preventDefault();
      target.blur();
    }
  }

  addParameter() {
    const model = new LoanSettingParameter();
    model.id = this.createTempId();
    model.loanProductId = this.productId();

    this.parameterModel.update((state) => ({
      parameters: [...state.parameters, model],
    }));
    this.expandedIds.update((s) => new Set(s).add(model.id));
  }

  makeCopy(index: number) {
    const source = this.parameterModel().parameters[index];
    if (!source) return;

    const plainSource = Object.fromEntries(
      Object.entries(source),
    ) as unknown as ILoanSettingParameter;

    const copied = new LoanSettingParameter({
      ...plainSource,
      id: this.createTempId(),
      loanProductId: this.productId(),
      effectedFrom: source.effectedFrom ? new Date(source.effectedFrom) : null,
      effectedTo: source.effectedTo ? new Date(source.effectedTo) : null,
    });

    this.parameterModel.update((state) => {
      const updated = [...state.parameters];
      updated.splice(index + 1, 0, copied);
      return { parameters: updated };
    });
    this.expandedIds.update((s) => new Set(s).add(copied.id));
  }

  removeParameter(index: number) {
    const list = this.parameterModel().parameters;
    if (list.length <= 1) {
      this.alertService.warning(null, 'At least one parameter section is required.');
      return;
    }

    const target = list[index];
    this.alertService
      .confirm('Delete Parameter?', `${this.tenureText(target)} will be removed from this product.`, 'Delete', 'Cancel')
      .then((result) => {
        if (!result.isConfirmed) {
          return;
        }
        this.parameterModel.update((state) => ({
          parameters: state.parameters.filter((p) => p.id !== target.id),
        }));
      });
  }

  private toNum(val: any): number | null {
    if (val === '' || val === null || val === undefined) return null;
    const n = Number(val);
    return Number.isNaN(n) ? null : n;
  }

  onSubmit() {
    this.parameterForm().markAsTouched();
    this.showErrors.set(true);

    if (!this.parameterForm().valid()) {
      const invalid = this.parameterModel().parameters.filter((_, i) => this.hasErrors(i));
      this.expandedIds.update((s) => {
        const next = new Set(s);
        invalid.forEach((p) => next.add(p.id));
        return next;
      });
      // Fees and charges only open when a charge field is the problem.
      this.chargesOpenIds.update((s) => {
        const next = new Set(s);
        this.parameterModel().parameters.forEach((p, i) => {
          if (this.chargeFields.some((f) => !(this.parameterForm.parameters[i] as any)[f.key]().valid())) {
            next.add(p.id);
          }
        });
        return next;
      });
      this.alertService.warning(
        null,
        `Please correct the highlighted fields in ${invalid.length === 1 ? 'parameter' : 'parameters'} ${this.parameterModel()
          .parameters.map((p, i) => (invalid.includes(p) ? i + 1 : 0))
          .filter(Boolean)
          .join(', ')}.`,
      );
      if (invalid.length > 0) {
        setTimeout(() => document.getElementById('param-' + invalid[0].id)?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 400);
      }
      return;
    }

    const rawList = [...this.parameterForm().value().parameters];
    const dataToSave = rawList.map((item) => ({
      id: item.id && item.id !== EMPTY_UUID && !item.id.startsWith(TEMP_ID_PREFIX) ? item.id : null,
      tenureUnit: item.tenureUnit,
      tenure: this.toNum(item.tenure),
      minLoanAmount: this.toNum(item.minLoanAmount),
      maxLoanAmount: this.toNum(item.maxLoanAmount),
      minInterestRate: this.toNum(item.minInterestRate),
      maxInterestRate: this.toNum(item.maxInterestRate),
      defaultInterestRate: this.toNum(item.defaultInterestRate),
      calculationMethod: item.calculationMethod,
      interestAccrualFrequency: item.interestAccrualFrequency,
      processingFeePercent: this.toNum(item.processingFeePercent),
      processingFeeSGSTPercent: this.toNum(item.processingFeeSGSTPercent),
      processingFeeCGSTPercent: this.toNum(item.processingFeeCGSTPercent),
      processingFeeIGSTPercent: this.toNum(item.processingFeeIGSTPercent),
      insurancePremiumCharge: this.toNum(item.insurancePremiumCharge),
      documentationCharge: this.toNum(item.documentationCharge),
      creditBureauCharges: this.toNum(item.creditBureauCharges),
      valuationCharges: this.toNum(item.valuationCharges),
      legalVerificationCharges: this.toNum(item.legalVerificationCharges),
      penaltyCharge: this.toNum(item.penaltyCharge),
      foreclosureCharge: this.toNum(item.foreclosureCharge),
      effectedFrom: this.datePipe.transform(
        item.effectedFrom ? new Date(item.effectedFrom) : null,
        'yyyy-MM-dd',
      ),
      effectedTo: item.effectedTo
        ? this.datePipe.transform(new Date(item.effectedTo), 'yyyy-MM-dd')
        : null,
    }));

    this.loanProductService
      .updateParameters(this.productId(), { parameters: dataToSave })
      .subscribe({
        next: (resp: any) => {
          this.alertService.success('Success', resp).then(() => {
            this.loanProductStore.refreshList();
            this.onParameterUpdate.emit();
          });
        },
        error: () => {},
      });
  }

  private parameterResource = rxResource({
    params: () => ({ id: this.productId(), editMode: this.isEditMode() }),
    stream: ({ params }) => {
      if (params.editMode && params.id !== EMPTY_UUID) {
        return this.loanProductService.getParameters(params.id).pipe(
          tap((resp: any) => {
            const list = (resp ?? []).map(
              (item: ILoanSettingParameter) =>
                new LoanSettingParameter({
                  ...item,
                  id: item.id && item.id !== EMPTY_UUID ? item.id : this.createTempId(),
                }),
            );

            this.parameterModel.set({ parameters: list });
            this.expandedIds.set(new Set(list.length ? [list[0].id] : []));
          }),
        );
      } else {
        this.parameterModel.set({ parameters: [] });
        return of(null);
      }
    },
  });
}
