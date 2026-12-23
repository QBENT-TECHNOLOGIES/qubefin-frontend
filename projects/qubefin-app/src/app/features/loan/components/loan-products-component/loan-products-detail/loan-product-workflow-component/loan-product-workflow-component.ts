import { CommonModule } from '@angular/common';
import { Component, computed, inject, input, output, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { MatDialog } from '@angular/material/dialog';
import { LucideDynamicIcon } from '@lucide/angular';
import { AlertService, EMPTY_UUID } from 'qubefin-core';
import { catchError, of, tap } from 'rxjs';
import {
  ILoanWorkflowLevel,
  ILoanWorkflowStage,
  ILoanWorkflowStageModalData,
} from '../../../../models/loan-products';
import { LoanProductService } from '../../../../services/loan-product-service';
import { LoanWorkflowStageModal } from '../loan-workflow-stage-modal/loan-workflow-stage-modal';

@Component({
  selector: 'qfin-loan-product-workflow-component',
  imports: [CommonModule, LucideDynamicIcon],
  templateUrl: './loan-product-workflow-component.html',
})
export class LoanProductWorkflowComponent {
  productId = input<string>(EMPTY_UUID);

  onBack = output<void>();
  onFinish = output<void>();

  private readonly service = inject(LoanProductService);
  private readonly dialog = inject(MatDialog);
  private readonly alertService = inject(AlertService);

  readonly stages = signal<ILoanWorkflowStage[]>([]);
  private readonly reloadTick = signal(0);
  readonly saving = signal(false);

  readonly stagesResource = rxResource({
    params: () => ({ id: this.productId(), tick: this.reloadTick() }),
    stream: ({ params }) => {
      if (!params.id || params.id === EMPTY_UUID) {
        this.stages.set([]);
        return of([]);
      }
      return this.service.getWorkflows(params.id).pipe(
        tap((list) => this.stages.set(list ?? [])),
        catchError(() => {
          this.stages.set([]);
          return of([]);
        }),
      );
    },
  });

  /** Stages grouped by level; forward stages first, the reverse stages that share the level beneath. */
  readonly levels = computed<ILoanWorkflowLevel[]>(() => {
    const map = new Map<number, ILoanWorkflowLevel>();
    for (const stage of this.stages()) {
      const level = map.get(stage.sequence) ?? { sequence: stage.sequence, forward: [], reverse: [] };
      (stage.isReverse ? level.reverse : level.forward).push(stage);
      map.set(stage.sequence, level);
    }
    return [...map.values()].sort((a, b) => a.sequence - b.sequence);
  });

  readonly forwardCount = computed(() => this.stages().filter((s) => !s.isReverse).length);
  readonly reverseCount = computed(() => this.stages().filter((s) => s.isReverse).length);
  readonly nextLevel = computed(() => Math.max(0, ...this.stages().map((s) => s.sequence)) + 1);

  // ---------- add / edit ----------
  addStage() {
    this.openStageModal(null);
  }

  editStage(stage: ILoanWorkflowStage) {
    this.openStageModal(stage);
  }

  private openStageModal(stage: ILoanWorkflowStage | null) {
    const data: ILoanWorkflowStageModalData = {
      productId: this.productId(),
      stage,
      nextLevel: this.nextLevel(),
      forwardLevels: this.levels()
        .filter((l) => l.forward.length > 0)
        .map((l) => l.sequence),
    };
    this.dialog
      .open(LoanWorkflowStageModal, {
        data,
        width: '860px',
        maxWidth: '96vw',
        disableClose: true,
        panelClass: 'glass-modal',
      })
      .afterClosed()
      .subscribe((changed) => {
        if (changed) {
          this.reload();
        }
      });
  }

  reload() {
    this.reloadTick.update((n) => n + 1);
  }

  // ---------- moving stages between levels ----------
  /** Arrow buttons: the stage goes into its own level above (-1) or below (+1). */
  canMove(stage: ILoanWorkflowStage, dir: -1 | 1): boolean {
    const levels = this.levels();
    const index = levels.findIndex((l) => l.sequence === stage.sequence);
    const alone = levels[index]?.forward.length === 1;
    return !(alone && !levels[index + dir]);
  }

  move(stage: ILoanWorkflowStage, dir: -1 | 1) {
    const levels = this.levels();
    const index = levels.findIndex((l) => l.sequence === stage.sequence);
    const level = levels[index];
    if (!level) {
      return;
    }
    if (level.forward.length === 1) {
      // Alone in its level: swap with the neighbouring level; its reverse stages travel with it.
      const neighbour = levels[index + dir];
      if (!neighbour) {
        return;
      }
      this.commit(this.assign([...level.forward, ...level.reverse], neighbour.sequence + dir * 0.5));
    } else {
      // Shared level: split out into its own level just above/below; the reverse stages stay behind.
      this.commit(this.assign([stage], stage.sequence + dir * 0.5));
    }
  }

  private assign(moved: ILoanWorkflowStage[], sequence: number): Map<string, number> {
    return new Map(moved.map((s) => [s.loanWorkflowId, sequence]));
  }

  /** Applies the new levels, renumbers them 1..n and saves what changed in one request. */
  private commit(changes: Map<string, number>) {
    const next = this.stages().map((s) =>
      changes.has(s.loanWorkflowId) ? { ...s, sequence: changes.get(s.loanWorkflowId)! } : s,
    );
    const dense = new Map(
      [...new Set(next.map((s) => s.sequence))].sort((a, b) => a - b).map((seq, i) => [seq, i + 1]),
    );
    const renumbered = next.map((s) => ({ ...s, sequence: dense.get(s.sequence)! }));
    const original = new Map(this.stages().map((s) => [s.loanWorkflowId, s.sequence]));
    const items = renumbered
      .filter((s) => original.get(s.loanWorkflowId) !== s.sequence)
      .map((s) => ({ loanWorkflowId: s.loanWorkflowId, sequence: s.sequence }));
    if (items.length === 0) {
      return;
    }

    this.stages.set(renumbered); // optimistic; the reload below restores the server order on failure
    this.saving.set(true);
    this.service.reorderWorkflows(this.productId(), items).subscribe({
      next: () => {
        this.saving.set(false);
        this.reload();
      },
      error: () => {
        this.saving.set(false);
        this.reload();
      },
    });
  }

  // ---------- footer ----------
  finish() {
    if (this.forwardCount() === 0) {
      this.alertService.warning(null, 'Please add at least one stage to the approval workflow.');
      return;
    }
    this.onFinish.emit();
  }
}
