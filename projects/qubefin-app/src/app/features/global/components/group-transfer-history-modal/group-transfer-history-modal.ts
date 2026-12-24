import { DatePipe, UpperCasePipe } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { Component, computed, inject } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatTooltipModule } from '@angular/material/tooltip';
import { LucideDynamicIcon } from '@lucide/angular';
import { ApiPaths } from 'qubefin-core';
import { GroupForTransfer, GroupTransferRow } from '../../models/group-transfer';

/** Transfer history of one BC group, newest first. Open with data: the group. */
@Component({
  selector: 'qfin-group-transfer-history-modal',
  imports: [DatePipe, UpperCasePipe, MatDialogModule, MatTooltipModule, LucideDynamicIcon],
  templateUrl: './group-transfer-history-modal.html',
})
export class GroupTransferHistoryModal {
  private readonly dialogRef = inject(MatDialogRef<GroupTransferHistoryModal>);
  readonly group = inject<GroupForTransfer>(MAT_DIALOG_DATA);

  private readonly historyResource = httpResource<GroupTransferRow[]>(() => `${ApiPaths.GLOBAL}/group-transfers/${this.group.id}/history`);
  readonly rows = computed(() => (this.historyResource.hasValue() ? (this.historyResource.value() ?? []) : []));
  readonly loading = computed(() => this.historyResource.isLoading());
  readonly failed = computed(() => !!this.historyResource.error());
  /** The open period (no end date): who has the group now. */
  readonly current = computed(() => this.rows().find((r) => !r.effectedTo) ?? null);
  readonly skeleton = [1, 2, 3];

  /** "Kanika Roy" → "KR". */
  initials(name: string | null | undefined) {
    const parts = (name ?? '').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return '?';
    return ((parts[0][0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
  }

  /** Days in a period, counting both ends; an open period runs to today. */
  days(r: GroupTransferRow) {
    if (!r.effectedFrom) return null;
    const from = new Date(r.effectedFrom);
    const to = r.effectedTo ? new Date(r.effectedTo) : new Date();
    const d = Math.floor((Date.UTC(to.getFullYear(), to.getMonth(), to.getDate()) - Date.UTC(from.getFullYear(), from.getMonth(), from.getDate())) / 86_400_000) + 1;
    return d > 0 ? d : null;
  }

  close() {
    this.dialogRef.close();
  }
}
