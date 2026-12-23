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
import { LoanLedgerMappingComponent } from './loan-ledger-mapping-component/loan-ledger-mapping-component';
import { LoanCreditAssessmentComponent } from './loan-credit-assessment-component/loan-credit-assessment-component';
import { LoanProductRulesComponent } from './loan-product-rules-component/loan-product-rules-component';
import { LoanProductStepsComponent } from './loan-product-steps-component/loan-product-steps-component';
import { LoanProductWorkflowComponent } from './loan-product-workflow-component/loan-product-workflow-component';

@Component({
  selector: 'qfin-loan-products-detail',
  imports: [
    MatStepperModule,
    LucideDynamicIcon,
    BasicDetailsComponent,
    ParametersComponent,
    LoanLedgerMappingComponent,
    LoanProductRulesComponent,
    LoanCreditAssessmentComponent,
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
  handleRulesUpdate() {
    this.onStepChange(3);
  }
  handleCreditUpdate() {
    this.onStepChange(4);
  }
  handleLedgerUpdate() {
    this.onStepChange(5);
  }
  handleStepsUpdate() {
    this.onStepChange(6);
  }
  handleWorkflowFinish() {
    this.onCancel.emit();
  }
}
