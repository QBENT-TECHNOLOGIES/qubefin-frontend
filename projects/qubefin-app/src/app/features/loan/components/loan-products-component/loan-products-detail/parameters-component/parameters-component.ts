import { CommonModule, DatePipe } from '@angular/common';
import { Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import {
  applyEach,
  form,
  FormField,
  min,
  max,
  required,
  schema,
  validate,
} from '@angular/forms/signals';
import { DateAdapter, provideNativeDateAdapter } from '@angular/material/core';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatStepperModule } from '@angular/material/stepper';
import { MatTooltipModule } from '@angular/material/tooltip';
import { LucideDynamicIcon } from '@lucide/angular';
import { AlertService, EMPTY_UUID } from 'qubefin-core';
import { of, tap } from 'rxjs';
import { APP_ICONS_MAP } from '../../../../../../lucide-icons';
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
    MatIconModule,
    MatSelectModule,
    MatDatepickerModule,
    MatTooltipModule,
    FormField,
    MatStepperModule,
    LucideDynamicIcon,
  ],
  providers: [provideNativeDateAdapter(), DatePipe],
  templateUrl: './parameters-component.html',
})
export class ParametersComponent {
  productId = input<string>(EMPTY_UUID);

  onParameterUpdate = output<void>();

  isEditMode = computed(() => !!this.productId() && this.productId() !== EMPTY_UUID);

  private readonly loanProductStore = inject(LoanProductStore);
  private readonly loanProductService = inject(LoanProductService);
  private readonly alertService = inject(AlertService);
  private readonly dateAdapter = inject(DateAdapter<Date>);
  private readonly datePipe = inject(DatePipe);

  readonly iconMap = APP_ICONS_MAP;
  readonly tenureUnitOptions = TENURE_UNIT_OPTIONS;
  readonly calculationMethodOptions = CALCULATION_METHOD_OPTIONS;
  readonly accrualFrequencyOptions = INTEREST_ACCRUAL_FREQUENCY_OPTIONS;

  private tempIdCounter = 0;

  readonly expandedCharges = signal<Set<string>>(new Set());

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
        const max = value();
        const min = valueOf(paramPath.minLoanAmount);
        if (max !== null && max !== undefined && Number(max) <= 0) {
          return { kind: 'minMaxLoanAmount', message: 'Must be > 0' };
        }
        if (
          max !== null &&
          max !== undefined &&
          min !== null &&
          min !== undefined &&
          Number(max) < Number(min)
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
      }
    });
  }

  private createTempId(): string {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return `${TEMP_ID_PREFIX}${crypto.randomUUID()}`;
    }
    return `${TEMP_ID_PREFIX}${Date.now()}-${++this.tempIdCounter}`;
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

  private hasAnyCharges(item: ILoanSettingParameter): boolean {
    return (
      item.processingFeePercent != null ||
      item.processingFeeSGSTPercent != null ||
      item.processingFeeCGSTPercent != null ||
      item.processingFeeIGSTPercent != null ||
      item.insurancePremiumCharge != null ||
      item.documentationCharge != null ||
      item.creditBureauCharges != null ||
      item.valuationCharges != null ||
      item.legalVerificationCharges != null ||
      item.penaltyCharge != null ||
      item.foreclosureCharge != null
    );
  }

  addParameter() {
    const model = new LoanSettingParameter();
    model.id = this.createTempId();
    model.loanProductId = this.productId();

    this.parameterModel.update((state) => ({
      parameters: [...state.parameters, model],
    }));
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

    if (this.expandedCharges().has(source.id)) {
      this.expandedCharges.update((current) => new Set(current).add(copied.id));
    }
  }

  removeParameter(index: number) {
    const list = this.parameterModel().parameters;
    if (list.length <= 1) {
      this.alertService.warning(null, 'At least one parameter section is required.');
      return;
    }

    const removedId = list[index]?.id;

    this.parameterModel.update((state) => ({
      parameters: state.parameters.filter((_, i) => i !== index),
    }));

    if (removedId) {
      this.expandedCharges.update((current) => {
        const next = new Set(current);
        next.delete(removedId);
        return next;
      });
    }
  }

  isChargesExpanded(id: string): boolean {
    return this.expandedCharges().has(id);
  }

  toggleCharges(id: string) {
    this.expandedCharges.update((current) => {
      const next = new Set(current);
      if (!next.delete(id)) {
        next.add(id);
      }
      return next;
    });
  }

  clearEffectedTo(index: number) {
    this.parameterModel.update((state) => ({
      parameters: state.parameters.map((item, i) =>
        i === index ? { ...item, effectedTo: null } : item,
      ),
    }));
  }

  private toNum(val: any): number | null {
    if (val === '' || val === null || val === undefined) return null;
    const n = Number(val);
    return Number.isNaN(n) ? null : n;
  }

  onSubmit() {
    this.parameterForm().markAsTouched();

    if (!this.parameterForm().valid()) {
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
        error: (err: any) => {},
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

            const expanded = new Set<string>();
            list.forEach((item: ILoanSettingParameter) => {
              if (this.hasAnyCharges(item)) {
                expanded.add(item.id);
              }
            });
            this.expandedCharges.set(expanded);
          }),
        );
      } else {
        this.parameterModel.set({ parameters: [] });
        this.expandedCharges.set(new Set<string>());
        return of(null);
      }
    },
  });
}
