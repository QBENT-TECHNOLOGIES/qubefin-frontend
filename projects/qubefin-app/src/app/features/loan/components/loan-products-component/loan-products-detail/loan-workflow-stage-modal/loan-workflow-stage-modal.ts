import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { LucideDynamicIcon } from '@lucide/angular';
import { AlertService, EMPTY_UUID } from 'qubefin-core';
import { forkJoin } from 'rxjs';
import {
  IApplicationStep,
  ILoanWorkflowDocument,
  ILoanWorkflowSave,
  ILoanWorkflowStageModalData,
  IPost,
} from '../../../../models/loan-products';
import { LoanProductService } from '../../../../services/loan-product-service';

/** Closes with `true` when a stage was saved or deleted. */
@Component({
  selector: 'qfin-loan-workflow-stage-modal',
  imports: [
    CommonModule,
    FormsModule,
    MatDialogModule,
    LucideDynamicIcon,
  ],
  templateUrl: './loan-workflow-stage-modal.html',
  styleUrl: './loan-workflow-stage-modal.css',
})
export class LoanWorkflowStageModal {
  readonly data = inject<ILoanWorkflowStageModalData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject(MatDialogRef<LoanWorkflowStageModal>);
  private readonly service = inject(LoanProductService);
  private readonly alertService = inject(AlertService);

  readonly isEdit = !!this.data.stage;
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly activeTab = signal<'steps' | 'docs'>('steps');

  readonly posts = signal<IPost[]>([]);
  readonly steps = signal<IApplicationStep[]>([]);
  readonly documents = signal<ILoanWorkflowDocument[]>([]);

  readonly postId = signal(this.data.stage?.postId ?? '');
  readonly sequence = signal<number>(this.data.stage?.sequence ?? this.data.nextLevel);
  readonly description = signal(this.data.stage?.workflowStatus ?? '');
  readonly isReverse = signal(this.data.stage?.isReverse ?? false);
  readonly isApprovalAccess = signal(this.data.stage?.isApprovalAccess ?? false);
  readonly isAutofill = signal(this.data.stage?.isAutofill ?? false);

  readonly selectedStepCount = computed(() => this.steps().filter((s) => s.isSelect).length);
  readonly selectedDocCount = computed(() => this.documents().filter((d) => d.isSelect).length);

  readonly stepSearch = signal('');
  readonly docSearch = signal('');

  readonly filteredSteps = computed(() => {
    const term = this.stepSearch().trim().toLowerCase();
    return this.steps().filter((s) => !term || s.stepName.toLowerCase().includes(term));
  });
  readonly filteredDocuments = computed(() => {
    const term = this.docSearch().trim().toLowerCase();
    return this.documents().filter((d) => !term || d.documentName.toLowerCase().includes(term));
  });
  readonly allStepsSelected = computed(
    () => this.filteredSteps().length > 0 && this.filteredSteps().every((s) => s.isSelect),
  );
  readonly allDocsSelected = computed(
    () => this.filteredDocuments().length > 0 && this.filteredDocuments().every((d) => d.isSelect),
  );

  toggleAllSteps(checked: boolean) {
    const ids = new Set(this.filteredSteps().map((s) => s.id));
    this.steps.update((list) =>
      list.map((s) => (ids.has(s.id) ? { ...s, isSelect: checked, isEditable: checked } : s)),
    );
  }

  /** Selecting a document also grants upload and mandatory; clearing it clears both. */
  toggleAllDocs(checked: boolean) {
    const ids = new Set(this.filteredDocuments().map((d) => d.documentId));
    this.documents.update((list) =>
      list.map((d) =>
        ids.has(d.documentId)
          ? { ...d, isSelect: checked, isUploadPermission: checked, isMandatory: checked }
          : d,
      ),
    );
  }

  /** Reverse stages can only sit on a level that already has a forward stage. */
  readonly reverseLevelError = computed(() =>
    this.isReverse() && !this.data.forwardLevels.includes(this.sequence())
      ? this.data.forwardLevels.length
        ? `A reverse stage must share a level with a forward stage (levels: ${this.data.forwardLevels.join(', ')}).`
        : 'Add a forward stage first; a reverse stage must share its level.'
      : '',
  );

  constructor() {
    forkJoin({
      posts: this.service.getPosts(),
      steps: this.service.getWorkflowSteps(this.data.productId, this.data.stage?.loanWorkflowId),
      documents: this.service.getWorkflowDocuments(this.data.productId, this.data.stage?.loanWorkflowId),
    }).subscribe({
      next: ({ posts, steps, documents }) => {
        this.posts.set((posts ?? []).filter((p) => p.isActive || p.id === this.postId()));
        this.steps.set(steps ?? []);
        this.documents.set(documents ?? []);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  setStep(id: string, patch: Partial<IApplicationStep>) {
    this.steps.update((list) => list.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  }

  setDocument(id: string, patch: Partial<ILoanWorkflowDocument>) {
    this.documents.update((list) => list.map((d) => (d.documentId === id ? { ...d, ...patch } : d)));
  }

  onSequenceInput(value: string) {
    this.sequence.set(Math.max(0, Math.floor(Number(value) || 0)));
  }

  cancel() {
    this.dialogRef.close(false);
  }

  save() {
    if (!this.postId()) {
      this.alertService.warning(null, 'Please select the post for this stage.');
      return;
    }
    if (this.sequence() < 1) {
      this.alertService.warning(null, 'Level is required.');
      return;
    }
    if (!this.description().trim()) {
      this.alertService.warning(null, 'Status shown to users is required.');
      return;
    }
    if (this.reverseLevelError()) {
      this.alertService.warning(null, this.reverseLevelError());
      return;
    }

    const reverse = this.isReverse();
    const steps = this.steps();
    const payload: ILoanWorkflowSave = {
      loanWorkflowId: this.data.stage?.loanWorkflowId ?? EMPTY_UUID,
      postId: this.postId(),
      postName: '',
      isSelect: true,
      sequence: this.sequence(),
      isReverse: reverse,
      isApprovalAccess: this.isApprovalAccess(),
      isAutofill: this.isAutofill(),
      workflowStatus: this.description().trim(),
      isDisabled: false,
      // A reverse stage is saved from its own list; the backend picks the list by the IsReverse flag.
      postSteps: reverse ? [] : steps,
      postReverseSteps: reverse ? steps : [],
      postDocuments: this.documents(),
    };

    this.saving.set(true);
    this.service.saveWorkflow(this.data.productId, payload).subscribe({
      next: () => {
        this.saving.set(false);
        this.alertService.success('Success', 'Approval stage saved successfully.').then(() => this.dialogRef.close(true));
      },
      error: () => this.saving.set(false),
    });
  }

  remove() {
    const stage = this.data.stage;
    if (!stage) {
      return;
    }
    this.alertService
      .confirm('Delete Stage?', 'This stage will be removed from the approval workflow.', 'Delete', 'Cancel')
      .then((r) => {
        if (!r.isConfirmed) {
          return;
        }
        this.service.deleteWorkflow(this.data.productId, stage.loanWorkflowId).subscribe({
          next: (message) => {
            const text = typeof message === 'string' && message ? message : 'Stage deleted successfully.';
            this.alertService.success('Success', text).then(() => this.dialogRef.close(true));
          },
          error: () => {},
        });
      });
  }
}
