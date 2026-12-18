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
  ILoanWorkflowStage,
  IPost,
} from '../../../../models/loan-products';
import { LoanProductService } from '../../../../services/loan-product-service';

export interface ILoanWorkflowStageModalData {
  productId: string;
  /** The stage being edited, or null for a new stage. */
  stage: ILoanWorkflowStage | null;
  /** Level suggested for a new stage. */
  nextLevel: number;
  /** Levels that already have a forward stage (a reverse stage must pick one of them). */
  forwardLevels: number[];
}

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
  styles: `
    .sw {
      position: relative;
      display: inline-block;
      width: 36px;
      height: 20px;
      flex: none;
    }
    .sw input {
      position: absolute;
      opacity: 0;
      width: 100%;
      height: 100%;
      margin: 0;
      cursor: pointer;
    }
    .sw input:disabled {
      cursor: default;
    }
    .sw span {
      position: absolute;
      inset: 0;
      border-radius: 10px;
      background: #cbd5e1;
      pointer-events: none;
      transition: background 0.15s;
    }
    .sw span::after {
      content: '';
      position: absolute;
      left: 2px;
      top: 2px;
      width: 16px;
      height: 16px;
      border-radius: 50%;
      background: #fff;
      transition: left 0.15s;
    }
    .sw input:checked + span {
      background: #10a571;
    }
    .sw input:checked + span::after {
      left: 18px;
    }
    .sw input:disabled + span {
      opacity: 0.5;
    }
    .fld {
      position: relative;
      display: flex;
      align-items: center;
      gap: 10px;
      height: 42px;
      border: 1px solid #cfd8e1;
      border-radius: 8px;
      padding: 0 12px;
      background: #fff;
    }
    .fld > .l {
      position: absolute;
      top: -8px;
      left: 10px;
      padding: 0 4px;
      background: #fff;
      font-size: 10.5px;
      font-weight: 600;
      color: #334155;
    }
    .fld input,
    .fld select {
      flex: 1;
      min-width: 0;
      border: 0;
      outline: none;
      font: inherit;
      font-size: 13px;
      background: transparent;
      color: #0f172a;
    }
    .fld input::placeholder {
      color: #6b7785;
    }
    .fld:focus-within {
      border-color: #2563eb;
    }
    .cb {
      width: 16px;
      height: 16px;
      accent-color: #10a571;
      margin: 0;
      flex: none;
    }
    .t {
      width: 100%;
      border-collapse: separate;
      border-spacing: 0;
      overflow: clip;
      border: 1px solid #e3ebf0;
      border-radius: 12px;
      font-size: 13px;
    }
    .t th {
      background: #f4f7f9;
      text-align: left;
      font-size: 11px;
      font-weight: 600;
      color: #475569;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      padding: 10px 12px;
      border-bottom: 1px solid #e3ebf0;
      position: sticky;
      top: 0;
      z-index: 1;
    }
    .t td {
      padding: 10px 12px;
      border-bottom: 1px solid #eef2f5;
      vertical-align: middle;
    }
    .t tbody tr:last-child td {
      border-bottom: 0;
    }

    /* Dark theme (the html element carries the dark class). */
    :host-context(.dark) .fld {
      background: #0f172a;
      border-color: #334155;
    }
    :host-context(.dark) .fld > .l {
      background: #0f172a;
      color: #cbd5e1;
    }
    :host-context(.dark) .fld input,
    :host-context(.dark) .fld select {
      color: #f1f5f9;
    }
    :host-context(.dark) .fld select option {
      background: #0f172a;
      color: #f1f5f9;
    }
    :host-context(.dark) .fld input::placeholder {
      color: #94a3b8;
    }
    :host-context(.dark) .fld:focus-within {
      border-color: #60a5fa;
    }
    :host-context(.dark) .sw span {
      background: #475569;
    }
    :host-context(.dark) .sw input:checked + span {
      background: #10a571;
    }
    :host-context(.dark) .t {
      border-color: #334155;
    }
    :host-context(.dark) .t th {
      background: #1e293b;
      color: #cbd5e1;
      border-bottom-color: #334155;
    }
    :host-context(.dark) .t td {
      border-bottom-color: #1e293b;
    }
  `,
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
