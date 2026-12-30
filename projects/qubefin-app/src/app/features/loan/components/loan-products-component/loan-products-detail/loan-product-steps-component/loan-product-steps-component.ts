import { CommonModule } from '@angular/common';
import { Component, computed, inject, input, output, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { LucideDynamicIcon } from '@lucide/angular';
import { AlertService, EMPTY_UUID } from 'qubefin-core';
import { catchError, of, tap } from 'rxjs';
import { IApplicationStep } from '../../../../models/loan-products';
import { LoanProductService } from '../../../../services/loan-product-service';
import { LoanProductStore } from '../../../../stores/loan-product-store';

interface IStepGroup {
  category: string;
  steps: IApplicationStep[];
}

@Component({
  selector: 'qfin-loan-product-steps-component',
  imports: [CommonModule, FormsModule, LucideDynamicIcon],
  templateUrl: './loan-product-steps-component.html',
})
export class LoanProductStepsComponent {
  productId = input<string>(EMPTY_UUID);

  onStepsUpdate = output<void>();
  onBack = output<void>();

  readonly isEditMode = computed(() => !!this.productId() && this.productId() !== EMPTY_UUID);

  private readonly loanProductService = inject(LoanProductService);
  private readonly loanProductStore = inject(LoanProductStore);
  private readonly alertService = inject(AlertService);

  /** Every application step of the master, in master order, flagged with its selection. */
  readonly steps = signal<IApplicationStep[]>([]);
  readonly search = signal('');

  /** Selected steps, in the fixed master order the field officer will go through. */
  readonly selectedSteps = computed(() => this.steps().filter((s) => s.isSelect));
  readonly selectedCount = computed(() => this.selectedSteps().length);

  /** Steps not added yet, filtered by the search box and grouped by category (first-seen order). */
  readonly availableGroups = computed<IStepGroup[]>(() => {
    const term = this.search().trim().toLowerCase();
    const groups = new Map<string, IApplicationStep[]>();
    for (const step of this.steps()) {
      if (step.isSelect || (term && !step.stepName.toLowerCase().includes(term))) {
        continue;
      }
      const category = step.category?.trim() || 'Other';
      groups.set(category, [...(groups.get(category) ?? []), step]);
    }
    return [...groups].map(([category, steps]) => ({ category, steps }));
  });
  readonly availableCount = computed(() => this.steps().filter((s) => !s.isSelect).length);

  readonly stepsResource = rxResource({
    params: () => ({ id: this.productId(), editMode: this.isEditMode() }),
    stream: ({ params }) => {
      if (params.editMode && params.id !== EMPTY_UUID) {
        return this.loanProductService.getProductSteps(params.id).pipe(
          tap((resp) => this.steps.set(resp?.applicationSteps ?? [])),
          catchError(() => {
            this.steps.set([]);
            return of(null);
          }),
        );
      }
      this.steps.set([]);
      return of(null);
    },
  });

  setSelected(id: string, isSelect: boolean) {
    this.steps.update((list) => list.map((s) => (s.id === id ? { ...s, isSelect } : s)));
  }

  onSearch(value: string) {
    this.search.set(value);
  }

  onSubmit() {
    if (this.selectedCount() === 0) {
      this.alertService.warning(null, 'Please add at least one step.');
      return;
    }

    this.loanProductService
      .updateProductSteps(this.productId(), {
        loanProductId: this.productId(),
        loanProductName: '',
        applicationSteps: this.steps(),
      })
      .subscribe({
        next: (resp: any) => {
          this.alertService.success('Success', resp).then(() => {
            this.loanProductStore.refreshList();
            this.onStepsUpdate.emit();
          });
        },
        error: () => {},
      });
  }
}
