import { CommonModule, DatePipe } from '@angular/common';
import { Component, computed, inject, input, output } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { MatTooltipModule } from '@angular/material/tooltip';
import { LucideDynamicIcon } from '@lucide/angular';
import { of } from 'rxjs';
import { ILoanProductView, ILoanWorkflowStage } from '../../../models/loan-products';
import { LoanProductService } from '../../../services/loan-product-service';
import { LoanProductStore } from '../../../stores/loan-product-store';
import { StatusBadgeComponentComponent } from 'qubefin-core';

@Component({
  selector: 'qfin-loan-products-view',
  imports: [
    CommonModule,
    DatePipe,
    MatTooltipModule,
    LucideDynamicIcon,
    StatusBadgeComponentComponent,
  ],
  templateUrl: './loan-products-view.html',
})
export class LoanProductsView {
  private readonly loanProductService = inject(LoanProductService);
  private readonly loanProductStore = inject(LoanProductStore);
  readonly showEdit = output<void>();
  readonly productId = input<string | null>(null);
  readonly onCreateCategory = output<void>();

  readonly loanTypes = this.loanProductStore.loanTypes;

  readonly productResource = rxResource<ILoanProductView | null, string | null>({
    params: () => this.productId(),
    stream: ({ params: id }) => {
      if (!id) {
        return of(null);
      }
      return this.loanProductService.getLoanProductById(id);
    },
  });

  /** Same endpoint as the Approval Workflow tab, so the view always matches what was configured there. */
  readonly workflowResource = rxResource<ILoanWorkflowStage[], string | null>({
    params: () => this.productId(),
    stream: ({ params: id }) => (id ? this.loanProductService.getWorkflows(id) : of([])),
  });
  readonly workflowStages = computed(() =>
    this.workflowResource.hasValue()
      ? this.workflowResource.value().map((s) => ({ ...s, id: s.loanWorkflowId }))
      : [],
  );

  readonly product = computed(() =>
    this.productResource.hasValue() ? this.productResource.value() : null,
  );
  readonly loading = computed(() => this.productResource.isLoading());
  readonly error = computed(() => this.productResource.error());

  /** Groups stages by level; the reverse stages sharing a level are listed under its forward stages. */
  protected workflowLevels(stages: (ILoanWorkflowStage & { id: string })[]) {
    type Stage = ILoanWorkflowStage & { id: string };
    const map = new Map<number, { sequence: number; forward: Stage[]; reverse: Stage[] }>();
    for (const stage of stages) {
      const level = map.get(stage.sequence) ?? { sequence: stage.sequence, forward: [], reverse: [] };
      (stage.isReverse ? level.reverse : level.forward).push(stage);
      map.set(stage.sequence, level);
    }
    return [...map.values()].sort((a, b) => a.sequence - b.sequence);
  }

  protected formatCompactAmount(value: number | null | undefined): string {
    if (value === null || value === undefined) return '-';
    if (value >= 10_000_000) return `${+(value / 10_000_000).toFixed(2)}Cr`;
    if (value >= 100_000) return `${+(value / 100_000).toFixed(2)}L`;
    if (value >= 1_000) return `${+(value / 1_000).toFixed(2)}K`;
    return `${value}`;
  }

  protected formatAmountRange(min?: number | null, max?: number | null): string {
    if (min == null && max == null) return '-';
    return `${this.formatCompactAmount(min)} – ${this.formatCompactAmount(max)}`;
  }

  protected formatTenureRange(
    min?: number | null,
    max?: number | null,
    unit?: string | null,
  ): string {
    if (min == null && max == null) return '-';
    const u = unit || 'M';
    if (min === max) return `${min} ${u}`;
    return `${min ?? '-'}–${max ?? '-'} ${u}`;
  }

  protected formatInterest(rate?: number | null, method?: string | null): string {
    if (rate == null) return '-';
    return method ? `${rate}% ${method}` : `${rate}%`;
  }

  protected triggerCreateCategory(): void {
    this.onCreateCategory.emit();
  }
  protected onShowEdit(): void {
    this.showEdit.emit();
  }
}
