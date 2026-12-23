import { CommonModule, DatePipe } from '@angular/common';
import { Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import {
  applyEach,
  disabled,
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
  ITenureGroup,
  LoanSettingParameter,
  ParameterFormModel,
  TENURE_UNIT_OPTIONS,
} from '../../../../models/loan-products';
import { LoanProductService } from '../../../../services/loan-product-service';
import { LoanProductStore } from '../../../../stores/loan-product-store';

const TEMP_ID_PREFIX = 'temp-';

function dayStart(value: Date | string | null | undefined): Date | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  date.setHours(0, 0, 0, 0);
  return date;
}

function addDays(date: Date, days: number): Date {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return result;
}

function seriesKey(p: ILoanSettingParameter): string | null {
  const tenure = Number(p.tenure);
  if (!p.tenureUnit || p.tenure === null || p.tenure === undefined || Number.isNaN(tenure) || tenure <= 0) {
    return null;
  }
  return `${p.tenureUnit}|${tenure}`;
}

function todayStart(): Date {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  return date;
}

function earliest(a: Date | null, b: Date | null): Date | null {
  if (!a) return b;
  if (!b) return a;
  return a <= b ? a : b;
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
  styleUrl: './parameters-component.css',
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
  private readonly savedById = new Map<string, ILoanSettingParameter>();
  private readonly endedOn = new Map<string, Date>();
  private readonly reopenIds = new Set<string>();
  protected readonly versionRowIds = signal<ReadonlySet<string>>(new Set());

  protected readonly parameterModel = signal<ParameterFormModel>({
    parameters: [],
  });

  protected readonly parameterSchema = schema<ParameterFormModel>((path) => {
    required(path.parameters);

    applyEach(path.parameters, (paramPath) => {
      required(paramPath.tenureUnit, { message: 'Select unit' });
      disabled(paramPath.tenureUnit, ({ valueOf }) => this.isTenureLocked(valueOf(paramPath.id)));
      validate(paramPath.tenureUnit, ({ valueOf }) => this.tenureExistsError(valueOf(path.parameters), valueOf(paramPath)));

      required(paramPath.tenure, { message: 'Required' });
      disabled(paramPath.tenure, ({ valueOf }) => this.isTenureLocked(valueOf(paramPath.id)));
      validate(paramPath.tenure, ({ value, valueOf }) => {
        const v = value();
        if (v !== null && v !== undefined && Number(v) <= 0) {
          return { kind: 'minTenure', message: 'Must be > 0' };
        }
        return this.tenureExistsError(valueOf(path.parameters), valueOf(paramPath));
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
      validate(paramPath.effectedFrom, ({ valueOf }) => this.startDateError(valueOf(path.parameters), valueOf(paramPath)));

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

        model.effectedFrom = todayStart();

        this.parameterModel.set({ parameters: [model] });
        this.editingId.set(model.id);
      }
    });

    effect(() => {
      const list = this.parameterModel().parameters;
      untracked(() => this.recalculateEffectedTo(list));
    });
  }

  private plain(p: ILoanSettingParameter): ILoanSettingParameter {
    return Object.fromEntries(Object.entries(p)) as unknown as ILoanSettingParameter;
  }

  private isSavedId(id: string): boolean {
    return !!id && !id.startsWith(TEMP_ID_PREFIX) && id !== EMPTY_UUID;
  }

  private isSaved(p: ILoanSettingParameter): boolean {
    return this.isSavedId(p.id);
  }

  private isTenureLocked(id: string): boolean {
    return this.isSavedId(id) || this.versionRowIds().has(id);
  }

  private isNewTenureRow(id: string): boolean {
    return !this.isSavedId(id) && !this.versionRowIds().has(id);
  }

  private seriesOf(p: ILoanSettingParameter): string | null {
    return this.isNewTenureRow(p.id) ? null : seriesKey(p);
  }

  private formatDate(date: Date | null): string {
    return date ? (this.datePipe.transform(date, 'dd-MM-yyyy') ?? '') : '';
  }

  private tenureExistsError(all: ILoanSettingParameter[], current: ILoanSettingParameter) {
    const key = seriesKey(current);
    if (!key || !this.isNewTenureRow(current.id)) return null;
    return all.some((p) => p !== current && seriesKey(p) === key)
      ? { kind: 'tenureExists', message: 'Tenure already exists' }
      : null;
  }

  private startDateError(all: ILoanSettingParameter[], current: ILoanSettingParameter) {
    const from = dayStart(current.effectedFrom);
    if (!from) return null;

    const savedFrom = dayStart(this.savedById.get(current.id)?.effectedFrom);
    if (savedFrom && savedFrom <= todayStart()) return null;
    if (from < todayStart()) return { kind: 'pastDate', message: 'Must be today or later' };

    const key = this.seriesOf(current);
    if (!key) return null;

    const others = all
      .filter((p) => p !== current && this.seriesOf(p) === key)
      .map((p) => dayStart(p.effectedFrom))
      .filter((d): d is Date => !!d);

    if (others.some((d) => d.getTime() === from.getTime())) {
      return { kind: 'duplicateVersion', message: 'Another version starts on this date' };
    }

    const latest = others.reduce<Date | null>((m, d) => (!m || d > m ? d : m), null);
    if (this.versionRowIds().has(current.id)) {
      return latest && from < latest ? { kind: 'afterLatest', message: `Must be after ${this.formatDate(latest)}` } : null;
    }

    if (savedFrom) {
      const before = others.filter((d) => d < savedFrom).reduce<Date | null>((m, d) => (!m || d > m ? d : m), null);
      const after = others.filter((d) => d > savedFrom).reduce<Date | null>((m, d) => (!m || d < m ? d : m), null);
      if (before && from < before) return { kind: 'afterPrevious', message: `Must be after ${this.formatDate(before)}` };
      if (after && from > after) return { kind: 'beforeNext', message: `Must be before ${this.formatDate(after)}` };
    }
    return null;
  }

  private recalculateEffectedTo(list: ILoanSettingParameter[]) {
    const series = new Map<string, ILoanSettingParameter[]>();
    list.forEach((p) => {
      const key = this.seriesOf(p);
      if (key) series.set(key, [...(series.get(key) ?? []), p]);
    });

    let changed = false;
    list.forEach((p) => {
      const key = this.seriesOf(p);
      const versions = key
        ? (series.get(key) ?? []).slice().sort(
            (a, b) => (dayStart(a.effectedFrom)?.getTime() ?? 0) - (dayStart(b.effectedFrom)?.getTime() ?? 0),
          )
        : [p];
      const next = versions[versions.indexOf(p) + 1];
      const nextFrom = dayStart(next?.effectedFrom);

      const kept = this.reopenIds.has(p.id) ? null : dayStart(this.savedById.get(p.id)?.effectedTo);
      const target = earliest(nextFrom ? addDays(nextFrom, -1) : kept, this.endedOn.get(p.id) ?? null);

      if ((dayStart(p.effectedTo)?.getTime() ?? null) !== (target?.getTime() ?? null)) {
        p.effectedTo = target;
        changed = true;
      }
    });

    if (changed) {
      this.parameterModel.set({ parameters: [...list] });
    }
  }

  private createTempId(): string {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return `${TEMP_ID_PREFIX}${crypto.randomUUID()}`;
    }
    return `${TEMP_ID_PREFIX}${Date.now()}-${++this.tempIdCounter}`;
  }

  protected readonly openCards = signal<ReadonlySet<string>>(new Set());
  protected readonly editingId = signal<string | null>(null);
  protected readonly viewId = signal<string | null>(null);
  protected readonly chargesOpenIds = signal<ReadonlySet<string>>(new Set());
  protected readonly showErrors = signal(false);
  protected readonly today = todayStart();

  protected readonly groups = computed<ITenureGroup[]>(() => {
    const groups = new Map<string, ITenureGroup>();
    this.parameterModel().parameters.forEach((p, index) => {
      const key = this.seriesOf(p) ?? `new-${p.id}`;
      const group = groups.get(key) ?? { key, versions: [] };
      group.versions.push({ p, index });
      groups.set(key, group);
    });

    return [...groups.values()].map((g) => ({
      ...g,
      versions: g.versions
        .slice()
        .sort((a, b) => (dayStart(b.p.effectedFrom)?.getTime() ?? 0) - (dayStart(a.p.effectedFrom)?.getTime() ?? 0)),
    }));
  });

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

  protected isCardOpen(group: ITenureGroup): boolean {
    return this.openCards().has(group.key) || group.versions.some((v) => v.p.id === this.editingId());
  }

  protected toggleCard(key: string) {
    this.openCards.update((s) => this.withToggled(s, key));
  }

  protected isChargesOpen(id: string): boolean {
    return this.chargesOpenIds().has(id);
  }

  protected toggleCharges(id: string) {
    this.chargesOpenIds.update((s) => this.withToggled(s, id));
  }

  protected toggleView(id: string) {
    this.viewId.update((current) => (current === id ? null : id));
  }

  protected expandAll() {
    this.openCards.set(new Set(this.groups().map((g) => g.key)));
  }

  protected collapseAll() {
    this.openCards.set(new Set());
  }

  private withToggled(set: ReadonlySet<string>, id: string): ReadonlySet<string> {
    const next = new Set(set);
    if (!next.delete(id)) {
      next.add(id);
    }
    return next;
  }

  protected hasErrors(index: number): boolean {
    return !this.parameterForm.parameters[index]().valid();
  }

  protected groupHasErrors(group: ITenureGroup): boolean {
    return this.showErrors() && group.versions.some((v) => this.hasErrors(v.index));
  }

  protected current(group: ITenureGroup): ILoanSettingParameter {
    const oldestFirst = group.versions.map((v) => v.p).reverse();
    return (
      oldestFirst.find((p) => this.status(p).label === 'Active') ??
      oldestFirst.find((p) => this.status(p).label === 'Upcoming') ??
      oldestFirst[oldestFirst.length - 1]
    );
  }

  protected groupStatus(group: ITenureGroup): { label: string; cls: string } {
    const labels = group.versions.map((v) => this.status(v.p).label);
    const label = labels.includes('Active') ? 'Active' : labels.includes('Upcoming') ? 'Upcoming' : 'Ended';
    return this.status(group.versions.find((v) => this.status(v.p).label === label)!.p);
  }

  protected isNewTenureGroup(group: ITenureGroup): boolean {
    return group.versions.every((v) => this.isNewTenureRow(v.p.id));
  }

  protected canAddVersion(group: ITenureGroup): boolean {
    return !group.key.startsWith('new-') && !this.isNewTenureGroup(group) && this.groupStatus(group).label !== 'Ended';
  }

  protected canEdit(p: ILoanSettingParameter): boolean {
    return !this.isSaved(p) || this.status(p).label === 'Upcoming';
  }

  protected isVersionRow(p: ILoanSettingParameter): boolean {
    return this.versionRowIds().has(p.id);
  }

  protected editorTitle(p: ILoanSettingParameter): string {
    if (this.isVersionRow(p)) return 'Add new version';
    return this.isSaved(p) ? 'Edit upcoming version' : 'New tenure option';
  }

  protected editorAction(p: ILoanSettingParameter): string {
    if (this.isVersionRow(p)) return 'Add version';
    return this.isSaved(p) ? 'Update version' : 'Add tenure';
  }

  protected endNote(p: ILoanSettingParameter): string {
    const key = this.seriesOf(p);
    const from = dayStart(p.effectedFrom);
    if (!key || !from) return '';

    const previous = this.parameterModel()
      .parameters.filter((x) => x !== p && this.seriesOf(x) === key)
      .map((x) => dayStart(x.effectedFrom))
      .filter((d): d is Date => !!d && d < from)
      .reduce<Date | null>((m, d) => (!m || d > m ? d : m), null);

    return previous
      ? `The version starting ${this.formatDate(previous)} will end on ${this.formatDate(addDays(from, -1))} (set automatically).`
      : '';
  }

  protected startHint(p: ILoanSettingParameter): string {
    if (!this.isVersionRow(p)) return '';
    const key = this.seriesOf(p);
    const latest = this.parameterModel()
      .parameters.filter((x) => x !== p && this.seriesOf(x) === key)
      .map((x) => dayStart(x.effectedFrom))
      .filter((d): d is Date => !!d)
      .reduce<Date | null>((m, d) => (!m || d > m ? d : m), null);
    return latest ? `After ${this.formatDate(latest)}` : '';
  }

  protected detailItems(p: ILoanSettingParameter): { label: string; value: string }[] {
    const method = CALCULATION_METHOD_OPTIONS.find((o) => o.value === p.calculationMethod)?.label ?? '-';
    const accrual = INTEREST_ACCRUAL_FREQUENCY_OPTIONS.find((o) => o.value === p.interestAccrualFrequency)?.label ?? '-';
    return [
      { label: 'Tenure', value: this.tenureText(p) },
      { label: 'Period', value: this.periodText(p) },
      { label: 'Min loan amount', value: this.money(p.minLoanAmount) },
      { label: 'Max loan amount', value: this.money(p.maxLoanAmount) },
      { label: 'Min interest rate', value: this.percent(p.minInterestRate) },
      { label: 'Max interest rate', value: this.percent(p.maxInterestRate) },
      { label: 'Default interest rate', value: this.percent(p.defaultInterestRate) },
      { label: 'Calculation method', value: method },
      { label: 'Interest accrual', value: accrual },
    ];
  }

  protected chargeItems(p: ILoanSettingParameter): { label: string; value: string }[] {
    const values = p as unknown as Record<string, unknown>;
    return this.chargeFields.map((f) => ({
      label: f.label,
      value: f.icon === 'percent' ? this.percent(values[f.key]) : this.money(values[f.key]),
    }));
  }

  private money(value: unknown): string {
    return this.has(value) ? `₹${Number(value).toLocaleString('en-IN')}` : '-';
  }

  private percent(value: unknown): string {
    return this.has(value) ? `${value}%` : '-';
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
    if (!this.has(p.tenure)) return 'New tenure';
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

  addTenure() {
    const model = new LoanSettingParameter();
    model.id = this.createTempId();
    model.loanProductId = this.productId();
    model.effectedFrom = todayStart();

    this.parameterModel.update((state) => ({ parameters: [...state.parameters, model] }));
    this.editingId.set(model.id);
    this.viewId.set(null);
  }

  duplicateTenure(group: ITenureGroup) {
    const source = this.current(group);
    const copy = new LoanSettingParameter({
      ...this.plain(source),
      id: this.createTempId(),
      loanProductId: this.productId(),
      tenure: null,
      effectedFrom: todayStart(),
      effectedTo: null,
    });

    this.insertAfter(group, copy);
    this.editingId.set(copy.id);
    this.viewId.set(null);
  }

  addVersion(group: ITenureGroup) {
    const latest = group.versions[0].p;
    const latestFrom = dayStart(latest.effectedFrom) ?? todayStart();
    const from = addDays(latestFrom > todayStart() ? latestFrom : todayStart(), 1);

    const version = new LoanSettingParameter({
      ...this.plain(latest),
      id: this.createTempId(),
      loanProductId: this.productId(),
      effectedFrom: from,
      effectedTo: null,
    });

    this.versionRowIds.update((s) => new Set(s).add(version.id));
    this.insertAfter(group, version);
    this.openCards.update((s) => new Set(s).add(group.key));
    this.editingId.set(version.id);
    this.viewId.set(null);
  }

  private insertAfter(group: ITenureGroup, row: ILoanSettingParameter) {
    const last = Math.max(...group.versions.map((v) => v.index));
    this.parameterModel.update((state) => {
      const updated = [...state.parameters];
      updated.splice(last + 1, 0, row);
      return { parameters: updated };
    });
  }

  editVersion(p: ILoanSettingParameter) {
    this.editingId.set(p.id);
    this.viewId.set(null);
  }

  commitEditor(index: number) {
    const node = this.parameterForm.parameters[index]();
    node.markAsTouched();
    if (!node.valid()) {
      this.alertService.warning(null, 'Please correct the highlighted fields.');
      return;
    }
    this.editingId.set(null);
  }

  cancelEditor(p: ILoanSettingParameter) {
    const saved = this.savedById.get(p.id);
    if (saved) {
      Object.assign(p, this.plain(saved), {
        effectedFrom: dayStart(saved.effectedFrom),
        effectedTo: dayStart(saved.effectedTo),
      });
      this.parameterModel.update((state) => ({ parameters: [...state.parameters] }));
    } else {
      this.dropRow(p);
    }
    this.editingId.set(null);
  }

  removeVersion(p: ILoanSettingParameter) {
    const text = `The version starting ${this.formatDate(dayStart(p.effectedFrom))} will be removed.`;
    this.alertService.confirm('Remove Version?', text, 'Remove', 'Cancel').then((result) => {
      if (result.isConfirmed) {
        this.dropRow(p);
      }
    });
  }

  endTenure(group: ITenureGroup) {
    const others = this.groups().filter((g) => g.key !== group.key && this.groupStatus(g).label !== 'Ended');
    if (others.length === 0) {
      this.alertService.warning(null, 'At least one active or upcoming tenure is required.');
      return;
    }

    const started = group.versions.filter((v) => this.isSaved(v.p) && (dayStart(v.p.effectedFrom) ?? todayStart()) <= todayStart());
    const latestStarted = started[0]?.p ?? null;
    const yesterday = addDays(todayStart(), -1);
    const title = this.tenureText(this.current(group));

    const text = latestStarted
      ? `${title} will end on ${this.formatDate(yesterday)} and stay in the list as Ended. Upcoming versions are removed.`
      : `${title} will be removed from this product.`;

    this.alertService.confirm('Delete Tenure?', text, 'Delete', 'Cancel').then((result) => {
      if (!result.isConfirmed) {
        return;
      }

      const removedIds = new Set(group.versions.filter((v) => !started.includes(v)).map((v) => v.p.id));
      if (latestStarted) {
        this.endedOn.set(latestStarted.id, yesterday);
      }
      this.versionRowIds.update((s) => new Set([...s].filter((id) => !removedIds.has(id))));
      this.parameterModel.update((state) => ({ parameters: state.parameters.filter((p) => !removedIds.has(p.id)) }));
      if (removedIds.has(this.editingId() ?? '')) {
        this.editingId.set(null);
      }
    });
  }

  private dropRow(p: ILoanSettingParameter) {
    if (this.isSaved(p)) {
      this.reopenPrevious(p);
    }
    this.versionRowIds.update((s) => new Set([...s].filter((id) => id !== p.id)));
    this.parameterModel.update((state) => ({ parameters: state.parameters.filter((x) => x.id !== p.id) }));
    if (this.editingId() === p.id) {
      this.editingId.set(null);
    }
  }

  private reopenPrevious(removed: ILoanSettingParameter) {
    const key = this.seriesOf(removed);
    const removedFrom = dayStart(this.savedById.get(removed.id)?.effectedFrom);
    if (!key || !removedFrom) return;

    const previous = this.parameterModel()
      .parameters.filter((x) => x !== removed && this.seriesOf(x) === key && (dayStart(x.effectedFrom) ?? todayStart()) < removedFrom)
      .sort((a, b) => (dayStart(b.effectedFrom)?.getTime() ?? 0) - (dayStart(a.effectedFrom)?.getTime() ?? 0))[0];

    const closedOn = dayStart(this.savedById.get(previous?.id ?? '')?.effectedTo);
    if (previous && closedOn && closedOn.getTime() === addDays(removedFrom, -1).getTime()) {
      this.reopenIds.add(previous.id);
    }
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
      this.editingId.set(invalid[0]?.id ?? null);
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
        `Please correct the highlighted fields in ${invalid.length} ${invalid.length === 1 ? 'row' : 'rows'}.`,
      );
      if (invalid.length > 0) {
        setTimeout(() => document.getElementById('row-' + invalid[0].id)?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 400);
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

            this.savedById.clear();
            this.endedOn.clear();
            list
              .filter((p: ILoanSettingParameter) => this.isSaved(p))
              .forEach((p: ILoanSettingParameter) => this.savedById.set(p.id, new LoanSettingParameter({ ...this.plain(p) })));

            this.reopenIds.clear();
            this.versionRowIds.set(new Set());
            this.editingId.set(null);
            this.viewId.set(null);
            this.parameterModel.set({ parameters: list });
            this.openCards.set(new Set(list.length ? [seriesKey(list[0]) ?? `new-${list[0].id}`] : []));
          }),
        );
      } else {
        this.parameterModel.set({ parameters: [] });
        return of(null);
      }
    },
  });
}
