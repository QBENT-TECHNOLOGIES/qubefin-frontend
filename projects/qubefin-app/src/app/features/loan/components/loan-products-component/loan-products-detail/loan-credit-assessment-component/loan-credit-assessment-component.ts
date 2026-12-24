import { CommonModule } from '@angular/common';
import { Component, computed, inject, input, output, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { LucideDynamicIcon } from '@lucide/angular';
import { AlertService, EMPTY_UUID } from 'qubefin-core';
import { catchError, of, tap } from 'rxjs';
import {
  AssessmentRequirement,
  IAssessmentParameter,
  ICeilingBand,
  ILoanCreditAssessmentRequest,
  ILoanCreditAssessmentResponse,
  IScoreGroup,
  IScoreParameter,
} from '../../../../models/loan-products';
import { LoanProductService } from '../../../../services/loan-product-service';

const REQUIREMENTS: { value: AssessmentRequirement; label: string }[] = [
  { value: 'R', label: 'Required' },
  { value: 'O', label: 'Optional' },
  { value: 'N', label: 'Not required' },
];

const GRADE_STYLES: Record<string, string> = {
  A: 'bg-emerald-50 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300',
  B: 'bg-sky-50 text-sky-800 dark:bg-sky-500/15 dark:text-sky-300',
  C: 'bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300',
  D: 'bg-orange-50 text-orange-800 dark:bg-orange-500/15 dark:text-orange-300',
  E: 'bg-rose-50 text-rose-800 dark:bg-rose-500/15 dark:text-rose-300',
};

const emptyAssessment = (productId: string): ILoanCreditAssessmentResponse => ({
  loanProductId: productId,
  loanProductName: '',
  isDefault: false,
  assessmentParameters: [],
  scoreGroups: [],
  maxOutstandingLimit: null,
  ceilingBands: [],
});

@Component({
  selector: 'qfin-loan-credit-assessment-component',
  imports: [CommonModule, FormsModule, LucideDynamicIcon],
  templateUrl: './loan-credit-assessment-component.html',
})
export class LoanCreditAssessmentComponent {
  productId = input<string>(EMPTY_UUID);

  onCreditUpdate = output<void>();
  onBack = output<void>();

  private readonly loanProductService = inject(LoanProductService);
  private readonly alertService = inject(AlertService);

  protected readonly requirements = REQUIREMENTS;
  protected readonly slots = [0, 1, 2, 3, 4];

  protected readonly view = signal<'inputs' | 'score' | 'ceiling'>('inputs');
  protected readonly saving = signal(false);
  protected readonly assessment = signal<ILoanCreditAssessmentResponse>(emptyAssessment(EMPTY_UUID));

  protected readonly inputs = computed(() => this.assessment().assessmentParameters);
  protected readonly groups = computed(() => this.assessment().scoreGroups);
  protected readonly ceilings = computed(() => this.assessment().ceilingBands);
  protected readonly maxOutstandingLimit = computed(() => this.assessment().maxOutstandingLimit);
  protected readonly isDefault = computed(() => this.assessment().isDefault);

  protected readonly assessmentResource = rxResource({
    params: () => this.productId(),
    stream: ({ params: id }) => {
      if (!id || id === EMPTY_UUID) {
        this.assessment.set(emptyAssessment(EMPTY_UUID));
        return of(null);
      }
      return this.loanProductService.getCreditAssessment(id).pipe(
        tap((a) => this.assessment.set(a)),
        catchError(() => {
          this.assessment.set(emptyAssessment(id));
          return of(null);
        }),
      );
    },
  });

  protected maxPoints(p: IScoreParameter): number {
    return p.bands.reduce((max, b) => Math.max(max, b.points), 0);
  }

  protected groupMax(g: IScoreGroup): number {
    return g.parameters.reduce((sum, p) => sum + this.maxPoints(p), 0);
  }

  protected readonly totalMax = computed(() => this.groups().reduce((sum, g) => sum + this.groupMax(g), 0));

  protected countRequired(): number {
    return this.inputs().filter((i) => i.requirement === 'R').length;
  }

  protected parameterCount(): number {
    return this.groups().reduce((sum, g) => sum + g.parameters.length, 0);
  }

  protected gradeStyle(grade: string): string {
    return GRADE_STYLES[grade] ?? GRADE_STYLES['C'];
  }

  protected scoreRange(c: ICeilingBand): string {
    if (c.minScore === null) return `Below ${c.maxScore + 1}`;
    return `${c.minScore} – ${c.maxScore}`;
  }

  protected equifaxRange(c: ICeilingBand): string {
    if (c.minEquifaxScore === null) return `Below ${(c.maxEquifaxScore ?? 0) + 1}`;
    if (c.maxEquifaxScore === null) return `${c.minEquifaxScore} and above`;
    return `${c.minEquifaxScore} – ${c.maxEquifaxScore}`;
  }

  protected setRequirement(code: string, requirement: AssessmentRequirement) {
    this.assessment.update((a) => ({
      ...a,
      assessmentParameters: a.assessmentParameters.map((p: IAssessmentParameter) =>
        p.code === code ? { ...p, requirement } : p,
      ),
    }));
  }

  protected setPoints(groupNo: number, parameterCode: string, bandIndex: number, value: number | null) {
    const points = Math.max(0, Math.round(Number(value ?? 0)));
    this.assessment.update((a) => ({
      ...a,
      scoreGroups: a.scoreGroups.map((g) =>
        g.groupNo !== groupNo
          ? g
          : {
              ...g,
              parameters: g.parameters.map((p) =>
                p.code !== parameterCode
                  ? p
                  : { ...p, bands: p.bands.map((b, i) => (i === bandIndex ? { ...b, points } : b)) },
              ),
            },
      ),
    }));
  }

  protected setCeiling(grade: string, field: 'incomePercent' | 'maxLoanCeiling', value: number | null) {
    this.assessment.update((a) => ({
      ...a,
      ceilingBands: a.ceilingBands.map((c) =>
        c.riskGrade === grade ? { ...c, [field]: value === null ? null : Number(value) } : c,
      ),
    }));
  }

  protected setMaxOutstandingLimit(value: number | null) {
    this.assessment.update((a) => ({ ...a, maxOutstandingLimit: value === null ? null : Number(value) }));
  }

  protected resetToPolicy() {
    const id = this.productId();
    this.loanProductService.getCreditAssessment(id, true).subscribe((a) => this.assessment.set(a));
  }

  protected onSubmit() {
    const a = this.assessment();
    if (a.assessmentParameters.length === 0 || a.scoreGroups.length === 0 || a.ceilingBands.length === 0) {
      this.alertService.warning(null, 'There is nothing to save yet. Reset to the policy values first.');
      return;
    }

    const request: ILoanCreditAssessmentRequest = {
      assessmentParameters: a.assessmentParameters,
      scoreParameters: a.scoreGroups.flatMap((g) => g.parameters.map((p) => ({ ...p, groupNo: g.groupNo }))),
      maxOutstandingLimit: a.maxOutstandingLimit,
      ceilingBands: a.ceilingBands,
    };

    this.saving.set(true);
    this.loanProductService.saveCreditAssessment(this.productId(), request).subscribe({
      next: (resp: any) => {
        this.saving.set(false);
        this.assessment.update((x) => ({ ...x, isDefault: false }));
        this.alertService
          .success('Success', typeof resp === 'string' ? resp : 'Credit assessment saved successfully.')
          .then(() => this.onCreditUpdate.emit());
      },
      error: () => this.saving.set(false),
    });
  }
}
