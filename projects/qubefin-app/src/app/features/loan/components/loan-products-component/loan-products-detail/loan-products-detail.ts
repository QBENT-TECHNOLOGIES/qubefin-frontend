import {
  afterRenderEffect,
  Component,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  ViewChild,
} from '@angular/core';
import { MatStepper, MatStepperModule } from '@angular/material/stepper';
import { LucideDynamicIcon } from '@lucide/angular';
import { EMPTY_UUID } from 'qubefin-core';
import { LoanProductStore } from '../../../stores/loan-product-store';
import { BasicDetailsComponent } from './basic-details-component/basic-details-component';
import { ParametersComponent } from './parameters-component/parameters-component';
import { LoanProductStepsComponent } from './loan-product-steps-component/loan-product-steps-component';
import { LoanProductWorkflowComponent } from './loan-product-workflow-component/loan-product-workflow-component';

@Component({
  selector: 'qfin-loan-products-detail',
  imports: [
    MatStepperModule,
    LucideDynamicIcon,
    BasicDetailsComponent,
    ParametersComponent,
    LoanProductStepsComponent,
    LoanProductWorkflowComponent,
  ],
  templateUrl: './loan-products-detail.html',
})
export class LoanProductsDetail {
  readonly emptyGuid = EMPTY_UUID;
  productId = input<string>(EMPTY_UUID);
  onChildSave = output<string>();
  onCancel = output<void>();
  onCreateCategory = output<void>();

  private pendingAdvance = false;
  readonly activeStepIndex = signal(0);
  private readonly loanProductStore = inject(LoanProductStore);
  readonly loanTypes = this.loanProductStore.loanTypes;

  @ViewChild('stepper') matStepper!: MatStepper;

  constructor() {
    effect(() => {
      const id = this.productId();
      if (id === EMPTY_UUID) {
        untracked(() => {
          this.activeStepIndex.set(0);
          if (this.matStepper) {
            this.matStepper.reset();
          }
        });
      }
    });

    afterRenderEffect(() => {
      const id = this.productId();
      if (id !== EMPTY_UUID && this.pendingAdvance) {
        this.pendingAdvance = false;
        this.activeStepIndex.set(1);
      }
    });
  }

  onStepChange(index: number) {
    this.activeStepIndex.set(index);
  }

  handleSave(newId?: string) {
    if (newId && newId.length > 20) {
      this.pendingAdvance = true;
      this.onChildSave.emit(newId);
    }
  }

  handleBasicUpdate() {
    this.onStepChange(1);
  }

  onParameterUpdate() {
    this.onStepChange(2);
  }
  handleStepsUpdate() {
    this.onStepChange(3);
  }
  handleWorkflowFinish() {
    this.onCancel.emit();
  }
}
