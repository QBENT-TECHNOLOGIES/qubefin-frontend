import { CommonModule } from '@angular/common';
import { Component, computed, inject, input, output, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { LucideDynamicIcon } from '@lucide/angular';
import { AlertService, EMPTY_UUID } from 'qubefin-core';
import { catchError, of, tap } from 'rxjs';
import { ILoanProductStep, LoanProductStep } from '../../../../models/loan-products';
import { LoanProductService } from '../../../../services/loan-product-service';
import { LoanProductStore } from '../../../../stores/loan-product-store';

@Component({
  selector: 'qfin-loan-product-steps-component',
  imports: [CommonModule, MatCheckboxModule, LucideDynamicIcon],
  templateUrl: './loan-product-steps-component.html',
})
export class LoanProductStepsComponent {
  productId = input<string>(EMPTY_UUID);

  onStepsUpdate = output<void>();

  readonly isEditMode = computed(() => !!this.productId() && this.productId() !== EMPTY_UUID);

  private readonly loanProductService = inject(LoanProductService);
  private readonly loanProductStore = inject(LoanProductStore);
  private readonly alertService = inject(AlertService);

  readonly steps = signal<ILoanProductStep[]>([]);

  readonly selectedStepIds = computed(() =>
    this.steps()
      .filter((s) => s.isSelected)
      .map((s) => s.applicationStepId),
  );

  readonly selectedCount = computed(() => this.selectedStepIds().length);

  readonly isAllSelected = computed(
    () => this.steps().length > 0 && this.steps().every((s) => s.isSelected),
  );

  readonly isSomeSelected = computed(
    () => !this.isAllSelected() && this.steps().some((s) => s.isSelected),
  );

  readonly stepsResource = rxResource({
    params: () => ({ id: this.productId(), editMode: this.isEditMode() }),
    stream: ({ params }) => {
      if (params.editMode && params.id !== EMPTY_UUID) {
        return this.loanProductService.getProductSteps(params.id).pipe(
          tap((resp) => {
            const list = (resp ?? []).map((item) => new LoanProductStep(item));
            this.steps.set(list);
          }),
          catchError(() => {
            this.steps.set([]);
            return of([]);
          }),
        );
      }
      this.steps.set([]);
      return of([]);
    },
  });

  toggleStep(applicationStepId: string, checked: boolean) {
    this.steps.update((list) =>
      list.map((item) =>
        item.applicationStepId === applicationStepId ? { ...item, isSelected: checked } : item,
      ),
    );
  }

  toggleAll(checked: boolean) {
    this.steps.update((list) => list.map((item) => ({ ...item, isSelected: checked })));
  }

  onSubmit() {
    const selectedIds = this.selectedStepIds();

    if (selectedIds.length === 0) {
      this.alertService.warning(null, 'Please select at least one step.');
      return;
    }

    const payload = {
      applicationStepIds: selectedIds,
    };

    this.loanProductService.updateProductSteps(this.productId(), payload).subscribe({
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
